import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import {
  applyPlugins,
  captureManifest,
  compareVersions,
  diffManifests,
  installMissing,
  isLocalLinkSpec,
  localLinkEntries,
  parseManifest,
  planPlugins,
  readManifest,
  specOf,
} from "../lib/plugins.js"

test("plugins.json validates entries and rejects unusable ones", () => {
  const manifest = parseManifest({
    version: 1,
    plugins: [
      { name: "dsh-context", version: "0.94.1" },
      { name: "@suirenx/dsh-config-sync", spec: "link:/opt/suirenx/config-sync" },
    ],
  })
  assert.deepEqual(manifest.plugins.map((entry) => entry.name), ["dsh-context", "@suirenx/dsh-config-sync"])
  assert.equal(manifest.version, 1)

  assert.throws(() => parseManifest([]), /must hold an object/)
  assert.throws(() => parseManifest({ version: 2 }), /unsupported/)
  assert.throws(() => parseManifest({ plugins: {} }), /must be an array/)
  assert.throws(() => parseManifest({ plugins: [{ name: "" }] }), /must be a package name/)
  assert.throws(() => parseManifest({ plugins: [{ name: "a b" }] }), /must be a package name/)
  assert.throws(() => parseManifest({ plugins: [{ name: "-x" }] }), /must be a package name/)
  assert.throws(() => parseManifest({ plugins: [{ name: "a", version: "-1" }] }), /version/)
  assert.throws(() => parseManifest({ plugins: [{ name: "a", spec: "-rm" }] }), /install spec/)
  assert.throws(() => parseManifest({ plugins: [{ name: "a", enabled: "yes" }] }), /enabled/)
  assert.throws(() => parseManifest({ plugins: [{ name: "a" }, { name: "a" }] }), /duplicate/)
})

test("a missing plugins.json declares nothing, invalid JSON fails closed", async () => {
  const root = await mkdtemp(join(tmpdir(), "config-sync-manifest-"))
  const absent = await readManifest(root)
  assert.equal(absent.present, false)
  assert.deepEqual(absent.plugins, [])

  await writeFile(join(root, "plugins.json"), "{not json")
  await assert.rejects(readManifest(root), /not valid JSON/)

  await writeFile(join(root, "plugins.json"), JSON.stringify({ plugins: [{ name: "dsh-context", version: "1.0.0" }] }))
  const present = await readManifest(root)
  assert.equal(present.present, true)
  assert.equal(present.plugins[0].version, "1.0.0")
})

test("an entry installs its explicit spec, then name@version", () => {
  assert.equal(specOf({ name: "dsh-context" }), "dsh-context")
  assert.equal(specOf({ name: "dsh-context", version: "1.2.3" }), "dsh-context@1.2.3")
  assert.equal(specOf({ name: "dsh-context", version: "1.2.3", spec: "link:/tmp/x" }), "link:/tmp/x")
})

test("hosts is dropped and duplicate names always fail", () => {
  const manifest = parseManifest({ plugins: [{ name: "a", version: "1.0.0", hosts: ["mbp"] }] })
  assert.deepEqual(manifest.plugins, [{ name: "a", version: "1.0.0" }])
  assert.throws(() => parseManifest({ plugins: [
    { name: "a", spec: "link:/one", hosts: ["mbp"] },
    { name: "a", spec: "link:/two", hosts: ["desktop"] },
  ] }), /duplicate plugin a/)
})

test("local link entries are reported and never captured into the shared manifest", () => {
  const manifest = parseManifest({ plugins: [
    { name: "normal", version: "1.0.0" },
    { name: "linked", spec: "link:/Users/me/Desktop/plugin" },
  ] })
  assert.equal(isLocalLinkSpec("link:/Users/me/Desktop/plugin"), true)
  assert.equal(isLocalLinkSpec("normal@1.0.0"), false)
  assert.deepEqual(localLinkEntries(manifest).map(entry => entry.name), ["linked"])
})

