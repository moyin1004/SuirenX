/**
 * config-sync wire protocol v2: canonical trees, content-addressed blobs, and the
 * HTTP client every surface shares. No Cordis or DSH imports, so the CLI and the
 * tests run it under plain Node.
 */
import { createHash } from "node:crypto"

export const PROTOCOL = 2
export const FILE_MODE = "100644"
export const EXEC_MODE = "100755"

export class SyncError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = "SyncError"
    this.code = code
    this.details = details
  }
}

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex")
}

export function blobIdOf(bytes) {
  return "sha256:" + sha256Hex(bytes)
}

function sortByPath(a, b) {
  if (a.path < b.path) return -1
  if (a.path > b.path) return 1
  return 0
}

export function canonicalEntry(entry) {
  return {
    path: entry.path,
    blob: entry.blob,
    size: entry.size,
    mode: entry.mode ?? FILE_MODE,
  }
}

/** The one serialization both sides hash, so equal trees always name one revision. */
export function canonicalTree(tree) {
  const entries = (tree.entries ?? []).map(canonicalEntry).sort(sortByPath)
  const tombstones = Array.from(new Set(tree.tombstones ?? [])).sort()
  return JSON.stringify({ entries, tombstones })
}

export function revisionOf(tree) {
  return "sha256:" + sha256Hex(Buffer.from(canonicalTree(tree), "utf8"))
}

/** Why a path cannot be stored, or undefined when it can. Paths are relative and POSIX. */
export function checkPath(path) {
  if (typeof path !== "string" || path === "") return "a path must be a non-empty string"
  if (path.startsWith("/")) return "a path must be relative: " + path
  if (path.includes(String.fromCharCode(92))) return "a path must use forward slashes: " + path
  for (const part of path.split("/")) {
    if (part === "" || part === "." || part === "..") return "a path has an empty, . or .. segment: " + path
  }
  return undefined
}

/** Canonical base URL plus the origin a stored token is bound to. */
export function normalizeServerUrl(raw) {
  let url
  try {
    url = new URL(String(raw))
  } catch {
    throw new SyncError("bad-server-url", "not an absolute http(s) URL: " + String(raw))
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SyncError("bad-server-url", "the sync server must be http(s): " + String(raw))
  }
  if (url.username !== "" || url.password !== "") {
    throw new SyncError("bad-server-url", "a sync server URL must not carry credentials")
  }
  url.search = ""
  url.hash = ""
  let pathname = url.pathname
  while (pathname.endsWith("/")) pathname = pathname.slice(0, -1)
  return {
    url: url.origin + pathname,
    origin: url.origin,
    secure: url.protocol === "https:",
  }
}

function blobHex(id) {
  const value = String(id)
  const hex = value.startsWith("sha256:") ? value.slice(7) : value
  if (!/^[0-9a-f]{64}$/.test(hex)) {
    throw new SyncError("bad-blob", "not a sha256 blob id: " + value)
  }
  return hex
}

function statusError(status, body) {
  if (status === 401) return new SyncError("unauthorized", "the sync server rejected the token", { status })
  if (status === 403) return new SyncError("forbidden", "the token may not perform this operation", { status })
  if (status === 404) return new SyncError("not-found", "the sync server has no such space or resource", { status })
  if (status === 410) return new SyncError("expired", "the pairing code expired or was already used", { status })
  if (status === 429) return new SyncError("rate-limited", "too many attempts; wait before retrying", { status })
  if (status === 409) return new SyncError("conflict", "the server moved past the base revision", { status, remote: body })
  if (status === 400) return new SyncError("bad-request", (body && body.error) || "the server refused the request", { status })
  return new SyncError("server-error", "the sync server answered " + status, { status, body })
}

/** One HTTP client over the v2 endpoints; every surface uses this instead of its own fetch. */
export function createClient({ serverUrl, token, timeoutMs = 15000, fetchImpl = globalThis.fetch }) {
  const base = normalizeServerUrl(serverUrl)

  async function request(pathname, options = {}) {
    const { method = "GET", body, headers = {}, binary = false } = options
    const requestHeaders = { accept: binary ? "application/octet-stream" : "application/json" }
    if (token) requestHeaders.authorization = "Bearer " + token
    if (body !== undefined) requestHeaders["content-type"] = "application/json"
    Object.assign(requestHeaders, headers)
    let response
    try {
      response = await fetchImpl(base.url + pathname, {
        method,
        headers: requestHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      if (error && error.name === "TimeoutError") {
        throw new SyncError("timeout", "the sync server did not answer in " + timeoutMs + "ms")
      }
      throw new SyncError("network", "cannot reach the sync server: " + String(error && error.message ? error.message : error))
    }
    if (response.status >= 300 && response.status < 400) {
      throw new SyncError("redirect", "the sync server redirected; use its final address")
    }
    if (binary && response.status === 200) {
      return Buffer.from(await response.arrayBuffer())
    }
    const text = await response.text()
    let parsed
    if (text !== "") {
      try {
        parsed = JSON.parse(text)
      } catch {
        if (response.ok) throw new SyncError("protocol-mismatch", "the server answered non-JSON content")
      }
    }
    if (!response.ok) throw statusError(response.status, parsed)
    if (parsed && parsed.protocol !== undefined && parsed.protocol !== PROTOCOL) {
      throw new SyncError("protocol-mismatch", "server speaks protocol " + String(parsed.protocol) + ", expected " + PROTOCOL)
    }
    return parsed
  }

  function spaceQuery(space, extra = {}) {
    const query = new URLSearchParams({ space })
    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined) query.set(key, String(value))
    }
    return "?" + query.toString()
  }

  return {
    base,
    token,

    async whoami() {
      return request("/v2/whoami")
    },

    async createSpace(space) {
      return request("/v2/spaces", { method: "POST", body: { space } })
    },

    async getSpace(space, revision) {
      return request("/v2/space" + spaceQuery(space, { revision }))
    },

    async issuePairingCode(space, ttlSeconds) {
      return request("/v2/pairing-codes" + spaceQuery(space), {
        method: "POST",
        body: ttlSeconds === undefined ? {} : { ttl_seconds: ttlSeconds },
      })
    },

    async pair(code, device) {
      return request("/v2/pair", { method: "POST", body: { code, device } })
    },

    async getBlob(id) {
      return request("/v2/blobs/" + blobHex(id), { binary: true })
    },

    /** Upload one blob body without decoding it as JSON. */
    async uploadBlob(bytes) {
      const id = blobIdOf(bytes)
      const response = await fetchImpl(base.url + "/v2/blobs/" + blobHex(id), {
        method: "PUT",
        headers: {
          "content-type": "application/octet-stream",
          ...(token ? { authorization: "Bearer " + token } : {}),
        },
        body: bytes,
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) throw statusError(response.status, undefined)
      return id
    },

    async commit(space, options) {
      const { base: baseRevision, tree, blobs, message, device } = options
      const inline = {}
      for (const [id, bytes] of Object.entries(blobs ?? {})) inline[id] = Buffer.from(bytes).toString("base64")
      return request("/v2/commit?space=" + encodeURIComponent(space), {
        method: "POST",
        body: {
          protocol: PROTOCOL,
          base: baseRevision,
          entries: tree.entries,
          tombstones: tree.tombstones,
          blobs: inline,
          message: message ?? "",
          device: device ?? "",
        },
      })
    },

    async deleteDevice(deviceId) {
      return request("/v2/devices/" + encodeURIComponent(deviceId), { method: "DELETE" })
    },
  }
}
