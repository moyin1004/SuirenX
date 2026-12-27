/**
 * Machine-neutral plugin intent. plugins.json travels with the synced settings
 * and names the bundles this profile wants on a machine; installing it is a
 * separate, user-confirmed action because packages execute code locally.
 * Machine-local `link:` dependencies are not portable and never enter it.
 */
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { SyncError } from "./protocol.js"

export const MANIFEST_FILE = "plugins.json"

const NAME_PATTERN = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i
const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

function parseVersion(value) {
  const match = VERSION_PATTERN.exec(String(value).trim())
  if (match === null) return null
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] ?? null]
}

function comparePrerelease(left, right) {
  const a = left.split(".")
  const b = right.split(".")
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if (a[index] === undefined) return -1
    if (b[index] === undefined) return 1
    const aNumeric = /^\d+$/.test(a[index])
    const bNumeric = /^\d+$/.test(b[index])
    if (aNumeric && bNumeric) {
      const delta = Number(a[index]) - Number(b[index])
      if (delta !== 0) return delta < 0 ? -1 : 1
    } else if (aNumeric !== bNumeric) {
      return aNumeric ? -1 : 1
    } else if (a[index] !== b[index]) {
      return a[index] < b[index] ? -1 : 1
    }
  }
  return 0
}

/** Compare two plain semantic versions; null when either is not a plain version. */
export function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (a === null || b === null) return null
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] < b[index] ? -1 : 1
  }
  if (a[3] === null && b[3] === null) return 0
  if (a[3] === null) return 1
  if (b[3] === null) return -1
  return comparePrerelease(a[3], b[3])
}

function field(value) {
  return typeof value === "string" ? value.trim() : ""
}

function invalid(message) {
  return new SyncError("manifest-invalid", message)
}

/** The package-manager spec an entry installs: an explicit spec wins, then name@version. */
export function specOf(entry) {
  if (entry.spec !== undefined) return entry.spec
  return entry.version === undefined ? entry.name : entry.name + "@" + entry.version
}

/** Whether an install spec points at a directory on this machine only. */
export function isLocalLinkSpec(spec) {
  return typeof spec === "string" && spec.trim().toLowerCase().startsWith("link:")
}

/** Manifest entries whose explicit install spec is a machine-local link. */
export function localLinkEntries(manifest) {
  if (manifest === null || typeof manifest !== "object" || !Array.isArray(manifest.plugins)) return []
  return manifest.plugins.filter(entry => entry !== null && typeof entry === "object" && isLocalLinkSpec(entry.spec))
}

function validateEntry(raw, index) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw invalid("plugins[" + index + "] must be an object")
  }
  const name = field(raw.name)
  if (name === "" || name.length > 214 || !NAME_PATTERN.test(name)) {
    throw invalid("plugins[" + index + "].name must be a package name")
  }
  const entry = { name }
  if (raw.version !== undefined) {
    const version = field(raw.version)
    if (version === "" || version.startsWith("-") || version.length > 80) {
      throw invalid("plugins[" + index + "].version must be a version or range")
    }
    entry.version = version
  }
  if (raw.spec !== undefined) {
    const spec = field(raw.spec)
    if (spec === "" || spec.startsWith("-") || spec.length > 500) {
      throw invalid("plugins[" + index + "].spec must be an install spec")
    }
    entry.spec = spec
  }
  if (raw.enabled !== undefined) {
    if (typeof raw.enabled !== "boolean") throw invalid("plugins[" + index + "].enabled must be a boolean")
    entry.enabled = raw.enabled
  }
  return entry
}

/** Validate a parsed plugins.json document and drop unknown keys. */
export function parseManifest(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw invalid(MANIFEST_FILE + " must hold an object")
  }
  if (value.version !== undefined && value.version !== 1) {
    throw invalid("unsupported " + MANIFEST_FILE + " version " + String(value.version))
  }
  const raw = value.plugins ?? []
  if (!Array.isArray(raw)) throw invalid("plugins must be an array")
  if (raw.length > 200) throw invalid("plugins may list at most 200 entries")
  const plugins = raw.map(validateEntry)
  const seen = new Set()
  for (const entry of plugins) {
    if (seen.has(entry.name)) throw invalid("duplicate plugin " + entry.name)
    seen.add(entry.name)
  }
  return { version: 1, plugins }
}

