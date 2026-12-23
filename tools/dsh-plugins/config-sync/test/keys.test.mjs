import { test } from "node:test"
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { chmod, mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { tmpdir } from "node:os"
import { createClient, SyncError } from "../lib/protocol.js"
import { resolveAdapter } from "../lib/adapters.js"
import { createSync } from "../lib/sync.js"
import {
  applyDshKeyBundle,
  createKeySync,
  decryptKeyEnvelope,
  encryptKeyBundle,
  KEY_SYNC_FILE,
  keyBundleHashes,
  keyMaterialFromPassphrase,
  mergeKeyBundles,
  newKeyKdf,
  parseDshKeyBundle,
  readDshKeyBundle,
  serializeKeyEnvelope,
} from "../lib/keys.js"
import { startMockServer } from "./mock-server.mjs"

const PASS = "correct horse battery staple"
const FAST_KDF = { N: 1024, r: 8, p: 1 }
const CLI = new URL("../bin/config-sync.mjs", import.meta.url).pathname
const run = promisify(execFile)

async function tempDir() {
  return await mkdtemp(join(tmpdir(), "config-sync-keys-"))
}

async function write(path, text) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text)
}

async function read(path) {
  return await readFile(path, "utf8")
}

function sampleCredentials() {
  return [
    "# Keep this personal note; it is not synced.",
    "version: 1",
    "refs:",
    "  DEEPSEEK_API_KEY: sk-deepseek-plaintext-123456",
    "  UNCHANGED_KEY: keep-me",
    "records:",
    "  llm-pi-ai/opencode-go:",
    "    kind: api-key",
    "    key: provider-secret-value",
    "    env:",
    "      OPENCODE_GO_API_KEY: env-secret-value",
    "  deepseek-account-platform/default:",
    "    kind: grant",
    "    payload:",
    "      token: oauth-never-sync",
    "",
  ].join("\n")
}

function engineFor({ server, token, space, dir, credentialsPath, credentials, kdfOptions = FAST_KDF }) {
  return createKeySync({
    client: createClient({ serverUrl: server.url, token }),
    space,
    dir,
    credentialsPath,
    credentials,
    kdfOptions,
  })
}

test("key bundles encrypt end to end and reject a wrong passphrase", async () => {
  const kdf = newKeyKdf(FAST_KDF)
  const material = await keyMaterialFromPassphrase(PASS, kdf)
  const bundle = {
    refs: { B_KEY: "two", A_KEY: "one" },
    records: {
      "llm-pi-ai/x": {
        kind: "api-key",
        key: "provider-secret",
        env: { Z_KEY: "last", A_KEY: "first" },
      },
    },
  }
  const envelope = await encryptKeyBundle(bundle, material)
  const wire = serializeKeyEnvelope(envelope).toString("utf8")
  assert.equal(wire.includes("provider-secret"), false)
  assert.equal(wire.includes("two"), false)
  assert.equal(wire.includes("first"), false)

  const decrypted = await decryptKeyEnvelope(envelope, material)
  assert.deepEqual(decrypted.refs, { A_KEY: "one", B_KEY: "two" })
  assert.deepEqual(decrypted.records["llm-pi-ai/x"], {
    kind: "api-key",
    key: "provider-secret",
    env: { A_KEY: "first", Z_KEY: "last" },
  })

  const wrong = await keyMaterialFromPassphrase("totally different passphrase", kdf)
  await assert.rejects(() => decryptKeyEnvelope(envelope, wrong), (error) => {
    assert.ok(error instanceof SyncError)
    assert.equal(error.code, "keys-wrong-passphrase")
    return true
  })
  await assert.rejects(() => keyMaterialFromPassphrase("short", kdf), (error) => {
    assert.equal(error.code, "keys-weak-passphrase")
    return true
  })
})

test("the DSH parser keeps refs and api-key records but never OAuth grants", () => {
  const bundle = parseDshKeyBundle(sampleCredentials())
  assert.deepEqual(bundle.refs, {
    DEEPSEEK_API_KEY: "sk-deepseek-plaintext-123456",
    UNCHANGED_KEY: "keep-me",
  })
  assert.deepEqual(Object.keys(bundle.records), ["llm-pi-ai/opencode-go"])
  assert.equal(JSON.stringify(bundle).includes("oauth-never-sync"), false)
  assert.equal(JSON.stringify(bundle).includes("deepseek-account-platform"), false)
})

