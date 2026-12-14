/**
 * A dependency-free reference server for tests: it implements PROTOCOL.md v2
 * with in-memory storage, real hash checks, and the same refusal rules.
 */
import { createHash, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import { blobIdOf, canonicalTree, checkPath, PROTOCOL, revisionOf } from "../lib/protocol.js"

const EMPTY_TREE = { entries: [], tombstones: [] }
const EMPTY_REVISION = revisionOf(EMPTY_TREE)
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
const CODE_TTL_MS = 5 * 60 * 1000

function sha256(text) {
  return createHash("sha256").update(text).digest("hex")
}

function hexOf(blob) {
  const value = String(blob)
  return value.startsWith("sha256:") ? value.slice(7) : value
}

function randomToken() {
  return "sxs_" + randomBytes(18).toString("base64url")
}

function randomCode() {
  let code = ""
  for (let index = 0; index < 8; index += 1) {
    code += ALPHABET[randomBytes(1)[0] % ALPHABET.length]
  }
  return code.slice(0, 4) + "-" + code.slice(4)
}

async function readJson(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString("utf8")
  return text === "" ? {} : JSON.parse(text)
}

function send(response, status, body) {
  const text = body === undefined ? "" : JSON.stringify(body)
  response.writeHead(status, { "content-type": body === undefined ? "text/plain" : "application/json" })
  response.end(text)
}

export async function startMockServer(options = {}) {
  const adminToken = options.adminToken ?? "admin-test-token"
  const spaces = new Map()
  const blobs = new Map()
  const tokens = new Map()
  const codes = new Map()
  let devices = 0
  let failures = 0

  function newDevice(space, scopes) {
    devices += 1
    const deviceId = "dev_" + devices
    const token = randomToken()
    tokens.set(sha256(token), { space, scopes, deviceId })
    spaces.get(space).devices.set(deviceId, { scopes })
    return { deviceId, token }
  }

  function createSpace(space) {
    if (spaces.has(space)) return undefined
    spaces.set(space, { id: space, head: EMPTY_REVISION, trees: new Map([[EMPTY_REVISION, EMPTY_TREE]]), devices: new Map() })
    return spaces.get(space)
  }

  function treeAt(space, revision) {
    const state = spaces.get(space)
    if (state === undefined) return undefined
    const tree = state.trees.get(revision ?? state.head)
    if (tree === undefined) return undefined
    return { revision: revision ?? state.head, tree }
  }

  function authOf(request) {
    const header = request.headers.authorization ?? ""
    if (!header.startsWith("Bearer ")) return undefined
    const token = header.slice(7)
    if (token === adminToken) return { admin: true, scopes: ["admin", "read", "write"], space: null, deviceId: "admin" }
    return tokens.get(sha256(token))
  }

  function may(auth, scope, space) {
    if (auth === undefined) return false
    if (auth.admin) return true
    if (auth.space !== space) return false
    return auth.scopes.includes(scope)
  }

  const server = createServer(async (request, response) => {
    let url
    try {
      url = new URL(request.url, "http://localhost")
    } catch {
      return send(response, 400, { error: "bad url" })
    }
    const pathname = url.pathname
    const auth = authOf(request)

    try {
      if (request.method === "GET" && pathname === "/v2/whoami") {
        if (auth === undefined) return send(response, 401, { error: "unauthorized" })
        return send(response, 200, { protocol: PROTOCOL, space: auth.space, scopes: auth.scopes, device_id: auth.deviceId })
      }

      if (request.method === "POST" && pathname === "/v2/spaces") {
        if (auth === undefined || auth.admin !== true) return send(response, 403, { error: "admin token required" })
        const body = await readJson(request)
        if (typeof body.space !== "string" || body.space === "") return send(response, 400, { error: "space required" })
        const state = createSpace(body.space)
        if (state === undefined) return send(response, 409, { error: "space exists" })
        const device = newDevice(body.space, ["read", "write"])
        return send(response, 200, { protocol: PROTOCOL, space: body.space, token: device.token, device_id: device.deviceId, scopes: ["read", "write"] })
      }

      if (request.method === "GET" && pathname === "/v2/space") {
        const space = url.searchParams.get("space") ?? ""
        if (!may(auth, "read", space)) return send(response, auth === undefined ? 401 : 403, { error: "forbidden" })
        const found = treeAt(space, url.searchParams.get("revision") ?? undefined)
        if (found === undefined) return send(response, 404, { error: "no such space or revision" })
        return send(response, 200, { protocol: PROTOCOL, revision: found.revision, entries: found.tree.entries, tombstones: found.tree.tombstones })
      }

      if (request.method === "POST" && pathname === "/v2/commit") {
        const space = url.searchParams.get("space") ?? ""
        if (!may(auth, "write", space)) return send(response, auth === undefined ? 401 : 403, { error: "forbidden" })
        const state = spaces.get(space)
        if (state === undefined) return send(response, 404, { error: "no such space" })
        const body = await readJson(request)
        const entries = Array.isArray(body.entries) ? body.entries : []
        const tombstones = Array.isArray(body.tombstones) ? body.tombstones : []
        for (const entry of entries) {
          const problem = checkPath(entry.path)
          if (problem !== undefined) return send(response, 400, { error: problem })
          if (typeof entry.size !== "number" || entry.size < 0) return send(response, 400, { error: "bad size for " + entry.path })
        }
        for (const path of tombstones) {
          const problem = checkPath(path)
          if (problem !== undefined) return send(response, 400, { error: problem })
        }
        for (const [id, encoded] of Object.entries(body.blobs ?? {})) {
          const bytes = Buffer.from(String(encoded), "base64")
          if (blobIdOf(bytes) !== id) return send(response, 400, { error: "blob hash mismatch" })
          blobs.set(hexOf(id), bytes)
        }
        for (const entry of entries) {
          const bytes = blobs.get(hexOf(entry.blob))
          if (bytes === undefined) return send(response, 400, { error: "missing blob " + entry.blob })
          if (bytes.length !== entry.size) return send(response, 400, { error: "size mismatch for " + entry.path })
        }
        if (body.base !== state.head) {
          const head = state.trees.get(state.head)
          return send(response, 409, { protocol: PROTOCOL, revision: state.head, entries: head.entries, tombstones: head.tombstones })
        }
        const tree = { entries, tombstones }
        const revision = revisionOf(tree)
        if (state.trees.has(revision)) return send(response, 200, { protocol: PROTOCOL, revision })
        state.trees.set(revision, tree)
        state.head = revision
        return send(response, 200, { protocol: PROTOCOL, revision })
      }

      if (pathname.startsWith("/v2/blobs/")) {
        const id = hexOf(pathname.slice("/v2/blobs/".length))
        if (request.method === "GET") {
          const bytes = blobs.get(id)
          if (bytes === undefined) return send(response, 404, { error: "no such blob" })
          response.writeHead(200, { "content-type": "application/octet-stream" })
          return response.end(bytes)
        }
        if (request.method === "PUT") {
          const chunks = []
          for await (const chunk of request) chunks.push(chunk)
          const bytes = Buffer.concat(chunks)
          if (blobIdOf(bytes) !== "sha256:" + id) return send(response, 400, { error: "blob hash mismatch" })
          blobs.set(id, bytes)
          return send(response, 204)
        }
      }

      if (request.method === "POST" && pathname === "/v2/pairing-codes") {
        const space = url.searchParams.get("space") ?? ""
        if (!may(auth, "write", space)) return send(response, auth === undefined ? 401 : 403, { error: "forbidden" })
        if (spaces.get(space) === undefined) return send(response, 404, { error: "no such space" })
        const code = randomCode()
        const expiresAt = Date.now() + CODE_TTL_MS
        codes.set(sha256(code), { space, expiresAt, used: false })
        return send(response, 200, { protocol: PROTOCOL, code, expires_at: new Date(expiresAt).toISOString() })
      }

      if (request.method === "POST" && pathname === "/v2/pair") {
        const body = await readJson(request)
        const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : ""
        const record = codes.get(sha256(code))
        if (record === undefined || record.used || Date.now() > record.expiresAt) {
          failures += 1
          if (failures > 20) return send(response, 429, { error: "too many attempts" })
          return send(response, 410, { error: "invalid or expired code" })
        }
        record.used = true
        const device = newDevice(record.space, ["read", "write"])
        return send(response, 200, { protocol: PROTOCOL, space: record.space, token: device.token, device_id: device.deviceId, scopes: ["read", "write"] })
      }

      if (request.method === "DELETE" && pathname.startsWith("/v2/devices/")) {
        const deviceId = decodeURIComponent(pathname.slice("/v2/devices/".length))
        if (auth === undefined) return send(response, 401, { error: "unauthorized" })
        if (!auth.admin && auth.deviceId !== deviceId) return send(response, 403, { error: "forbidden" })
        const space = spaces.get(auth.space)
        if (space !== undefined) space.devices.delete(deviceId)
        for (const [hash, record] of tokens) if (record.deviceId === deviceId) tokens.delete(hash)
        return send(response, 204)
      }

      return send(response, 404, { error: "no such endpoint" })
    } catch (error) {
      return send(response, 500, { error: String(error && error.message ? error.message : error) })
    }
  })

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  const port = typeof address === "object" && address !== null ? address.port : 0

  return {
    url: "http://127.0.0.1:" + port,
    adminToken,
    /** Create a space and return the first device token, without going through HTTP. */
    seed(space) {
      createSpace(space)
      const device = newDevice(space, ["read", "write"])
      return device
    },
    /** Replace stored bytes so a client's hash check can be exercised. */
    corrupt(blob, bytes) {
      blobs.set(hexOf(blob), Buffer.from(bytes))
    },
    head(space) {
      return spaces.get(space)?.head
    },
    async close() {
      await new Promise((resolve) => server.close(resolve))
    },
    server,
  }
}