/** Read the manifest from a profile root; a missing file declares nothing. */
export async function readManifest(root) {
  let text
  try {
    text = await readFile(join(root, MANIFEST_FILE), "utf8")
  } catch (error) {
    if (error.code === "ENOENT") return { present: false, ...parseManifest({}) }
    throw new SyncError("manifest-unreadable", "cannot read " + MANIFEST_FILE + ": " + String(error.message))
  }
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw invalid(MANIFEST_FILE + " is not valid JSON")
  }
  return { present: true, ...parseManifest(value) }
}

/**
 * Compare declared intent with what this profile already depends on and has
 * selected. A name the profile does not declare is missing. A different
 * version is drift; a plain semantic version above the declared one is also
 * listed as upgradable, while a decrease, range or `link:` declaration stays
 * drift-only. An explicit `enabled` also plans a bundle selection change; it
 * never suppresses installation, so a disabled pinned entry is still installed
 * and left unselected.
 */
export function planPlugins({ manifest, dependencies = {}, bundles = [] }) {
  const wanted = []
  const missing = []
  const drifted = []
  const upgradable = []
  const enable = []
  const disable = []
  const selected = new Set(bundles)
  for (const entry of manifest.plugins) {
    const item = { name: entry.name, spec: specOf(entry) }
    if (entry.version !== undefined) item.version = entry.version
    if (entry.enabled !== undefined) item.enabled = entry.enabled
    wanted.push(item)
    const isSelected = selected.has(entry.name)
    const declared = dependencies[item.name]
    const versionless = entry.version === undefined && entry.spec === undefined
    if (declared === undefined) {
      if (versionless) {
        if (entry.enabled === true) {
          if (!isSelected) enable.push({ name: entry.name })
        } else if (entry.enabled === false) {
          if (isSelected) disable.push({ name: entry.name })
        } else {
          missing.push(item)
        }
      } else {
        missing.push(item)
      }
      continue
    }
    if (entry.enabled === true && !isSelected) enable.push({ name: entry.name })
    if (entry.enabled === false && isSelected) disable.push({ name: entry.name })
    if (entry.version !== undefined && entry.spec === undefined && declared !== entry.version) {
      const drift = { ...item, declared }
      drifted.push(drift)
      if (compareVersions(entry.version, declared) === 1) upgradable.push(drift)
    }
  }
  return { wanted, missing, drifted, upgradable, enable, disable }
}

function pinKey(entry) {
  if (entry.spec !== undefined) return "spec:" + entry.spec
  return entry.version === undefined ? "name" : "version:" + entry.version
}

/** Plugin entries whose local and remote declarations differ, sorted by name. */
export function diffManifests(local, remote) {
  const localMap = new Map((local?.plugins ?? []).map((entry) => [entry.name, entry]))
  const remoteMap = new Map((remote?.plugins ?? []).map((entry) => [entry.name, entry]))
  const names = Array.from(new Set([...localMap.keys(), ...remoteMap.keys()])).sort()
  const differences = []
  for (const name of names) {
    const left = localMap.get(name)
    const right = remoteMap.get(name)
    if (left === undefined) {
      differences.push({ name, state: "only-remote", remote: right })
      continue
    }
    if (right === undefined) {
      differences.push({ name, state: "only-local", local: left })
      continue
    }
    const changes = []
    if (pinKey(left) !== pinKey(right)) changes.push("pin")
    if ((left.enabled ?? null) !== (right.enabled ?? null)) changes.push("enabled")
    if (changes.length === 0) continue
    differences.push({ name, state: "changed", changes, local: left, remote: right })
  }
  return differences
}

function incompatibleOf(error, entry) {
  if (!Array.isArray(error?.incompatible)) return undefined
  return error.incompatible.map((item) => ({
    name: String(item?.name ?? entry.name),
    version: String(item?.version ?? entry.version ?? ""),
    runtimeVersion: String(item?.runtimeVersion ?? ""),
    requirements: item?.requirements !== null && typeof item?.requirements === "object" ? item.requirements : {},
  }))
}