test("the plan separates missing plugins from version drift", () => {
  const manifest = parseManifest({
    plugins: [
      { name: "present-exact", version: "1.0.0" },
      { name: "present-range", version: "2.0.0" },
      { name: "absent" },
    ],
  })
  const plan = planPlugins({
    manifest,
    dependencies: { "present-exact": "1.0.0", "present-range": "^2.0.0" },
  })
  assert.deepEqual(plan.wanted.map((entry) => entry.name), ["present-exact", "present-range", "absent"])
  assert.deepEqual(plan.missing.map((entry) => entry.name), ["absent"])
  assert.deepEqual(plan.drifted.map((entry) => [entry.name, entry.declared]), [["present-range", "^2.0.0"]])
})

test("compareVersions orders plain semver and rejects ranges", () => {
  assert.equal(compareVersions("0.94.1", "0.88.0"), 1)
  assert.equal(compareVersions("0.88.0", "0.94.1"), -1)
  assert.equal(compareVersions("1.0.0", "1.0.0"), 0)
  assert.equal(compareVersions("1.0.0-rc.2", "1.0.0-rc.1"), 1)
  assert.equal(compareVersions("1.0.0", "1.0.0-rc.1"), 1)
  assert.equal(compareVersions("^2.0.0", "2.0.0"), null)
})

test("a plain version increase is upgradable; a decrease is only drift", () => {
  const manifest = parseManifest({
    plugins: [
      { name: "forward", version: "0.94.1" },
      { name: "backward", version: "0.88.0" },
    ],
  })
  const plan = planPlugins({ manifest, dependencies: { forward: "0.88.0", backward: "0.94.1" } })
  assert.deepEqual(plan.upgradable.map((entry) => [entry.name, entry.declared]), [["forward", "0.88.0"]])
  assert.deepEqual(plan.drifted.map((entry) => entry.name), ["forward", "backward"])
})

test("an explicit spec is never reported as version drift", () => {
  const manifest = parseManifest({ plugins: [{ name: "@suirenx/dsh-config-sync", spec: "link:/tmp/plugin", version: "0.3.1" }] })
  const plan = planPlugins({ manifest, dependencies: { "@suirenx/dsh-config-sync": "link:/elsewhere" } })
  assert.deepEqual(plan.missing, [])
  assert.deepEqual(plan.drifted, [])
})

test("enabled only controls selection; pinned entries still install", () => {
  const manifest = parseManifest({
    plugins: [
      { name: "enable-only", enabled: true },
      { name: "disable-only", enabled: false },
      { name: "enable-installed", version: "1.0.0", enabled: true },
      { name: "disable-installed", version: "1.0.0", enabled: false },
      { name: "disable-versioned", version: "2.0.0", enabled: false },
    ],
  })
  const plan = planPlugins({
    manifest,
    dependencies: { "enable-installed": "1.0.0", "disable-installed": "1.0.0" },
    bundles: ["disable-installed"],
  })
  assert.deepEqual(plan.missing.map((entry) => [entry.name, entry.enabled]), [["disable-versioned", false]])
  assert.deepEqual(plan.enable.map((entry) => entry.name), ["enable-only", "enable-installed"])
  assert.deepEqual(plan.disable.map((entry) => entry.name), ["disable-installed"])
})

test("capture records the current selection and appends missing bundles", () => {
  const manifest = parseManifest({
    plugins: [
      { name: "on", version: "1.0.0", enabled: true },
      { name: "off", version: "2.0.0", enabled: true },
    ],
  })
  const dependencies = { on: "1.0.0", off: "2.0.0", added: "3.0.0", linked: "link:/tmp/x" }
  const captured = captureManifest({
    manifest,
    dependencies,
    bundles: ["on", "added", "linked", "@deepseek-ai/dsh-base"],
  })
  assert.deepEqual(captured.plugins.map((entry) => [entry.name, entry.enabled]), [
    ["on", true],
    ["off", false],
    ["added", true],
  ])
  assert.equal(captured.plugins.some((entry) => entry.name === "@deepseek-ai/dsh-base"), false)
  assert.equal(captured.plugins.find((entry) => entry.name === "added").version, "3.0.0")
  assert.equal(captured.plugins.some((entry) => entry.name === "linked"), false)

  const again = captureManifest({ manifest: captured, dependencies, bundles: ["on", "added", "linked"] })
  assert.deepEqual(again.plugins, captured.plugins)
})

