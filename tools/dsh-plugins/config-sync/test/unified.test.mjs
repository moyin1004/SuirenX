import { test } from "node:test"
import assert from "node:assert/strict"
import { runUnifiedSync } from "../lib/unified.js"

test("unified sync skips keys when no passphrase is configured", async () => {
  const calls = []
  const report = await runUnifiedSync({
    direction: "pull",
    files: {
      async sync(info) {
        calls.push(["files", info])
        return { wrote: ["cordis.patch.yml"] }
      },
    },
    keys: {
      async state() { return { enabled: true, unlocked: false } },
      async sync() {
        calls.push(["keys"])
        return { changed: 1 }
      },
    },
    plugins: {
      async sync(info) {
        calls.push(["plugins", info])
        return { skipped: true, reason: "nothing-to-apply" }
      },
    },
  })
  assert.deepEqual(calls.map((call) => call[0]), ["files", "plugins"])
  assert.deepEqual(report.files, { wrote: ["cordis.patch.yml"] })
  assert.deepEqual(report.keys, { skipped: true, reason: "no-passphrase" })
  assert.equal(report.plugins.skipped, true)
  assert.equal(report.ok, true)
})

test("unified sync runs keys with a passphrase or unlock material, then applies plugins", async () => {
  const calls = []
  let keyState = { enabled: true, unlocked: true }
  const report = await runUnifiedSync({
    direction: "push",
    conflictPolicy: "prefer-local",
    approvedBuilds: ["esbuild"],
    files: {
      async sync(info) {
        calls.push(["files", info])
        return { uploaded: 2 }
      },
    },
    keys: {
      async state() { return keyState },
      async sync(info) {
        calls.push(["keys", info])
        return { action: info.direction, changed: 1 }
      },
    },
    plugins: {
      async sync(info) {
        calls.push(["plugins", info])
        return { skipped: false, results: [] }
      },
    },
  })
  assert.deepEqual(calls.map((call) => call[0]), ["files", "keys", "plugins"])
  assert.equal(calls[0][1].conflictPolicy, "prefer-local")
  assert.equal(calls[0][1].allowSecrets, false)
  assert.deepEqual(calls[1][1], { direction: "push", passphrase: "", conflictPolicy: "prefer-local" })
  assert.deepEqual(calls[2][1].approvedBuilds, ["esbuild"])
  assert.equal(report.keys.action, "push")

  const given = []
  keyState = { enabled: true, unlocked: false }
  await runUnifiedSync({
    direction: "pull",
    passphrase: "correct horse battery staple",
    files: { async sync() { return {} } },
    keys: {
      async state() { return keyState },
      async sync(info) { given.push(info); return {} },
    },
  })
  assert.equal(given.length, 1)
  assert.equal(given[0].passphrase, "correct horse battery staple")
})

test("unified sync skips keys when disabled or unavailable and stops when files fail", async () => {
  let keysCalled = false
  const report = await runUnifiedSync({
    direction: "pull",
    files: { async sync() { return {} } },
    keys: {
      async state() { return { enabled: false, unlocked: true } },
      async sync() { keysCalled = true; return {} },
    },
  })
  assert.equal(keysCalled, false)
  assert.deepEqual(report.keys, { skipped: true, reason: "disabled" })

  let pluginCalled = false
  await assert.rejects(() => runUnifiedSync({
    direction: "push",
    files: { async sync() { throw Object.assign(new Error("conflict"), { code: "conflict" }) } },
    keys: { async state() { return { enabled: true, unlocked: true } }, async sync() { keysCalled = true } },
    plugins: { async sync() { pluginCalled = true; return {} } },
  }), (error) => error.code === "conflict")
  assert.equal(keysCalled, false)
  assert.equal(pluginCalled, false)
})
