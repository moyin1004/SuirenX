import { test } from "node:test"
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { tmpdir } from "node:os"
import { createClient, blobIdOf, SyncError } from "../lib/protocol.js"
import { createSync } from "../lib/sync.js"
import { createFileStore, getGrant, requireGrant, saveGrant } from "../lib/auth.js"
import { startMockServer } from "./mock-server.mjs"

const SPACE = "test/space"
const CLI = new URL("../bin/config-sync.mjs", import.meta.url).pathname
const run = promisify(execFile)

async function tempDir() {
  return await mkdtemp(join(tmpdir(), "config-sync-"))
}

async function put(root, path, content) {
  const absolute = join(root, path)
  await mkdir(dirname(absolute), { recursive: true })
  await writeFile(absolute, content)
}

async function read(root, path) {
  return await readFile(join(root, path), "utf8")
}

async function gone(root, path) {
  try {
    await stat(join(root, path))
    return false
  } catch {
    return true
  }
}

function adapter(root, extra = {}) {
  return {
    id: "test",
    title: "test",
    root,
    include: ["*.json", "nested/**/*.txt"],
    exclude: ["ignored/**"],
    secrets: ["secret.json"],
    vars: [],
    ...extra,
  }
}

function engineFor({ server, token, room, state, device = "a", policy, allowSecrets, extra }) {
  return createSync({
    client: createClient({ serverUrl: server.url, token }),
    adapter: adapter(room, extra),
    space: SPACE,
    device,
    policy,
    allowSecrets,
    dir: state,
  })
}

async function scenario(t) {
  const server = await startMockServer()
  t.after(() => server.close())
  const seed = server.seed(SPACE)
  const roomA = await tempDir()
  const roomB = await tempDir()
  const stateA = await tempDir()
  const stateB = await tempDir()
  return {
    server,
    token: seed.token,
    roomA,
    roomB,
    a: engineFor({ server, token: seed.token, room: roomA, state: stateA, device: "a" }),
    b: engineFor({ server, token: seed.token, room: roomB, state: stateB, device: "b" }),
  }
}

test("push stores a tree and pull writes the same bytes elsewhere", async (t) => {
  const { roomA, roomB, a, b } = await scenario(t)
  await put(roomA, "a.json", "{\"v\": 1}")
  await put(roomA, "nested/deep/b.txt", "hello")
  const pushed = await a.push()
  assert.equal(pushed.uploaded, 2)
  const pulled = await b.pull()
  assert.deepEqual(pulled.wrote.sort(), ["a.json", "nested/deep/b.txt"])
  assert.equal(await read(roomB, "a.json"), "{\"v\": 1}")
  assert.equal(await read(roomB, "nested/deep/b.txt"), "hello")
  assert.ok(pulled.backupDir === null)
})

test("an unchanged push uploads nothing and writes nothing", async (t) => {
  const { roomA, a } = await scenario(t)
  await put(roomA, "a.json", "one")
  const first = await a.push()
  assert.equal(first.uploaded, 1)
  const second = await a.push()
  assert.equal(second.uploaded, 0)
  assert.deepEqual(second.wrote, [])
  assert.deepEqual(second.deleted, [])
})

test("status reports up to date after a pull", async (t) => {
  const { roomA, roomB, a, b } = await scenario(t)
  await put(roomA, "a.json", "{}")
  await a.push()
  await b.pull()
  const report = await b.status()
  assert.equal(report.upToDate, true)
  assert.equal(report.remoteMoved, false)
  assert.equal(await read(roomA, "a.json"), "{}")
})

test("replace push overwrites remote with local and never writes local files", async (t) => {
  const { roomA, roomB, server, token, a, b } = await scenario(t)
  await put(roomA, "a.json", "local-a")
  await put(roomA, "local-only.json", "local-only")
  await a.push()
  await b.pull()
  await put(roomB, "a.json", "remote-edit")
  await put(roomB, "remote-only.json", "remote-only")
  await b.push()
  await put(roomA, "a.json", "local-wins")
  await rm(join(roomA, "local-only.json"))

  const pushed = await a.pushReplace()
  assert.deepEqual(pushed.wrote, [])
  assert.deepEqual(pushed.conflicts, [])
  assert.equal(await read(roomA, "a.json"), "local-wins")

  const roomC = await tempDir()
  const stateC = await tempDir()
  const c = engineFor({ server, token, room: roomC, state: stateC, device: "c" })
  await c.pull()
  assert.equal(await read(roomC, "a.json"), "local-wins")
  assert.equal(await gone(roomC, "remote-only.json"), true)
  assert.equal(await gone(roomC, "local-only.json"), true)
})

