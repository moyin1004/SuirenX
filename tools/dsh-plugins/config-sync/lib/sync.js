/**
 * The sync engine: scan an adapter, three-way merge against the server, and
 * apply the result through backups and atomic writes.
 */
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { SyncError, blobIdOf } from "./protocol.js"
import { mergeTrees, toMap } from "./merge.js"
import { entryOf, isPassthrough, listFiles, readRemoteForm, toLocalForm } from "./adapters.js"
import { MANIFEST_FILE, localLinkEntries, parseManifest } from "./plugins.js"

const NEWLINE = String.fromCharCode(10)
const QUOTE_DOUBLE = String.fromCharCode(34)
const QUOTE_SINGLE = String.fromCharCode(39)
const INLINE_LIMIT = 512 * 1024
const PLACEHOLDERS = ["$" + "{var:", "$" + "{credential:"]
const CONFLICT_OPTIONS = ["keep-both", "prefer-local", "prefer-remote"]

export function stateSlug(space) {
  return space.split("/").join("__")
}

function isLetter(ch) {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")
}

function isTokenChar(ch) {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    (ch >= "0" && ch <= "9") ||
    ch === "-" || ch === "_" || ch === "." || ch === "+" || ch === "/" || ch === "="
  )
}

function hasWord(text, word) {
  let index = text.indexOf(word)
  while (index !== -1) {
    const before = index === 0 ? " " : text[index - 1]
    const after = index + word.length >= text.length ? " " : text[index + word.length]
    if (!isLetter(before) && !isLetter(after)) return true
    index = text.indexOf(word, index + 1)
  }
  return false
}

function hasLongRun(line, marker, minimum) {
  let index = line.indexOf(marker)
  while (index !== -1) {
    let end = index + marker.length
    while (end < line.length && isTokenChar(line[end])) end += 1
    if (end - index - marker.length >= minimum) return true
    index = line.indexOf(marker, index + 1)
  }
  return false
}

function quotedLiteral(line) {
  for (const quote of [QUOTE_DOUBLE, QUOTE_SINGLE]) {
    let index = line.indexOf(quote)
    while (index !== -1) {
      const end = line.indexOf(quote, index + 1)
      if (end === -1) break
      if (end - index - 1 >= 12) return true
      index = line.indexOf(quote, end + 1)
    }
  }
  return false
}

/** A line that looks like it carries a secret written out, not a reference. */
export function secretKind(line) {
  for (const marker of PLACEHOLDERS) if (line.includes(marker)) return undefined
  if (hasLongRun(line, "sk-", 16)) return "openai-style key"
  if (hasLongRun(line, "Bearer ", 20)) return "bearer token"
  const lower = line.toLowerCase()
  for (const word of ["token", "secret", "password", "passwd", "api_key", "apikey"]) {
    if (!hasWord(lower, word)) continue
    if ((line.includes(":") || line.includes("=")) && quotedLiteral(line)) return word
  }
  return undefined
}

/** Every literal secret in the scanned set, so push can refuse before uploading. */
export function findSecrets(files) {
  const findings = []
  for (const [path, value] of files) {
    const bytes = value.bytes
    if (bytes.length > 512 * 1024 || bytes.includes(0)) continue
    const lines = bytes.toString("utf8").split(NEWLINE)
    for (let index = 0; index < lines.length; index += 1) {
      const kind = secretKind(lines[index])
      if (kind !== undefined) findings.push({ path, line: index + 1, kind })
    }
  }
  return findings
}

function sortEntries(entries) {
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return entries
}

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