test("three-way merge keeps independent changes and resolves deletions", () => {
  const baseBundle = {
    refs: { A: "zero", B: "zero", DELETED: "zero" },
    records: { "llm-pi-ai/r": { kind: "api-key", key: "base" } },
  }
  const base = keyBundleHashes(baseBundle)
  const merged = mergeKeyBundles({
    base,
    local: {
      refs: { A: "local", B: "zero" },
      records: { "llm-pi-ai/r": { kind: "api-key", key: "base" } },
    },
    remote: {
      refs: { A: "zero", B: "remote", ADDED: "remote-only" },
      records: { "llm-pi-ai/r": { kind: "api-key", key: "base" } },
    },
  })
  assert.deepEqual(merged.bundle.refs, { A: "local", B: "remote", ADDED: "remote-only" })
  assert.deepEqual(merged.bundle.records["llm-pi-ai/r"], { kind: "api-key", key: "base" })
  assert.deepEqual(merged.conflicts, [])

  const deletion = mergeKeyBundles({
    base,
    local: {
      refs: { A: "zero", B: "zero" },
      records: { "llm-pi-ai/r": { kind: "api-key", key: "base" } },
    },
    remote: {
      refs: { A: "zero", B: "zero", DELETED: "zero" },
      records: {},
    },
  })
  assert.equal("DELETED" in deletion.bundle.refs, false)
  assert.deepEqual(deletion.bundle.records, {})
})

test("a conflicting key change stops unless a side is chosen", () => {
  const base = keyBundleHashes({ refs: { A: "base" }, records: {} })
  const local = { refs: { A: "local" }, records: {} }
  const remote = { refs: { A: "remote" }, records: {} }
  assert.throws(() => mergeKeyBundles({ base, local, remote }), (error) => {
    assert.equal(error.code, "keys-conflict")
    assert.deepEqual(error.details.keys, ["A"])
    return true
  })
  assert.deepEqual(mergeKeyBundles({ base, local, remote, policy: "prefer-local" }).bundle.refs, { A: "local" })
  assert.deepEqual(mergeKeyBundles({ base, local, remote, policy: "prefer-remote" }).bundle.refs, { A: "remote" })
  assert.throws(() => mergeKeyBundles({ base, local, remote, policy: "keep-both" }), (error) => {
    assert.equal(error.code, "keys-conflict")
    return true
  })
})