test("replace pull overwrites local, deletes local-only files and backs them up", async (t) => {
  const { roomA, roomB, a, b } = await scenario(t)
  await put(roomA, "a.json", "remote-one")
  await put(roomA, "nested/x.txt", "remote-x")
  await a.push()
  await put(roomB, "a.json", "local-old")
  await put(roomB, "nested/x.txt", "locally-different")
  await put(roomB, "local-only.json", "mine")

  const pulled = await b.pullReplace()
  assert.equal(await read(roomB, "a.json"), "remote-one")
  assert.equal(await read(roomB, "nested/x.txt"), "remote-x")
  assert.equal(await gone(roomB, "local-only.json"), true)
  assert.deepEqual(pulled.deleted, ["local-only.json"])
  assert.ok(pulled.backupDir)
  assert.equal(await readFile(join(pulled.backupDir, "local-only.json"), "utf8"), "mine")
  assert.equal(await readFile(join(pulled.backupDir, "a.json"), "utf8"), "local-old")
  assert.equal((await b.status()).upToDate, true)
})

test("replace push keeps server-only passthrough files", async (t) => {
  const { roomA, roomB, server, token, a } = await scenario(t)
  await put(roomA, "a.json", "one")
  await put(roomA, "machine.json", "remote")
  await a.push()
  const stateB = await tempDir()
  const b = engineFor({ server, token, room: roomB, state: stateB, device: "b", extra: { passthrough: ["machine.json"] } })
  await put(roomB, "a.json", "two")
  await put(roomB, "machine.json", "local-change-must-not-upload")
  await b.pushReplace()
  const roomC = await tempDir()
  const stateC = await tempDir()
  const c = engineFor({ server, token, room: roomC, state: stateC, device: "c" })
  await c.pull()
  assert.equal(await read(roomC, "a.json"), "two")
  assert.equal(await read(roomC, "machine.json"), "remote")
})

test("a conflict aborts without writing", async (t) => {
  const { roomA, roomB, a, b } = await scenario(t)
  await put(roomA, "a.json", "one")
  await a.push()
  await b.pull()
  await put(roomA, "a.json", "two")
  await a.push()
  await put(roomB, "a.json", "local")
  await assert.rejects(() => b.pull(), (error) => {
    assert.ok(error instanceof SyncError)
    assert.equal(error.code, "conflict")
    assert.deepEqual(error.details.paths, ["a.json"])
    assert.deepEqual(error.details.options, ["keep-both", "prefer-local", "prefer-remote"])
    return true
  })
  assert.equal(await read(roomB, "a.json"), "local")
})

test("keep-both keeps the local copy beside the remote file", async (t) => {
  const { roomA, roomB, server, token, a } = await scenario(t)
  await put(roomA, "a.json", "one")
  await a.push()
  const stateB = await tempDir()
  const b = engineFor({ server, token, room: roomB, state: stateB, device: "b", policy: "keep-both" })
  await b.pull()
  await put(roomA, "a.json", "two")
  await a.push()
  await put(roomB, "a.json", "local")
  const result = await b.pull()
  assert.equal(result.conflicts.length, 1)
  assert.equal(await read(roomB, "a.json"), "two")
  assert.equal(await read(roomB, "a.json.conflict-b"), "local")
})