test("capture adopts this machine's installed versions and specs", () => {
  const manifest = parseManifest({
    plugins: [
      { name: "dsh-context", version: "0.94.1", enabled: true },
      { name: "linked", spec: "link:/old", enabled: true },
      { name: "switched", spec: "link:/old", enabled: true },
      { name: "missing", version: "1.0.0", enabled: true },
      { name: "installed-off", version: "1.0.0", enabled: true },
      { name: "provided-off", enabled: true },
    ],
  })
  const dependencies = {
    "dsh-context": "0.95.0",
    linked: "link:/new",
    switched: "2.0.0",
    "installed-off": "1.0.0",
  }
  const bundles = ["dsh-context", "linked", "switched"]
  const captured = captureManifest({ manifest, dependencies, bundles })
  const byName = Object.fromEntries(captured.plugins.map((entry) => [entry.name, entry]))
  assert.equal(byName["dsh-context"].version, "0.95.0")
  assert.equal(byName.linked, undefined)
  assert.equal(byName.switched.version, "2.0.0")
  assert.equal(byName.switched.spec, undefined)
  assert.equal(byName.missing, undefined)
  assert.deepEqual(byName["installed-off"], { name: "installed-off", version: "1.0.0", enabled: false })
  assert.deepEqual(byName["provided-off"], { name: "provided-off", enabled: false })
  assert.deepEqual(planPlugins({ manifest: parseManifest(captured), dependencies, bundles }).drifted, [])
  const again = captureManifest({ manifest: parseManifest(captured), dependencies, bundles })
  assert.deepEqual(again.plugins, captured.plugins)
})

test("capture drops switched-off pins for packages this profile does not have", () => {
  const manifest = parseManifest({
    plugins: [
      { name: "uninstalled-version", version: "1.0.0", enabled: true },
      { name: "uninstalled-spec", spec: "github:owner/repo#abc&path:/plugin", enabled: false },
      { name: "still-selected", version: "2.0.0", enabled: true },
    ],
  })
  const captured = captureManifest({ manifest, dependencies: {}, bundles: ["still-selected"] })
  assert.deepEqual(captured.plugins, [{ name: "still-selected", version: "2.0.0", enabled: true }])
})

test("manifest diff reports changed pins, selections and entries on one side only", () => {
  const local = parseManifest({
    plugins: [
      { name: "same", version: "1.0.0", enabled: true },
      { name: "pin", version: "2.0.0", enabled: true },
      { name: "flag", version: "1.0.0", enabled: true },
      { name: "local-only", version: "1.0.0", enabled: false },
    ],
  })
  const remote = parseManifest({
    plugins: [
      { name: "same", version: "1.0.0", enabled: true },
      { name: "pin", version: "1.5.0", enabled: true },
      { name: "flag", version: "1.0.0", enabled: false },
      { name: "remote-only", enabled: true },
    ],
  })
  const diff = diffManifests(local, remote)
  assert.deepEqual(diff.map((item) => [item.name, item.state]), [
    ["flag", "changed"],
    ["local-only", "only-local"],
    ["pin", "changed"],
    ["remote-only", "only-remote"],
  ])
  assert.deepEqual(diff.find((item) => item.name === "pin").changes, ["pin"])
  assert.deepEqual(diff.find((item) => item.name === "flag").changes, ["enabled"])
  assert.equal(diff.find((item) => item.name === "remote-only").remote.name, "remote-only")
})