function failure(entry, error) {
  const result = {
    name: entry.name,
    spec: entry.spec,
    application: "failed",
    code: String(error?.code ?? "install-failed"),
    message: String(error?.message ?? error),
  }
  const incompatible = incompatibleOf(error, entry)
  if (incompatible !== undefined) result.incompatible = incompatible
  return result
}

function changeResult(entry, outcome) {
  const value = outcome ?? {}
  const error = value.error ?? {}
  const result = {
    name: entry.name,
    spec: entry.spec,
    application: String(value.application ?? "unknown"),
  }
  if (entry.declared !== undefined) {
    result.from = entry.declared
    result.to = entry.version
  }
  if (error.code !== undefined) result.code = String(error.code)
  if (error.diagnostic !== undefined) result.message = String(error.diagnostic)
  const incompatible = incompatibleOf(error, entry)
  if (incompatible !== undefined) result.incompatible = incompatible
  if (Array.isArray(value.pendingBuilds) && value.pendingBuilds.length > 0) {
    result.pendingBuilds = value.pendingBuilds.map(String)
  }
  if (value.restartReason !== undefined) result.restartReason = String(value.restartReason)
  return result
}

async function installOne(manager, entry, approvedBuilds) {
  const options = { saveExact: true }
  if (approvedBuilds !== undefined) options.approvedBuilds = approvedBuilds
  if (entry.enabled !== undefined) options.enabled = entry.enabled
  return changeResult(entry, await manager.installBundle(entry.spec, options))
}

function isFailed(outcome) {
  return outcome?.application === "failed" || outcome?.application === "cancelled"
}

/** The listed official bundle for this name, when the host lists bundles. */
async function officialBundleOf(manager, name) {
  if (typeof manager.listBundles !== "function") return undefined
  const listed = await manager.listBundles({ names: [name] })
  if (!Array.isArray(listed)) return undefined
  const bundle = listed.find((item) => item?.name === name)
  return bundle?.official === true ? bundle : undefined
}

/**
 * Official bundles do not go through updateBundle: the manager's update path
 * only accepts third-party bundles. Replace one the way the Plugins page does:
 * remove it, install the offered exact version, and restore the old version
 * when that installation fails.
 */
async function updateOfficial(manager, entry, bundle, approvedBuilds) {
  if (typeof manager.removeBundle !== "function") {
    throw Object.assign(new Error("this composition cannot update an installed bundle"), { code: "updater-unavailable" })
  }
  const from = entry.declared ?? bundle.version
  const removal = await manager.removeBundle(entry.name)
  if (isFailed(removal)) {
    const result = changeResult(entry, removal)
    if (from !== undefined) result.from = String(from)
    result.to = String(entry.version)
    return result
  }
  const options = {
    saveExact: true,
    enabled: bundle.enabled === true,
    expected: { name: entry.name, version: entry.version },
  }
  if (approvedBuilds !== undefined) options.approvedBuilds = approvedBuilds
  const installed = await manager.installBundle(entry.spec, options)
  const result = changeResult(entry, installed)
  if (from !== undefined) result.from = String(from)
  result.to = String(entry.version)
  if (isFailed(installed) && from !== undefined) {
    try {
      const restored = await manager.installBundle(entry.name + "@" + from, {
        saveExact: true,
        enabled: bundle.enabled === true,
      })
      result.restore = String(restored?.application ?? restored)
    } catch {
      result.restore = "failed"
    }
  }
  return result
}

async function updateOne(manager, entry, approvedBuilds) {
  const official = await officialBundleOf(manager, entry.name)
  if (official !== undefined) return updateOfficial(manager, entry, official, approvedBuilds)
  if (typeof manager.updateBundle !== "function") {
    throw Object.assign(new Error("this composition cannot update an installed bundle"), { code: "updater-unavailable" })
  }
  const options = {}
  if (approvedBuilds !== undefined) options.approvedBuilds = approvedBuilds
  const outcome = await manager.updateBundle(entry.name, entry.version, options)
  const result = changeResult(entry, outcome?.result)
  if (outcome?.from !== undefined) result.from = String(outcome.from)
  if (outcome?.to !== undefined) result.to = String(outcome.to)
  if (outcome?.restore !== undefined) result.restore = String(outcome.restore?.application ?? outcome.restore)
  return result
}