test("passthrough install files stay on the server and are never written locally", async (t) => {
  const { roomA, roomB, server, token, a } = await scenario(t)
  await put(roomA, "a.json", "one")
  await put(roomA, "machine.json", "remote")
  await a.push()
  const stateB = await tempDir()
  const b = engineFor({ server, token, room: roomB, state: stateB, device: "b", extra: { passthrough: ["machine.json"] } })
  await b.pull()
  assert.equal(await read(roomB, "a.json"), "one")
  assert.equal(await gone(roomB, "machine.json"), true)
  await put(roomB, "machine.json", "local")
  const pushed = await b.push()
  assert.deepEqual(pushed.wrote, [])
  assert.equal((await b.status()).upToDate, true)
  const roomC = await tempDir()
  const stateC = await tempDir()
  const c = engineFor({ server, token, room: roomC, state: stateC, device: "c" })
  await c.pull()
  assert.equal(await read(roomC, "machine.json"), "remote")
  assert.equal(await read(roomC, "a.json"), "one")
})

test("a deletion propagates as a tombstone", async (t) => {
  const { roomA, roomB, a, b } = await scenario(t)
  await put(roomA, "a.json", "one")
  await put(roomA, "nested/x.txt", "keep")
  await a.push()
  await b.pull()
  await rm(join(roomA, "a.json"))
  const pushed = await a.push()
  assert.deepEqual(pushed.tombstones, ["a.json"])
  await b.pull()
  assert.ok(await gone(roomB, "a.json"))
  assert.equal(await read(roomB, "nested/x.txt"), "keep")
})

test("a tampered blob aborts the pull and leaves files alone", async (t) => {
  const { roomA, roomB, server, a, b } = await scenario(t)
  await put(roomA, "a.json", "hello")
  await a.push()
  server.corrupt(blobIdOf(Buffer.from("hello")), Buffer.from("evil!"))
  await assert.rejects(() => b.pull(), (error) => {
    assert.equal(error.code, "hash-mismatch")
    return true
  })
  assert.ok(await gone(roomB, "a.json"))
})

test("push refuses a literal secret and allows it on request", async (t) => {
  const { roomA, a, server, token } = await scenario(t)
  await put(roomA, "a.json", "{\"apiKey\": \"abcdefghijklmnopqrst\"}")
  await assert.rejects(() => a.push(), (error) => {
    assert.equal(error.code, "secrets")
    assert.equal(error.details.findings[0].path, "a.json")
    return true
  })
  const lenient = engineFor({ server, token, room: roomA, state: await tempDir(), allowSecrets: true })
  const result = await lenient.push()
  assert.equal(result.ok, true)
})

test("variables round-trip through a placeholder", async (t) => {
  const name = "CONFIG_SYNC_TEST_TOKEN"
  const value = "supersecret-value-12345"
  const { roomA, roomB, server, token, a } = await scenario(t)
  process.env[name] = value
  t.after(() => { delete process.env[name] })
  const stateA = await tempDir()
  const withVars = engineFor({ server, token, room: roomA, state: stateA, extra: { vars: [name] } })
  await put(roomA, "a.json", "{\"key\": \"" + value + "\"}")
  await withVars.push()
  const stateB = await tempDir()
  const b = engineFor({ server, token, room: roomB, state: stateB, extra: { vars: [name] } })
  delete process.env[name]
  await b.pull()
  assert.equal(await read(roomB, "a.json"), "{\"key\": \"" + "$" + "{var:" + name + "}" + "\"}")
  process.env[name] = value
  await b.pull()
  assert.equal(await read(roomB, "a.json"), "{\"key\": \"" + value + "\"}")
})

test("a plugins.json link spec is refused in both sync directions", async (t) => {
  const { server, token, roomA, roomB } = await scenario(t)
  const manifest = JSON.stringify({
    version: 1,
    plugins: [{ name: "@suirenx/dsh-config-sync", spec: "link:/Users/me/Desktop/config-sync" }],
  })
  await put(roomA, "plugins.json", manifest)
  const dsh = engineFor({ server, token, room: roomA, state: await tempDir(), extra: { id: "dsh" } })
  await assert.rejects(() => dsh.push(), (error) => {
    assert.equal(error.code, "local-link")
    assert.equal(error.details.source, "local")
    assert.deepEqual(error.details.entries, [{
      name: "@suirenx/dsh-config-sync",
      spec: "link:/Users/me/Desktop/config-sync",
    }])
    return true
  })

  // Legacy clients could still upload such a manifest. A DSH pull must not apply it.
  const legacyState = await tempDir()
  const legacy = engineFor({ server, token, room: roomA, state: legacyState, extra: { id: "test" } })
  await legacy.push()
  const puller = engineFor({ server, token, room: roomB, state: await tempDir(), extra: { id: "dsh" } })
  await assert.rejects(() => puller.pull(), (error) => {
    assert.equal(error.code, "local-link")
    assert.equal(error.details.source, "merged")
    return true
  })
  assert.equal(await gone(roomB, "plugins.json"), true)

  // “Use this machine” removes the link locally; that clean manifest may replace
  // the legacy remote one as long as it is the only side that changed.
  await put(roomA, "plugins.json", JSON.stringify({ version: 1, plugins: [{ name: "dsh-context", version: "0.94.1" }] }))
  const repaired = engineFor({ server, token, room: roomA, state: legacyState, extra: { id: "dsh" } })
  await repaired.push()
  await puller.pull()
  assert.equal(await read(roomB, "plugins.json"), await read(roomA, "plugins.json"))
})