export function createSync({
  client,
  adapter,
  space,
  device = "device",
  policy = "abort",
  allowSecrets = false,
  dir,
  message = "",
  now = () => Date.now(),
}) {
  const stateFile = join(dir, "state", stateSlug(space) + ".json")
  const backupRoot = join(dir, "backups", stateSlug(space))

  async function scanLocal() {
    const paths = await listFiles(adapter)
    const map = new Map()
    for (const path of paths) {
      if (isPassthrough(adapter, path)) continue
      const bytes = await readRemoteForm(adapter, path)
      map.set(path, { entry: entryOf(path, bytes), bytes })
    }
    return map
  }

  function linksInManifestBytes(bytes) {
    try {
      return localLinkEntries(parseManifest(JSON.parse(bytes.toString("utf8"))))
    } catch {
      return []
    }
  }

  function linkError(links, source) {
    return new SyncError(
      "local-link",
      "plugins.json contains local link specs that cannot be synced (" + source + "): "
        + links.map(entry => entry.name).join(", ") + "; keep link dependencies in this profile's package.json only",
      { source, entries: links.map(entry => ({ name: entry.name, spec: entry.spec })) },
    )
  }

  /** Machine-local link specs must not enter the shared manifest in either direction. */
  function assertLocalManifestPortable(local) {
    if (adapter.id !== "dsh") return
    const value = local.get(MANIFEST_FILE)
    if (value === undefined) return
    const links = linksInManifestBytes(value.bytes)
    if (links.length > 0) throw linkError(links, "local")
  }

  async function assertMergedManifestPortable(tree, local) {
    if (adapter.id !== "dsh") return
    const entry = tree.entries.find(item => item.path === MANIFEST_FILE)
    if (entry === undefined) return
    const current = local.get(MANIFEST_FILE)
    const bytes = current !== undefined && current.entry.blob === entry.blob
      ? current.bytes
      : await client.getBlob(entry.blob)
    const links = linksInManifestBytes(bytes)
    if (links.length > 0) throw linkError(links, "merged")
  }

  function managedTree(tree) {
    const entries = tree.entries.filter((entry) => !isPassthrough(adapter, entry.path))
    const tombstones = tree.tombstones.filter((path) => !isPassthrough(adapter, path))
    return { entries, tombstones }
  }

  function passthroughTree(tree) {
    const entries = tree.entries.filter((entry) => isPassthrough(adapter, entry.path))
    const tombstones = tree.tombstones.filter((path) => isPassthrough(adapter, path))
    return { entries, tombstones }
  }

  function treeOf(map) {
    const entries = []
    for (const value of map.values()) entries.push(value.entry)
    return { entries: sortEntries(entries), tombstones: [] }
  }

  async function loadState() {
    let text
    try {
      text = await readFile(stateFile, "utf8")
    } catch (error) {
      if (error.code !== "ENOENT") throw error
      return { revision: null, tree: { entries: [], tombstones: [] }, syncedAt: null }
    }
    const parsed = JSON.parse(text)
    return { revision: parsed.revision ?? null, tree: parsed.tree ?? { entries: [], tombstones: [] }, syncedAt: parsed.syncedAt ?? null }
  }

  async function saveState(revision, tree) {
    await mkdir(dirname(stateFile), { recursive: true })
    const body = { space, revision, tree, syncedAt: new Date(now()).toISOString(), device }
    await writeFile(stateFile, JSON.stringify(body, null, 2) + NEWLINE, "utf8")
  }

  async function remoteTree() {
    try {
      return await client.getSpace(space)
    } catch (error) {
      if (error instanceof SyncError && error.code === "not-found") {
        throw new SyncError("no-space", "the server has no space " + space + "; create it with config-sync init")
      }
      throw error
    }
  }

  async function backup(paths) {
    const stamp = new Date(now()).toISOString().split(":").join("-").split(".").join("-")
    const target = join(backupRoot, stamp)
    const saved = []
    for (const path of paths) {
      const absolute = join(adapter.root, path)
      if (!(await exists(absolute))) continue
      const destination = join(target, path)
      await mkdir(dirname(destination), { recursive: true })
      await copyFile(absolute, destination)
      saved.push(path)
    }
    return saved.length === 0 ? undefined : target
  }

  async function atomicWrite(absolute, bytes) {
    await mkdir(dirname(absolute), { recursive: true })
    const temporary = absolute + ".config-sync.tmp"
    await writeFile(temporary, bytes)
    await rename(temporary, absolute)
  }

  async function apply(plan) {
    const touched = plan.writes.map((write) => write.path)
    for (const path of plan.deletes) touched.push(path)
    const backupDir = await backup(touched)
    for (const path of plan.deletes) await rm(join(adapter.root, path), { force: true })
    for (const write of plan.writes) await atomicWrite(join(adapter.root, write.path), write.bytes)
    return backupDir
  }

  async function planApply(tree, local, overrides, options = {}) {
    const writes = []
    const deletes = []
    for (const entry of tree.entries) {
      const current = local.get(entry.path)
      let bytes
      if (current !== undefined && current.entry.blob === entry.blob) bytes = current.bytes
      if (bytes === undefined) bytes = overrides.get(entry.path)
      if (bytes === undefined) {
        bytes = await client.getBlob(entry.blob)
        if (blobIdOf(bytes) !== entry.blob) {
          throw new SyncError("hash-mismatch", "the server sent bytes that do not match " + entry.path)
        }
      }
      const desired = toLocalForm(adapter, bytes)
      let existing
      try {
        existing = await readFile(join(adapter.root, entry.path))
      } catch {
        existing = undefined
      }
      if (existing !== undefined && existing.equals(desired)) continue
      writes.push({ path: entry.path, bytes: desired })
    }
    const deleting = new Set()
    for (const path of tree.tombstones) {
      if (!local.has(path)) continue
      deletes.push(path)
      deleting.add(path)
    }
    if (options.replaceLocal === true) {
      const wanted = new Set(tree.entries.map((entry) => entry.path))
      for (const path of local.keys()) {
        if (wanted.has(path) || deleting.has(path)) continue
        deletes.push(path)
      }
    }
    return { writes, deletes }
  }

  function copyOverrides(copies, local) {
    const overrides = new Map()
    for (const copy of copies) {
      const source = local.get(copy.from)
      if (source !== undefined) overrides.set(copy.path, source.bytes)
    }
    return overrides
  }

  async function status() {
    const local = await scanLocal()
    const rawRemote = await remoteTree()
    const remote = managedTree(rawRemote)
    const state = await loadState()
    const baseMap = toMap(managedTree(state.tree))
    const remoteMap = toMap(remote)
    const changed = []
    const onlyLocal = []
    const deletedRemote = []
    for (const [path, value] of local) {
      const remoteEntry = remoteMap.get(path)
      if (remoteEntry === undefined) onlyLocal.push(path)
      else if (remoteEntry === null) deletedRemote.push(path)
      else if (remoteEntry.blob !== value.entry.blob) changed.push(path)
    }
    const onlyRemote = []
    const deletedLocal = []
    for (const [path, remoteEntry] of remoteMap) {
      if (remoteEntry === null || local.has(path)) continue
      if (baseMap.get(path)) deletedLocal.push(path)
      else onlyRemote.push(path)
    }
    const upToDate =
      changed.length === 0 &&
      onlyLocal.length === 0 &&
      onlyRemote.length === 0 &&
      deletedRemote.length === 0 &&
      deletedLocal.length === 0
    return {
      ok: true,
      space,
      serverUrl: client.base.url,
      revision: rawRemote.revision,
      baseRevision: state.revision,
      remoteMoved: state.revision !== null && state.revision !== rawRemote.revision,
      upToDate,
      changed,
      onlyLocal,
      onlyRemote,
      deletedRemote,
      deletedLocal,
    }
  }

  async function pull() {
    const local = await scanLocal()
    assertLocalManifestPortable(local)
    const rawRemote = await remoteTree()
    const remote = managedTree(rawRemote)
    const state = await loadState()
    const merged = mergeTrees({ base: managedTree(state.tree), local: treeOf(local), remote, policy, device })
    if (merged.conflicts.length > 0 && policy === "abort") {
      throw new SyncError("conflict", "both sides changed " + merged.conflicts.length + " path(s); nothing was written", {
        paths: merged.conflicts,
        policy,
        options: CONFLICT_OPTIONS,
      })
    }
    const tree = { entries: sortEntries([...merged.tree.entries]), tombstones: merged.tree.tombstones }
    const overrides = copyOverrides(merged.copies, local)
    for (const copy of merged.copies) {
      tree.entries.push(copy.entry)
      tree.entries = sortEntries(tree.entries)
    }
    await assertMergedManifestPortable(tree, local)
    const plan = await planApply(tree, local, overrides)
    const backupDir = await apply(plan)
    await saveState(rawRemote.revision, remote)
    return {
      ok: true,
      space,
      revision: rawRemote.revision,
      wrote: plan.writes.map((write) => write.path),
      deleted: plan.deletes,
      conflicts: merged.conflicts.length === 0 ? [] : merged.conflicts,
      copies: merged.copies.map((copy) => copy.path),
      tombstones: tree.tombstones,
      backupDir: backupDir ?? null,
    }
  }

  async function push() {
    const local = await scanLocal()
    assertLocalManifestPortable(local)
    const findings = findSecrets(local)
    if (findings.length > 0 && !allowSecrets) {
      throw new SyncError(
        "secrets",
        "refusing to upload " + findings.length + " line(s) that look like literal secrets; use a placeholder or set allowSecrets",
        { findings },
      )
    }
    const rawRemote = await remoteTree()
    const remote = managedTree(rawRemote)
    const state = await loadState()
    const merged = mergeTrees({ base: managedTree(state.tree), local: treeOf(local), remote, policy, device })
    if (merged.conflicts.length > 0 && policy === "abort") {
      throw new SyncError("conflict", "both sides changed " + merged.conflicts.length + " path(s); pull or pick a conflict policy", {
        paths: merged.conflicts,
        policy,
        options: CONFLICT_OPTIONS,
      })
    }
    const kept = passthroughTree(rawRemote)
    const tree = {
      entries: sortEntries([...merged.tree.entries, ...merged.copies.map((copy) => copy.entry), ...kept.entries]),
      tombstones: Array.from(new Set([...merged.tree.tombstones, ...kept.tombstones])).sort(),
    }
    await assertMergedManifestPortable(tree, local)
    // Only content the server does not already hold is uploaded, so the count
    // reports real uploads instead of every file the tree repeats.
    const remoteBlobs = new Set(rawRemote.entries.map((entry) => entry.blob))
    const blobs = {}
    let uploaded = 0
    for (const entry of tree.entries) {
      if (remoteBlobs.has(entry.blob)) continue
      const value = local.get(entry.path)
      if (value === undefined || value.entry.blob !== entry.blob) continue
      if (entry.size <= INLINE_LIMIT) {
        blobs[entry.blob] = value.bytes
        uploaded += 1
      } else {
        await client.uploadBlob(value.bytes)
        uploaded += 1
      }
    }
    const committed = await client.commit(space, { base: rawRemote.revision, tree, blobs, message, device })
    const managed = managedTree(tree)
    const plan = await planApply(managed, local, copyOverrides(merged.copies, local))
    const backupDir = await apply(plan)
    await saveState(committed.revision, managed)
    return {
      ok: true,
      space,
      revision: committed.revision,
      wrote: plan.writes.map((write) => write.path),
      deleted: plan.deletes,
      uploaded,
      conflicts: merged.conflicts,
      tombstones: managed.tombstones,
      backupDir: backupDir ?? null,
    }
  }

  /**
   * Make the server match this machine: upload the managed local files as the
   * new server tree, keep server-only passthrough files, and remove managed
   * files that only the server still has. Local files are never written.
   */
  async function pushReplace() {
    const local = await scanLocal()
    assertLocalManifestPortable(local)
    const findings = findSecrets(local)
    if (findings.length > 0 && !allowSecrets) {
      throw new SyncError(
        "secrets",
        "refusing to upload " + findings.length + " line(s) that look like literal secrets; use a placeholder or set allowSecrets",
        { findings },
      )
    }
    const localTree = treeOf(local)
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const rawRemote = await remoteTree()
      const kept = passthroughTree(rawRemote)
      const managedPaths = new Set(localTree.entries.map((entry) => entry.path))
      const tree = {
        entries: sortEntries([
          ...localTree.entries,
          ...kept.entries.filter((entry) => !managedPaths.has(entry.path)),
        ]),
        tombstones: kept.tombstones.filter((path) => !managedPaths.has(path)).sort(),
      }
      await assertMergedManifestPortable(tree, local)
      const remoteBlobs = new Set(rawRemote.entries.map((entry) => entry.blob))
      const blobs = {}
      let uploaded = 0
      for (const entry of tree.entries) {
        if (remoteBlobs.has(entry.blob)) continue
        const value = local.get(entry.path)
        if (value === undefined || value.entry.blob !== entry.blob) continue
        if (entry.size <= INLINE_LIMIT) {
          blobs[entry.blob] = value.bytes
          uploaded += 1
        } else {
          await client.uploadBlob(value.bytes)
          uploaded += 1
        }
      }
      let committed
      try {
        committed = await client.commit(space, {
          base: rawRemote.revision,
          tree,
          blobs,
          message,
          device,
        })
      } catch (error) {
        if (error instanceof SyncError && error.code === "conflict" && attempt < 2) continue
        throw error
      }
      const managed = managedTree(tree)
      const plan = await planApply(managed, local, new Map())
      const backupDir = await apply(plan)
      await saveState(committed.revision, managed)
      return {
        ok: true,
        space,
        revision: committed.revision,
        wrote: plan.writes.map((write) => write.path),
        deleted: plan.deletes,
        uploaded,
        conflicts: [],
        tombstones: managed.tombstones,
        backupDir: backupDir ?? null,
      }
    }
    throw new SyncError("conflict", "the server kept moving while this machine was uploading; try again")
  }

  /**
   * Make this machine match the server: write the server's managed files,
   * replace local-only managed files with nothing, and leave pass-through
   * server files alone. Every touched file is backed up first.
   */
  async function pullReplace() {
    const local = await scanLocal()
    const rawRemote = await remoteTree()
    const remote = managedTree(rawRemote)
    await assertMergedManifestPortable(remote, local)
    const plan = await planApply(remote, local, new Map(), { replaceLocal: true })
    const backupDir = await apply(plan)
    await saveState(rawRemote.revision, remote)
    return {
      ok: true,
      space,
      revision: rawRemote.revision,
      wrote: plan.writes.map((write) => write.path),
      deleted: plan.deletes,
      conflicts: [],
      tombstones: remote.tombstones,
      backupDir: backupDir ?? null,
    }
  }

  async function overwrite(direction) {
    if (direction === "pull") return await pullReplace()
    if (direction === "push") return await pushReplace()
    throw new SyncError("bad-direction", "direction must be push or pull")
  }

  return { scanLocal, status, pull, push, pullReplace, pushReplace, overwrite, loadState, stateFile, backupRoot }
}