test("applying keys directly preserves comments, unrelated grants and file mode", async () => {
  const dir = await tempDir()
  const file = join(dir, ".credentials.yaml")
  await write(file, sampleCredentials())
  await chmod(file, 0o644)
  const current = await readDshKeyBundle(file)
  const desired = parseDshKeyBundle(sampleCredentials())
  desired.refs.DEEPSEEK_API_KEY = "sk-new-value"
  delete desired.refs.UNCHANGED_KEY
  desired.refs.NEW_KEY = "new"
  desired.records["llm-pi-ai/opencode-go"].env.OPENCODE_GO_API_KEY = "env-changed"
  desired.records["llm-pi-ai/other"] = { kind: "api-key", key: "other" }
  const count = await applyDshKeyBundle({ current, desired, credentialsPath: file })
  assert.equal(count, 5)
  const text = await read(file)
  assert.match(text, /# Keep this personal note/)
  assert.match(text, /oauth-never-sync/)
  assert.match(text, /DEEPSEEK_API_KEY: sk-new-value/)
  assert.match(text, /OPENCODE_GO_API_KEY: env-changed/)
  assert.match(text, /NEW_KEY: new/)
  assert.equal(text.includes("UNCHANGED_KEY"), false)
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  assert.deepEqual(await readDshKeyBundle(file), desired)
})

test("the Host credentials seam is used when it exposes key operations", async () => {
  const file = join(await tempDir(), ".credentials.yaml")
  const calls = []
  const records = new Map()
  const credentials = {
    async set(name, value) { calls.push(["set", name, value]) },
    async unset(name) { calls.push(["unset", name]) },
    async modifyRecord(name, mutate) {
      const next = mutate(records.get(name))
      records.set(name, next)
      calls.push(["record", name, next])
      return next
    },
    async deleteRecord(name) { records.delete(name); calls.push(["delete-record", name]) },
  }
  const current = { refs: { OLD: "one" }, records: { "llm-pi-ai/old": { kind: "api-key", key: "x" } } }
  const desired = {
    refs: { NEW: "two" },
    records: { "llm-pi-ai/new": { kind: "api-key", key: "y", env: { A: "b" } } },
  }
  assert.equal(await applyDshKeyBundle({ current, desired, credentials, credentialsPath: file }), 4)
  assert.deepEqual(calls.map((call) => call[0]).sort(), ["delete-record", "record", "set", "unset"])
  assert.equal(records.get("llm-pi-ai/new").key, "y")
})

test("push and pull share encrypted keys without exposing plaintext or grants", async (t) => {
  const server = await startMockServer()
  t.after(() => server.close())
  const space = "test/keys"
  const { token } = server.seed(space)
  const credA = join(await tempDir(), ".credentials.yaml")
  const credB = join(await tempDir(), ".credentials.yaml")
  await write(credA, sampleCredentials())
  await write(credB, [
    "# local machine note",
    "version: 1",
    "refs:",
    "  LOCAL_ONLY_KEY: local-only-value",
    "records:",
    "  other-plugin/session:",
    "    kind: grant",
    "    payload:",
    "      token: local-only-grant",
    "",
  ].join("\n"))
  const dirA = await tempDir()
  const dirB = await tempDir()
  const a = engineFor({ server, token, space, dir: dirA, credentialsPath: credA })
  const b = engineFor({ server, token, space, dir: dirB, credentialsPath: credB })

  const unlocked = await a.unlock(PASS)
  assert.equal(unlocked.unlocked, true)
  assert.deepEqual(unlocked.local, { refs: 2, records: 1 })
  assert.equal(unlocked.remote.present, false)
  const first = await a.push()
  assert.equal(first.uploaded, true)
  assert.deepEqual(first.total, { refs: 2, records: 1 })

  const client = createClient({ serverUrl: server.url, token })
  const remoteTree = await client.getSpace(space)
  const entry = remoteTree.entries.find((item) => item.path === KEY_SYNC_FILE)
  assert.ok(entry)
  const remoteWire = (await client.getBlob(entry.blob)).toString("utf8")
  assert.equal(remoteWire.includes("sk-deepseek-plaintext"), false)
  assert.equal(remoteWire.includes("provider-secret"), false)
  assert.equal(remoteWire.includes("env-secret-value"), false)
  assert.equal(remoteWire.includes("oauth-never-sync"), false)

  const stateText = await read(a.stateFile)
  assert.equal(stateText.includes("sk-deepseek-plaintext"), false)
  const materialText = await read(join(dirA, "key-material.json"))
  assert.equal(materialText.includes(PASS), false)
  assert.equal(materialText.includes("sk-deepseek-plaintext"), false)

  const locked = await b.status()
  assert.equal(locked.unlocked, false)
  assert.equal(locked.remote.present, true)
  await assert.rejects(() => b.unlock("wrong passphrase for test"), (error) => {
    assert.equal(error.code, "keys-wrong-passphrase")
    return true
  })
  await assert.rejects(() => b.pull(), (error) => {
    assert.equal(error.code, "keys-locked")
    return true
  })
  const opened = await b.unlock(PASS)
  assert.equal(opened.unlocked, true)
  assert.deepEqual(opened.remote, { present: true, refs: 2, records: 1 })
  const pulled = await b.pull()
  assert.equal(pulled.changed, 3)
  assert.ok(pulled.backupDir)
  const bBackup = await read(join(pulled.backupDir, ".credentials.yaml"))
  assert.match(bBackup, /local-only-grant/)
  assert.equal(bBackup.includes("sk-deepseek-plaintext"), false)
  const bAfterPull = await readDshKeyBundle(credB)
  assert.equal(bAfterPull.refs.DEEPSEEK_API_KEY, "sk-deepseek-plaintext-123456")
  assert.equal(bAfterPull.refs.LOCAL_ONLY_KEY, "local-only-value")
  assert.equal(bAfterPull.records["llm-pi-ai/opencode-go"].key, "provider-secret-value")
  assert.equal(JSON.stringify(bAfterPull).includes("oauth-never-sync"), false)
  assert.equal(JSON.stringify(bAfterPull).includes("local-only-grant"), false)
  const bText = await read(credB)
  assert.match(bText, /# local machine note/)
  assert.match(bText, /local-only-grant/)

  const edited = parseDshKeyBundle(await read(credB))
  edited.refs.DEEPSEEK_API_KEY = "sk-rotated-on-b"
  edited.refs.NEW_ON_B = "added-on-b"
  edited.records["llm-pi-ai/opencode-go"].env.OPENCODE_GO_API_KEY = "env-rotated-on-b"
  await applyDshKeyBundle({ current: await readDshKeyBundle(credB), desired: edited, credentialsPath: credB })
  const second = await b.push()
  assert.equal(second.uploaded, true)
  const aPull = await a.pull()
  assert.equal(aPull.changed > 0, true)
  const aAfter = await readDshKeyBundle(credA)
  assert.equal(aAfter.refs.DEEPSEEK_API_KEY, "sk-rotated-on-b")
  assert.equal(aAfter.refs.NEW_ON_B, "added-on-b")
  assert.equal(aAfter.records["llm-pi-ai/opencode-go"].env.OPENCODE_GO_API_KEY, "env-rotated-on-b")
  const aText = await read(credA)
  assert.match(aText, /# Keep this personal note/)
  assert.match(aText, /oauth-never-sync/)
})

test("stale unlock material reports the remote mismatch and a fresh passphrase replaces it", async (t) => {
  const server = await startMockServer()
  t.after(() => server.close())
  const space = "test/keys-stale"
  const { token } = server.seed(space)
  const credA = join(await tempDir(), ".credentials.yaml")
  const credB = join(await tempDir(), ".credentials.yaml")
  await write(credA, sampleCredentials())
  await write(credB, "version: 1\nrefs: {}\nrecords: {}\n")
  const dirA = await tempDir()
  const dirB = await tempDir()
  const a = engineFor({ server, token, space, dir: dirA, credentialsPath: credA })
  const b = engineFor({ server, token, space, dir: dirB, credentialsPath: credB })

  // B creates unlock material while the space is empty; A then uploads a
  // bundle encrypted with a different passphrase.
  const other = "a completely different passphrase"
  await b.unlock(other)
  assert.equal((await b.localStatus()).unlocked, true)
  await a.unlock(PASS)
  await a.push()

  const stale = await b.status()
  assert.equal(stale.unlocked, true)
  assert.equal(stale.remote.present, true)
  assert.equal(stale.remote.refs, undefined)
  assert.equal(stale.remoteError.code, "keys-wrong-passphrase")
  await assert.rejects(() => b.pull(), (error) => {
    assert.equal(error.code, "keys-wrong-passphrase")
    return true
  })
  await assert.rejects(() => b.unlock(other), (error) => {
    assert.equal(error.code, "keys-wrong-passphrase")
    return true
  })

  const replaced = await b.unlock(PASS)
  assert.equal(replaced.unlocked, true)
  assert.deepEqual(replaced.remote, { present: true, refs: 2, records: 1 })
  assert.equal(replaced.remoteError, undefined)
  const pulled = await b.pull()
  assert.ok(pulled.changed > 0)
  const pulledBundle = await readDshKeyBundle(credB)
  assert.equal(pulledBundle.refs.DEEPSEEK_API_KEY, "sk-deepseek-plaintext-123456")
  const material = await b.materials.get(space, server.url)
  const check = await keyMaterialFromPassphrase(PASS, material.kdf)
  assert.equal(material.key, check.key)
})

test("the same passphrase works after two machines independently created material", async (t) => {
  const server = await startMockServer()
  t.after(() => server.close())
  const space = "test/keys-salt"
  const { token } = server.seed(space)
  const credA = join(await tempDir(), ".credentials.yaml")
  const credB = join(await tempDir(), ".credentials.yaml")
  await write(credA, sampleCredentials())
  await write(credB, "version: 1\nrefs: {}\nrecords: {}\n")
  const a = engineFor({ server, token, space, dir: await tempDir(), credentialsPath: credA })
  const b = engineFor({ server, token, space, dir: await tempDir(), credentialsPath: credB })

  // Both machines configure the same passphrase while the space is empty, so
  // each creates its own random KDF salt and derived key.
  await a.unlock(PASS)
  await b.unlock(PASS)
  const materialA = await a.materials.get(space, server.url)
  const materialB = await b.materials.get(space, server.url)
  assert.notEqual(materialA.kdf.salt, materialB.kdf.salt)
  assert.notEqual(materialA.key, materialB.key)
  await a.push()

  const stale = await b.status()
  assert.equal(stale.unlocked, true)
  assert.equal(stale.remoteError.code, "keys-wrong-passphrase")

  // The same passphrase now re-derives the key with the server's salt.
  const recovered = await b.unlock(PASS)
  assert.equal(recovered.unlocked, true)
  assert.equal(recovered.remoteError, undefined)
  assert.deepEqual(recovered.remote, { present: true, refs: 2, records: 1 })
  const updated = await b.materials.get(space, server.url)
  assert.equal(updated.kdf.salt, materialA.kdf.salt)
  assert.equal(updated.key, materialA.key)
  await b.pull()
  const pulledBundle = await readDshKeyBundle(credB)
  assert.equal(pulledBundle.refs.DEEPSEEK_API_KEY, "sk-deepseek-plaintext-123456")
})

test("normal config sync preserves the encrypted key file in both directions", async (t) => {
  const server = await startMockServer()
  t.after(() => server.close())
  const space = "test/keys-passthrough"
  const { token } = server.seed(space)
  const credA = join(await tempDir(), ".credentials.yaml")
  await write(credA, sampleCredentials())
  const a = engineFor({ server, token, space, dir: await tempDir(), credentialsPath: credA })
  await a.unlock(PASS)
  await a.push()

  const client = createClient({ serverUrl: server.url, token })
  const before = await client.getSpace(space)
  const beforeEntry = before.entries.find((entry) => entry.path === KEY_SYNC_FILE)
  assert.ok(beforeEntry)

  const roomA = await tempDir()
  const roomB = await tempDir()
  await write(join(roomA, "cordis.patch.yml"), "value: one\n")
  const adapterA = resolveAdapter("dsh", { root: roomA, profile: "desktop" })
  const adapterB = resolveAdapter("dsh", { root: roomB, profile: "desktop" })
  const syncA = createSync({ client, adapter: adapterA, space, device: "a", dir: await tempDir() })
  const syncB = createSync({ client, adapter: adapterB, space, device: "b", dir: await tempDir() })
  await syncA.push()
  const afterPush = await client.getSpace(space)
  assert.equal(afterPush.entries.find((entry) => entry.path === KEY_SYNC_FILE).blob, beforeEntry.blob)

  await syncB.pull()
  assert.equal(await read(join(roomB, "cordis.patch.yml")), "value: one\n")
  await assert.rejects(() => stat(join(roomB, KEY_SYNC_FILE)), (error) => error.code === "ENOENT")
  await a.pull()
  assert.equal((await readDshKeyBundle(credA)).refs.DEEPSEEK_API_KEY, "sk-deepseek-plaintext-123456")
})

test("the CLI unlocks, pushes and pulls encrypted keys without passphrase arguments", async (t) => {
  const server = await startMockServer()
  t.after(() => server.close())
  const space = "test/cli-keys"
  const dshA = await tempDir()
  const dshB = await tempDir()
  const credA = join(dshA, ".credentials.yaml")
  const credB = join(dshB, ".credentials.yaml")
  await write(credA, sampleCredentials())
  await write(credB, "version: 1\nrefs: {}\nrecords: {}\n")
  const envA = {
    ...process.env,
    CONFIG_SYNC_HOME: await tempDir(),
    CONFIG_SYNC_URL: server.url,
    CONFIG_SYNC_ADMIN_TOKEN: server.adminToken,
    DSH_HOME: dshA,
    CONFIG_SYNC_KEY_PASSPHRASE: PASS,
  }
  await run(process.execPath, [CLI, "init", "--space", space, "--json"], { env: envA })
  const unlocked = await run(process.execPath, [CLI, "keys-unlock", "--space", space, "--json"], { env: envA })
  assert.equal(JSON.parse(unlocked.stdout).unlocked, true)
  const pushed = await run(process.execPath, [CLI, "keys-push", "--space", space, "--json"], { env: envA })
  assert.equal(JSON.parse(pushed.stdout).uploaded, true)
  const issued = await run(process.execPath, [CLI, "pair-issue", "--space", space, "--json"], { env: envA })
  const envB = {
    ...process.env,
    CONFIG_SYNC_HOME: await tempDir(),
    CONFIG_SYNC_URL: server.url,
    DSH_HOME: dshB,
    CONFIG_SYNC_KEY_PASSPHRASE: PASS,
  }
  await run(process.execPath, [CLI, "pair", JSON.parse(issued.stdout).code, "--json"], { env: envB })
  await run(process.execPath, [CLI, "keys-unlock", "--space", space, "--json"], { env: envB })
  const pulled = await run(process.execPath, [CLI, "keys-pull", "--space", space, "--json"], { env: envB })
  assert.equal(JSON.parse(pulled.stdout).changed, 3)
  const pulledBundle = await readDshKeyBundle(credB)
  assert.equal(pulledBundle.refs.DEEPSEEK_API_KEY, "sk-deepseek-plaintext-123456")
  assert.equal(pulledBundle.records["llm-pi-ai/opencode-go"].key, "provider-secret-value")
  assert.equal(JSON.stringify(pulledBundle).includes("oauth-never-sync"), false)
  const status = await run(process.execPath, [CLI, "keys-status", "--space", space, "--json"], { env: envB })
  assert.equal(JSON.parse(status.stdout).unlocked, true)
  const forgotten = await run(process.execPath, [CLI, "keys-forget", "--space", space, "--json"], { env: envB })
  assert.equal(JSON.parse(forgotten.stdout).removed, true)
})
