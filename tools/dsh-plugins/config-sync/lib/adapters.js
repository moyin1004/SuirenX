/**
 * Per-application adapters: which files belong to a space, how to canonicalize
 * them, and which paths are secrets the tool must never read.
 */
import { execFileSync } from "node:child_process"
import { lstat, readFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { homedir } from "node:os"
import { SyncError, blobIdOf } from "./protocol.js"

const VAR_PREFIX = "$" + "{var:"

export const BUILTIN_ADAPTERS = {
  dsh: {
    id: "dsh",
    title: "DeepSeek Harness profile",
    root: "$" + "{profileDir}",
    // Settings: the loader patch layer and the machine-neutral plugin intent.
    include: ["cordis.patch.yml", "plugins.json"],
    // Install state, not settings: machine-specific link paths and resolved versions.
    passthrough: [
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      // Reserved for the separate, client-side-encrypted API-key bundle.
      ".config-sync/keys.json",
    ],
    exclude: ["node_modules/**", ".git/**", "*.bak-*", "**/*.bak-*"],
    secrets: [".credentials.yaml", ".env", "sessions/**", "storages/**", "cache/**", "attachments/**"],
    vars: [],
  },
  opencode: {
    id: "opencode",
    title: "opencode",
    root: "$" + "{home}/.config/opencode",
    include: ["opencode.json", "cli.json", "agents/**/*.md", "commands/**/*.md", "skills/**/*.md"],
    exclude: ["node_modules/**", "*.bak-*", "**/*.bak-*", ".git/**"],
    secrets: ["service.json", "auth.json", "**/auth.json"],
    vars: [],
  },
  obsidian: {
    id: "obsidian",
    title: "Obsidian vault",
    root: "$" + "{vault}",
    include: [
      ".obsidian/app.json",
      ".obsidian/appearance.json",
      ".obsidian/hotkeys.json",
      ".obsidian/community-plugins.json",
      ".obsidian/snippets/**",
      ".obsidian/plugins/*/data.json",
      ".obsidian/plugins/*/manifest.json",
      ".obsidian/plugins/*/styles.css",
    ],
    exclude: [".obsidian/workspace*.json", ".obsidian/plugins/*/main.js", ".trash/**"],
    secrets: [".obsidian/plugins/*/data.json"],
    vars: [],
  },
  iterm2: {
    id: "iterm2",
    title: "iTerm2 settings",
    root: "$" + "{home}",
    include: ["Library/Preferences/com.googlecode.iterm2.plist"],
    exclude: [],
    secrets: [],
    vars: [],
    format: "plist",
    platform: "darwin",
  },
}

export function adapterIds() {
  return Object.keys(BUILTIN_ADAPTERS)
}

/** Expand one adapter's root for this machine, refusing a missing required variable. */
export function resolveAdapter(id, context = {}) {
  const spec = BUILTIN_ADAPTERS[id]
  if (spec === undefined) {
    throw new SyncError("unknown-adapter", "unknown adapter " + id + "; known: " + adapterIds().join(", "))
  }
  if (spec.platform !== undefined && spec.platform !== process.platform) {
    throw new SyncError("unsupported-platform", "adapter " + id + " runs on " + spec.platform + ", not " + process.platform)
  }
  const home = context.home ?? homedir()
  const profile = context.profile ?? process.env.DSH_PROFILE ?? "desktop"
  const profileDir = context.profileDir ?? process.env.DSH_PROFILE_DIR ?? join(home, ".dsh", "profiles", profile)
  const vault = context.vault ?? ""
  const values = { home, profile, profileDir, vault }
  let root = spec.root
  for (const [name, value] of Object.entries(values)) {
    root = root.split("$" + "{" + name + "}").join(value)
  }
  if (root.includes("$" + "{")) {
    throw new SyncError("missing-adapter-variable", "adapter " + id + " needs a value for " + root)
  }
  if (root.startsWith("~/")) root = join(home, root.slice(2))
  if (context.root !== undefined && context.root !== "") root = context.root
  return { ...spec, root }
}

function hasWildcard(pattern) {
  return pattern.includes("*") || pattern.includes("?")
}

function matchSegment(pattern, segment) {
  if (pattern === "*") return true
  if (!hasWildcard(pattern)) return pattern === segment
  let pi = 0
  let si = 0
  let star = -1
  let mark = 0
  while (si < segment.length) {
    if (pi < pattern.length && (pattern[pi] === "?" || pattern[pi] === segment[si])) {
      pi += 1
      si += 1
    } else if (pi < pattern.length && pattern[pi] === "*") {
      star = pi
      pi += 1
      mark = si
    } else if (star >= 0) {
      pi = star + 1
      mark += 1
      si = mark
    } else {
      return false
    }
  }
  while (pi < pattern.length && pattern[pi] === "*") pi += 1
  return pi === pattern.length
}

function matchParts(patternParts, pathParts) {
  if (patternParts.length === 0) return pathParts.length === 0
  if (patternParts[0] === "**") {
    for (let index = 0; index <= pathParts.length; index += 1) {
      if (matchParts(patternParts.slice(1), pathParts.slice(index))) return true
    }
    return false
  }
  if (pathParts.length === 0) return false
  if (!matchSegment(patternParts[0], pathParts[0])) return false
  return matchParts(patternParts.slice(1), pathParts.slice(1))
}

/** POSIX glob matching: * inside a segment, ** across segments, ? one character. */
export function matchPath(pattern, path) {
  return matchParts(pattern.split("/"), path.split("/"))
}

function matchesAny(patterns, path) {
  for (const pattern of patterns ?? []) {
    if (matchPath(pattern, path)) return true
  }
  return false
}

export function isExcluded(adapter, path) {
  return matchesAny(adapter.exclude, path)
}

export function isSecret(adapter, path) {
  return matchesAny(adapter.secrets, path)
}

/** Paths the adapter leaves alone in both directions; an older server tree may still hold them. */
export function isPassthrough(adapter, path) {
  return matchesAny(adapter.passthrough, path)
}

function literalBase(pattern) {
  const parts = pattern.split("/")
  const literal = []
  for (const part of parts) {
    if (hasWildcard(part)) break
    literal.push(part)
  }
  if (literal.length === parts.length) literal.pop()
  return literal.join("/")
}

async function isFile(path) {
  try {
    const info = await lstat(path)
    return info.isFile()
  } catch {
    return false
  }
}

async function walk(root, absolute, depth, out) {
  if (depth > 8) return
  let entries
  try {
    entries = await readdir(absolute, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules") continue
    const child = join(absolute, entry.name)
    if (entry.isDirectory()) {
      await walk(root, child, depth + 1, out)
      continue
    }
    if (!entry.isFile()) continue
    out.push(child.slice(root.length + 1).split(String.fromCharCode(92)).join("/"))
  }
}

/** Every path this adapter manages on this machine, relative to its root. */
export async function listFiles(adapter) {
  const found = new Set()
  for (const pattern of adapter.include) {
    if (!hasWildcard(pattern)) {
      if (await isFile(join(adapter.root, pattern))) found.add(pattern)
      continue
    }
    const base = literalBase(pattern)
    const start = base === "" ? adapter.root : join(adapter.root, base)
    const walked = []
    await walk(adapter.root, start, 0, walked)
    for (const path of walked) found.add(path)
  }
  const files = []
  for (const path of found) {
    if (isExcluded(adapter, path)) continue
    if (isSecret(adapter, path)) continue
    files.push(path)
  }
  return files.sort()
}

function isText(buffer) {
  if (buffer.length > 512 * 1024) return false
  return !buffer.includes(0)
}

function substitute(buffer, names, direction) {
  if (!isText(buffer) || names.length === 0) return buffer
  let text = buffer.toString("utf8")
  for (const name of names) {
    const value = process.env[name]
    if (value === undefined || value.length < 4) continue
    const placeholder = VAR_PREFIX + name + "}"
    text = direction === "push" ? text.split(value).join(placeholder) : text.split(placeholder).join(value)
  }
  return Buffer.from(text, "utf8")
}

function plistToXml(path) {
  try {
    return execFileSync("plutil", ["-convert", "xml1", "-o", "-", path], { maxBuffer: 16 * 1024 * 1024 })
  } catch (error) {
    throw new SyncError("plist-failed", "plutil could not read " + path + ": " + String(error.message))
  }
}

/** Read one managed file in the form the server stores: canonical, placeholders applied. */
export async function readRemoteForm(adapter, path) {
  const absolute = join(adapter.root, path)
  let bytes = await readFile(absolute)
  if (adapter.format === "plist") bytes = plistToXml(absolute)
  return substitute(bytes, adapter.vars, "push")
}

/** Turn server bytes back into what this machine writes. */
export function toLocalForm(adapter, bytes) {
  return substitute(bytes, adapter.vars, "pull")
}

export function entryOf(path, bytes) {
  return { path, blob: blobIdOf(bytes), size: bytes.length, mode: "100644" }
}
