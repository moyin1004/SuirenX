import { test } from "node:test"
import assert from "node:assert/strict"
import { canonicalTree, checkPath, revisionOf } from "../lib/protocol.js"
import { mergeTrees } from "../lib/merge.js"
import { BUILTIN_ADAPTERS, matchPath } from "../lib/adapters.js"
import { secretKind } from "../lib/sync.js"
import { buildTool } from "../lib/tool.js"
import { credentialIdFor } from "../lib/auth.js"

test("glob matching respects segments and depth", () => {
  assert.equal(matchPath("*.json", "a.json"), true)
  assert.equal(matchPath("*.json", "nested/a.json"), false)
  assert.equal(matchPath("nested/**/*.txt", "nested/deep/a.txt"), true)
  assert.equal(matchPath("nested/**/*.txt", "nested/a.txt"), true)
  assert.equal(matchPath("plugins/*/data.json", "plugins/calendar/data.json"), true)
  assert.equal(matchPath("plugins/*/data.json", "plugins/a/b/data.json"), false)
  assert.equal(matchPath("**/.env", "deep/.env"), true)
})

test("the DSH adapter syncs settings without install state", () => {
  const dsh = BUILTIN_ADAPTERS.dsh
  assert.deepEqual(dsh.include, ["cordis.patch.yml", "plugins.json"])
  assert.deepEqual(dsh.passthrough, ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".config-sync/keys.json"])
})

test("credential ids satisfy the Host key grammar and keep similar spaces distinct", () => {
  for (const space of ["dsh/desktop", "opencode/global", "obsidian/vault a", "Ünïcode/空间"]) {
    assert.match(credentialIdFor(space), /^[a-z][a-z0-9-]*$/)
  }
  assert.notEqual(credentialIdFor("dsh/desktop"), credentialIdFor("dsh-desktop"))
  assert.equal(credentialIdFor("dsh/desktop"), credentialIdFor("dsh/desktop"))
})

test("paths must stay relative and POSIX", () => {
  assert.equal(checkPath("a/b.json"), undefined)
  assert.notEqual(checkPath("/etc/passwd"), undefined)
  assert.notEqual(checkPath("../escape"), undefined)
  assert.notEqual(checkPath("a//b"), undefined)
  assert.notEqual(checkPath("a" + String.fromCharCode(92) + "b"), undefined)
})

test("one canonical tree names one revision regardless of input order", () => {
  const a = { entries: [{ path: "b", blob: "sha256:2", size: 2 }, { path: "a", blob: "sha256:1", size: 1 }], tombstones: [] }
  const b = { entries: [{ path: "a", blob: "sha256:1", size: 1 }, { path: "b", blob: "sha256:2", size: 2 }], tombstones: [] }
  assert.equal(canonicalTree(a), canonicalTree(b))
  assert.equal(revisionOf(a), revisionOf(b))
  assert.equal(revisionOf(a).startsWith("sha256:"), true)
})

test("the merge prefers the side that moved and reports the other", () => {
  const base = { entries: [{ path: "a", blob: "sha256:base", size: 1 }], tombstones: [] }
  const local = { entries: [{ path: "a", blob: "sha256:local", size: 1 }], tombstones: [] }
  const remote = { entries: [{ path: "a", blob: "sha256:remote", size: 1 }], tombstones: [] }
  const unchanged = mergeTrees({ base, local, remote: base })
  assert.equal(unchanged.tree.entries[0].blob, "sha256:local")
  const conflicted = mergeTrees({ base, local, remote })
  assert.equal(conflicted.ok, false)
  assert.deepEqual(conflicted.conflicts, ["a"])
  const localWins = mergeTrees({ base, local, remote, policy: "prefer-local" })
  assert.equal(localWins.tree.entries[0].blob, "sha256:local")
  const both = mergeTrees({ base, local, remote, policy: "keep-both", device: "mbp" })
  assert.deepEqual(both.copies.map((copy) => copy.path), ["a.conflict-mbp"])
  assert.equal(both.copies[0].entry.path, "a.conflict-mbp")
})

test("a deletion on one side wins when the other side did not move", () => {
  const base = { entries: [{ path: "a", blob: "sha256:1", size: 1 }], tombstones: [] }
  const local = { entries: [], tombstones: [] }
  const merged = mergeTrees({ base, local, remote: base })
  assert.deepEqual(merged.tree.tombstones, ["a"])
  assert.equal(merged.tree.entries.length, 0)
})

test("only literal secrets are flagged", () => {
  assert.equal(secretKind("YUQUE_TOKEN: 'abcdefghijklmnop'"), "token")
  assert.equal(secretKind("apiKey: abcdefghijklmnop"), undefined)
  assert.equal(secretKind("YUQUE_TOKEN: '" + "$" + "{credential:YUQUE_TOKEN}'"), undefined)
  assert.equal(secretKind("key: '" + "$" + "{var:TOKEN}'"), undefined)
  assert.equal(secretKind("tokenizer: \"a-very-long-file-name\""), undefined)
  assert.equal(secretKind("sk-abcdefghijklmnopqrst"), "openai-style key")
})

test("the tool takes no token parameter", () => {
  const definition = buildTool({ defineTool: (value) => value, service: { run: async () => ({}) } })
  assert.equal(definition.name, "config_sync")
  assert.deepEqual(Object.keys(definition.parameters).sort(), ["action", "code", "conflict"])
  assert.deepEqual(definition.parameters.action.enum, [
    "status", "pull", "push", "plugins", "pair", "pair_issue", "logout",
    "keys_status", "keys_push", "keys_pull", "keys_forget",
  ])
  assert.deepEqual(definition.parameters.conflict.enum, ["abort", "keep-both", "prefer-local", "prefer-remote"])
  assert.equal(definition.parameters.code.type, "string")
  assert.equal(definition.description.includes("Tokens are never parameters"), true)
})
