/**
 * Three-way tree merge. The server never merges; it only refuses a stale base.
 */
import { FILE_MODE } from "./protocol.js"

/** One path map: an entry for a file, null for a tombstone. */
export function toMap(tree) {
  const map = new Map()
  for (const entry of tree.entries ?? []) map.set(entry.path, entry)
  for (const path of tree.tombstones ?? []) if (!map.has(path)) map.set(path, null)
  return map
}

export function fromMap(map) {
  const entries = []
  const tombstones = []
  for (const [path, entry] of map) {
    if (entry === null || entry === undefined) tombstones.push(path)
    else entries.push(entry)
  }
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  tombstones.sort()
  return { entries, tombstones }
}

function sameEntry(left, right) {
  const a = left ?? null
  const b = right ?? null
  if (a === null && b === null) return true
  if (a === null || b === null) return false
  return a.blob === b.blob && (a.mode ?? FILE_MODE) === (b.mode ?? FILE_MODE)
}

function conflictCopyPath(path, device, taken) {
  const suffix = ".conflict-" + device
  let candidate = path + suffix
  let counter = 2
  while (taken.has(candidate)) {
    candidate = path + suffix + "-" + counter
    counter += 1
  }
  return candidate
}

/**
 * Merge base, local and remote per path.
 * Returns the merged tree, the paths that conflicted, and the local copies a
 * keep-both policy must write beside them.
 */
export function mergeTrees({ base, local, remote, policy = "abort", device = "device" }) {
  const baseMap = toMap(base)
  const localMap = toMap(local)
  const remoteMap = toMap(remote)
  const paths = new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()])
  const result = new Map()
  const conflicts = []
  const copies = []
  const taken = new Set(paths)

  for (const path of Array.from(paths).sort()) {
    const b = baseMap.get(path)
    const l = localMap.get(path)
    const r = remoteMap.get(path)
    let chosen
    if (sameEntry(l, r)) chosen = r
    else if (sameEntry(l, b)) chosen = r
    else if (sameEntry(r, b)) chosen = l
    else {
      conflicts.push(path)
      if (policy === "abort") continue
      if (policy === "prefer-local") chosen = l
      else if (policy === "prefer-remote") chosen = r
      else if (policy === "keep-both") {
        chosen = r
        if (l !== undefined && l !== null) {
          const copyPath = conflictCopyPath(path, device, taken)
          taken.add(copyPath)
          copies.push({ from: path, path: copyPath, entry: { ...l, path: copyPath } })
        }
      } else {
        continue
      }
    }
    result.set(path, chosen === undefined ? null : chosen)
  }

  return { ok: conflicts.length === 0, tree: fromMap(result), conflicts, copies }
}