async function selectOne(manager, entry, enabled) {
  if (typeof manager.setBundleEnabled !== "function") {
    throw Object.assign(new Error("this composition cannot change a bundle selection"), { code: "selection-unavailable" })
  }
  const result = changeResult({ name: entry.name, spec: entry.name }, await manager.setBundleEnabled(entry.name, enabled))
  result.action = enabled ? "enable" : "disable"
  return result
}

/** Bundles a fresh install selects anyway; a capture never writes them. */
const CORE_BUNDLES = new Set([
  "@deepseek-ai/dsh-base",
  "@deepseek-ai/dsh-web-app",
  "@deepseek-ai/dsh-desktop-host",
])

function isPlainVersion(value) {
  return parseVersion(value) !== null
}

/** Build the pin for one name from this profile's dependency map. */
function localPin(entry, declared) {
  const pinned = { name: entry.name }
  if (typeof declared === "string" && declared !== "") {
    if (isPlainVersion(declared)) pinned.version = declared
    else pinned.spec = declared
  } else {
    if (entry.version !== undefined) pinned.version = entry.version
    if (entry.spec !== undefined) pinned.spec = entry.spec
  }
  return pinned
}

/**
 * Rewrite the manifest from this machine: every entry records whether its
 * bundle is selected now and the version or spec this profile actually
 * depends on, and selected bundles missing from the manifest are appended.
 * An installed or installation-provided switched-off entry stays in the file
 * with `enabled: false` so applying the manifest does not select it. A pin
 * whose package this profile no longer depends on is dropped when it is also
 * switched off, since applying it would install that package again. Local
 * `link:` dependencies stay only in the profile's package.json and are
 * omitted from the manifest.
 */
export function captureManifest({ manifest, dependencies = {}, bundles = [] }) {
  const selected = new Set(bundles)
  const seen = new Set()
  const plugins = []
  for (const entry of manifest.plugins) {
    seen.add(entry.name)
    const declared = dependencies[entry.name]
    const pinned = localPin(entry, declared)
    // A link: dependency is machine-local and stays only in package.json.
    if (isLocalLinkSpec(pinned.spec)) continue
    const enabled = selected.has(entry.name)
    // A pin for a package this profile no longer depends on and that is also
    // switched off would be reinstalled on the next apply. Drop that stale
    // pin instead; versionless bundles are provided by the installation and
    // stay as selection declarations.
    const installable = pinned.version !== undefined || pinned.spec !== undefined
    if (declared === undefined && !enabled && installable) continue
    plugins.push({ ...pinned, enabled })
  }
  const added = []
  for (const name of selected) {
    if (seen.has(name) || CORE_BUNDLES.has(name)) continue
    const entry = localPin({ name }, dependencies[name])
    if (isLocalLinkSpec(entry.spec)) continue
    entry.enabled = true
    added.push(entry)
  }
  added.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))
  return { version: 1, plugins: [...plugins, ...added] }
}

/**
 * Apply exactly the given entries: install missing packages, upgrade drifted
 * pins through the manager's update path (remove and reinstall with rollback),
 * then apply explicit bundle selection changes. A failure is reported per
 * entry and never stops the rest.
 */
export async function applyPlugins({ manager, missing = [], upgradable = [], enable = [], disable = [], approvedBuilds }) {
  const results = []
  for (const entry of missing) {
    try {
      results.push(await installOne(manager, entry, approvedBuilds))
    } catch (error) {
      results.push(failure(entry, error))
    }
  }
  for (const entry of upgradable) {
    try {
      results.push(await updateOne(manager, entry, approvedBuilds))
    } catch (error) {
      results.push(failure(entry, error))
    }
  }
  for (const entry of disable) {
    try {
      results.push(await selectOne(manager, entry, false))
    } catch (error) {
      results.push(failure(entry, error))
    }
  }
  for (const entry of enable) {
    try {
      results.push(await selectOne(manager, entry, true))
    } catch (error) {
      results.push(failure(entry, error))
    }
  }
  return results
}

/** Install exactly the missing entries, passing the user's build approval through. */
export function installMissing({ manager, missing, approvedBuilds }) {
  return applyPlugins({ manager, missing, approvedBuilds })
}
