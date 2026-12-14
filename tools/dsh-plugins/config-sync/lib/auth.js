/**
 * Where a sync token lives: the DSH credential record when a Host provides one,
 * and an owner-only file so the CLI works outside DSH. Never configuration.
 */
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { homedir } from "node:os"
import { SyncError, normalizeServerUrl } from "./protocol.js"

export function configSyncHome() {
  const override = process.env.CONFIG_SYNC_HOME
  return override !== undefined && override !== "" ? override : join(homedir(), ".config", "config-sync")
}

export function spaceKeyOf(space, baseUrl) {
  return space
}

/**
 * A credential-record id accepted by the credentials service: lowercase
 * letters, digits and hyphens only. The digest keeps spaces that slug to the
 * same text (for example `dsh/desktop` and `dsh-desktop`) distinct.
 */
export function credentialIdFor(space) {
  const slug = String(space)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
  const digest = createHash("sha256").update(String(space)).digest("hex").slice(0, 8)
  return (slug === "" ? "space" : slug) + "-" + digest
}

/** Owner-only JSON map of <space>@<server> to its grant. */
export function createFileStore(dir = configSyncHome()) {
  const file = join(dir, "credentials.json")

  async function readAll() {
    let text
    try {
      text = await readFile(file, "utf8")
    } catch (error) {
      if (error.code === "ENOENT") return {}
      throw error
    }
    try {
      return JSON.parse(text)
    } catch {
      throw new SyncError("credential-store-corrupt", "cannot parse " + file)
    }
  }

  async function writeAll(data) {
    await mkdir(dir, { recursive: true })
    await writeFile(file, JSON.stringify(data, null, 2) + String.fromCharCode(10), "utf8")
    await chmod(file, 0o600)
  }

  return {
    file,
    async get(key) {
      return (await readAll())[key]
    },
    async set(key, grant) {
      const all = await readAll()
      all[key] = grant
      await writeAll(all)
    },
    async remove(key) {
      const all = await readAll()
      if (!(key in all)) return false
      delete all[key]
      await writeAll(all)
      return true
    },
    async list() {
      const all = await readAll()
      return Object.entries(all).map(([key, value]) => ({ key, ...value }))
    },
  }
}

/**
 * Read the grant that belongs to this exact server address. A token issued by one
 * address is never sent to another: a mismatch is a hard refusal, not a fallback.
 */
export async function getGrant({ space, serverUrl, store, credentials, recordKey }) {
  const base = normalizeServerUrl(serverUrl)
  if (credentials !== undefined && recordKey !== undefined) {
    const record = await credentials.readRecord(recordKey)
    const payload = record === undefined ? undefined : record.payload
    if (payload !== undefined && typeof payload.token === "string" && payload.token !== "") {
      if (payload.serverUrl !== base.url) {
        throw new SyncError("binding", "the stored token belongs to " + String(payload.serverUrl) + ", not " + base.url)
      }
      return payload
    }
  }
  const stored = await store.get(spaceKeyOf(space))
  if (stored === undefined) return undefined
  if (stored.serverUrl !== base.url) {
    throw new SyncError("binding", "the stored token belongs to " + String(stored.serverUrl) + ", not " + base.url)
  }
  return stored
}

function grantOf(space, serverUrl, payload) {
  const base = normalizeServerUrl(serverUrl)
  return {
    space,
    serverUrl: base.url,
    token: payload.token,
    deviceId: payload.deviceId ?? payload.device_id ?? "",
    scopes: payload.scopes ?? ["read", "write"],
    grantedAt: payload.grantedAt ?? Date.now(),
  }
}

/** Commit one grant to both stores so the CLI and the Host see the same token. */
export async function saveGrant({ space, serverUrl, store, credentials, recordKey, payload, method }) {
  const grant = { ...grantOf(space, serverUrl, payload), method }
  await store.set(spaceKeyOf(grant.space), grant)
  if (credentials !== undefined && recordKey !== undefined) {
    await credentials.modifyRecord(recordKey, () => ({
      kind: "grant",
      payload: { serverUrl: grant.serverUrl, token: grant.token, deviceId: grant.deviceId, scopes: grant.scopes, space: grant.space },
    }))
  }
  return grant
}

export async function clearGrant({ space, serverUrl, store, credentials, recordKey }) {
  const base = normalizeServerUrl(serverUrl)
  await store.remove(spaceKeyOf(space))
  if (credentials !== undefined && recordKey !== undefined) {
    try {
      await credentials.deleteRecord(recordKey)
    } catch {
      /* an absent record is already the desired state */
    }
  }
}

/** The token a request uses, or the not-paired error that tells the user what to run. */
export async function requireGrant(options) {
  const grant = await getGrant(options)
  if (grant === undefined) {
    throw new SyncError(
      "not-paired",
      "this machine is not paired with " + normalizeServerUrl(options.serverUrl).url + " for " + options.space +
        "; run config-sync pair, or pair from Plugins",
    )
  }
  return grant
}