test("a token is bound to the server that issued it", async (t) => {
  const dir = await tempDir()
  const store = createFileStore(dir)
  await saveGrant({ space: SPACE, serverUrl: "https://one.example", store, payload: { token: "t", scopes: ["read"] }, method: "token" })
  await assert.rejects(
    () => getGrant({ space: SPACE, serverUrl: "https://two.example", store }),
    (error) => {
      assert.equal(error.code, "binding")
      return true
    },
  )
})

test("an unpaired machine reports not-paired", async () => {
  const store = createFileStore(await tempDir())
  await assert.rejects(
    () => requireGrant({ space: SPACE, serverUrl: "http://127.0.0.1:1", store }),
    (error) => {
      assert.equal(error.code, "not-paired")
      return true
    },
  )
})

test("a pairing code hands a second device its own token", async (t) => {
  const { server, token } = await scenario(t)
  const client = createClient({ serverUrl: server.url, token })
  const issued = await client.issuePairingCode(SPACE)
  assert.match(issued.code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  const anonymous = createClient({ serverUrl: server.url })
  const granted = await anonymous.pair(issued.code, "second")
  assert.equal(granted.space, SPACE)
  assert.notEqual(granted.token, token)
  const who = await createClient({ serverUrl: server.url, token: granted.token }).whoami()
  assert.equal(who.space, SPACE)
  await assert.rejects(() => anonymous.pair(issued.code, "third"), (error) => {
    assert.equal(error.code, "expired")
    return true
  })
})

test("the CLI creates a space, pairs another machine and reports status", async (t) => {
  const server = await startMockServer()
  t.after(() => server.close())
  const homeA = await tempDir()
  const homeB = await tempDir()
  const room = await tempDir()
  await put(room, "cordis.patch.yml", "{}")
  const env = { ...process.env, CONFIG_SYNC_HOME: homeA, CONFIG_SYNC_URL: server.url, CONFIG_SYNC_ADMIN_TOKEN: server.adminToken }
  const init = await run(process.execPath, [CLI, "init", "--space", SPACE, "--json"], { env })
  assert.equal(JSON.parse(init.stdout).ok, true)
  const issued = await run(process.execPath, [CLI, "pair-issue", "--space", SPACE, "--json"], { env })
  const code = JSON.parse(issued.stdout).code
  const pairEnv = { ...process.env, CONFIG_SYNC_HOME: homeB, CONFIG_SYNC_URL: server.url }
  const paired = await run(process.execPath, [CLI, "pair", code, "--json"], { env: pairEnv })
  assert.equal(JSON.parse(paired.stdout).ok, true)
  const status = await run(process.execPath, [CLI, "status", "--space", SPACE, "--root", room, "--json"], { env: pairEnv })
  const report = JSON.parse(status.stdout)
  assert.equal(report.ok, true)
  assert.deepEqual(report.onlyLocal, ["cordis.patch.yml"])
})

test("an identical tree always names one revision", async (t) => {
  const { roomA, server, token, a } = await scenario(t)
  await put(roomA, "a.json", "{}")
  const first = await a.push()
  const second = await a.push()
  assert.equal(first.revision, second.revision)
  assert.equal(server.head(SPACE), first.revision)
  assert.equal(token.length > 10, true)
})