test("installMissing installs only the given entries and forwards build approval", async () => {
  const calls = []
  const manager = {
    async installBundle(spec, options) {
      calls.push([spec, options])
      if (spec === "bad@1") {
        return { application: "failed", error: { code: "not-found", diagnostic: "no such package" }, pendingBuilds: ["esbuild"] }
      }
      return { application: "applied" }
    },
  }
  const results = await installMissing({
    manager,
    missing: [{ name: "ok", spec: "ok@1" }, { name: "bad", spec: "bad@1" }],
    approvedBuilds: ["esbuild"],
  })
  assert.deepEqual(calls.map((call) => call[0]), ["ok@1", "bad@1"])
  assert.deepEqual(calls[0][1], { saveExact: true, approvedBuilds: ["esbuild"] })
  assert.deepEqual(calls[1][1], { saveExact: true, approvedBuilds: ["esbuild"] })
  assert.equal(results[0].application, "applied")
  assert.equal(results[1].code, "not-found")
  assert.equal(results[1].message, "no such package")
  assert.deepEqual(results[1].pendingBuilds, ["esbuild"])
})

test("a thrown install is reported and does not stop the remaining entries", async () => {
  const manager = {
    async installBundle(spec) {
      if (spec === "boom") throw Object.assign(new Error("boom"), { code: "operation-error" })
      return { application: "restart-required", restartReason: "no-hmr" }
    },
  }
  const results = await installMissing({ manager, missing: [{ name: "boom", spec: "boom" }, { name: "later", spec: "later" }] })
  assert.equal(results[0].application, "failed")
  assert.equal(results[0].code, "operation-error")
  assert.equal(results[1].application, "restart-required")
  assert.equal(results[1].restartReason, "no-hmr")
})

test("an upgradable entry goes through updateBundle, not installBundle", async () => {
  const calls = []
  const manager = {
    async installBundle(spec) {
      calls.push(["install", spec])
      return { application: "applied" }
    },
    async updateBundle(name, version) {
      calls.push(["update", name, version])
      return { from: "0.88.0", to: "0.94.1", step: "install", result: { application: "applied" } }
    },
  }
  const results = await applyPlugins({
    manager,
    missing: [{ name: "new", spec: "new@1.0.0" }],
    upgradable: [{ name: "dsh-context", spec: "dsh-context@0.94.1", version: "0.94.1", declared: "0.88.0" }],
  })
  assert.deepEqual(calls, [["install", "new@1.0.0"], ["update", "dsh-context", "0.94.1"]])
  assert.equal(results[1].from, "0.88.0")
  assert.equal(results[1].to, "0.94.1")
  assert.equal(results[1].application, "applied")
})

test("an official upgradable bundle is replaced by removeBundle and installBundle", async () => {
  const calls = []
  const name = "@deepseek-ai/dsh-subagent-codex"
  const manager = {
    async listBundles(options) {
      calls.push(["list", options])
      return [{ name, official: true, enabled: true, version: "0.3.0-rc.1" }]
    },
    async removeBundle(bundleName) {
      calls.push(["remove", bundleName])
      return { changed: true, application: "applied", stage: "remove", target: bundleName }
    },
    async installBundle(spec, options) {
      calls.push(["install", spec, options])
      return { changed: true, application: "restart-required", stage: "install", target: spec }
    },
    async updateBundle() {
      throw new Error("updateBundle must not be used for official bundles")
    },
  }
  const results = await applyPlugins({
    manager,
    upgradable: [{ name, spec: name + "@0.3.0-rc.2", version: "0.3.0-rc.2", declared: "0.3.0-rc.1", enabled: true }],
    approvedBuilds: ["esbuild"],
  })
  assert.deepEqual(calls, [
    ["list", { names: [name] }],
    ["remove", name],
    ["install", name + "@0.3.0-rc.2", {
      saveExact: true,
      enabled: true,
      expected: { name, version: "0.3.0-rc.2" },
      approvedBuilds: ["esbuild"],
    }],
  ])
  assert.equal(results[0].application, "restart-required")
  assert.equal(results[0].from, "0.3.0-rc.1")
  assert.equal(results[0].to, "0.3.0-rc.2")
})

test("a failed official upgrade restores the previous version", async () => {
  const calls = []
  const name = "@deepseek-ai/dsh-subagent-codex"
  const manager = {
    async listBundles() {
      return [{ name, official: true, enabled: true, version: "0.3.0-rc.1" }]
    },
    async removeBundle() {
      calls.push("remove")
      return { application: "applied" }
    },
    async installBundle(spec) {
      calls.push(spec)
      if (spec.endsWith("@0.3.0-rc.2")) return { application: "failed", error: { code: "incompatible-version" } }
      return { application: "applied" }
    },
  }
  const results = await applyPlugins({
    manager,
    upgradable: [{ name, spec: name + "@0.3.0-rc.2", version: "0.3.0-rc.2", declared: "0.3.0-rc.1", enabled: true }],
  })
  assert.deepEqual(calls, ["remove", name + "@0.3.0-rc.2", name + "@0.3.0-rc.1"])
  assert.equal(results[0].application, "failed")
  assert.equal(results[0].code, "incompatible-version")
  assert.equal(results[0].restore, "applied")
})

test("a failed official removal is reported without installing a replacement", async () => {
  const calls = []
  const name = "@deepseek-ai/dsh-subagent-codex"
  const manager = {
    async listBundles() {
      return [{ name, official: true, enabled: true, version: "0.3.0-rc.1" }]
    },
    async removeBundle() {
      calls.push("remove")
      return { application: "failed", error: { code: "stop-profile" } }
    },
    async installBundle(spec) {
      calls.push(spec)
      return { application: "applied" }
    },
  }
  const results = await applyPlugins({
    manager,
    upgradable: [{ name, spec: name + "@0.3.0-rc.2", version: "0.3.0-rc.2", declared: "0.3.0-rc.1", enabled: true }],
  })
  assert.deepEqual(calls, ["remove"])
  assert.equal(results[0].application, "failed")
  assert.equal(results[0].code, "stop-profile")
})

test("selection changes go through setBundleEnabled after installs", async () => {
  const calls = []
  const manager = {
    async installBundle(spec) {
      calls.push(["install", spec])
      return { application: "applied" }
    },
    async setBundleEnabled(name, enabled) {
      calls.push(["select", name, enabled])
      return { application: "applied" }
    },
  }
  const results = await applyPlugins({
    manager,
    missing: [{ name: "new", spec: "new@1.0.0" }],
    enable: [{ name: "on" }],
    disable: [{ name: "off" }],
  })
  assert.deepEqual(calls, [["install", "new@1.0.0"], ["select", "off", false], ["select", "on", true]])
  assert.equal(results[1].action, "disable")
  assert.equal(results[2].action, "enable")
})

test("a missing disabled entry installs with enabled false", async () => {
  const calls = []
  const manager = {
    async installBundle(spec, options) {
      calls.push([spec, options])
      return { application: "applied" }
    },
  }
  await applyPlugins({ manager, missing: [{ name: "off", spec: "off@1.0.0", enabled: false }] })
  assert.deepEqual(calls, [["off@1.0.0", { saveExact: true, enabled: false }]])
})

test("an incompatible install keeps the requirement for the report", async () => {
  const manager = {
    async installBundle() {
      return {
        application: "failed",
        error: {
          code: "incompatible-version",
          incompatible: [{ name: "old", version: "0.14.7", runtimeVersion: "0.3.0-rc.1", requirements: { "engines.dsh": "<0.3.0-0" } }],
        },
      }
    },
  }
  const results = await applyPlugins({ manager, missing: [{ name: "old", spec: "old@0.14.7" }] })
  assert.equal(results[0].code, "incompatible-version")
  assert.deepEqual(results[0].incompatible, [
    { name: "old", version: "0.14.7", runtimeVersion: "0.3.0-rc.1", requirements: { "engines.dsh": "<0.3.0-0" } },
  ])
})
