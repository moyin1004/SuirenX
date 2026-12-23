/**
 * Opt-in API-key sync for the DSH credential store.
 *
 * Only credential refs and `api-key` records are included; OAuth grants and
 * device sessions never leave the machine. The bundle is encrypted on this
 * machine with a passphrase-derived key before the config-sync server sees it.
 * The same space keeps the ciphertext at a reserved path that normal config
 * sync treats as passthrough.
 */
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { homedir } from "node:os"
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto"
import { promisify } from "node:util"
import { Document, isMap, isScalar, parse, parseDocument } from "yaml"
import { blobIdOf, normalizeServerUrl, sha256Hex, SyncError } from "./protocol.js"
import { entryOf } from "./adapters.js"

const scrypt = promisify(scryptCallback)

export const KEY_SYNC_FILE = ".config-sync/keys.json"
export const KEY_SYNC_VERSION = 1
export const KEY_MIN_PASSPHRASE = 12
export const KEY_KDF_DEFAULTS = Object.freeze({ name: "scrypt", N: 32768, r: 8, p: 1 })
const KEY_LENGTH = 32
const SALT_LENGTH = 16
const IV_LENGTH = 12
const TAG_LENGTH = 16
const INLINE_LIMIT = 512 * 1024
const AAD = Buffer.from("config-sync-keys:v1", "utf8")

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function credentialError(error) {
  const at = error?.linePos?.[0]
  const where = at === undefined ? "" : " at line " + String(at.line) + ", column " + String(at.col)
  return new SyncError("credentials-invalid", "cannot parse the DSH credentials file" + where)
}

export function defaultCredentialsPath({ env = process.env, home = homedir() } = {}) {
  const dshHome = env.DSH_HOME !== undefined && env.DSH_HOME !== "" ? env.DSH_HOME : join(home, ".dsh")
  return join(dshHome, ".credentials.yaml")
}

function canonicalRecord(record) {
  if (!isPlainObject(record) || record.kind !== "api-key") {
    throw new SyncError("credentials-invalid", "only DSH api-key credential records can be synced")
  }
  const out = { kind: "api-key" }
  if (record.key !== undefined) {
    if (typeof record.key !== "string" || record.key.length === 0) {
      throw new SyncError("credentials-invalid", "an api-key record key must be a non-empty string")
    }
    out.key = record.key
  }
  if (record.env !== undefined) {
    if (!isPlainObject(record.env)) {
      throw new SyncError("credentials-invalid", "an api-key record env must be a mapping")
    }
    const env = {}
    for (const name of Object.keys(record.env).sort()) {
      const value = record.env[name]
      if (typeof value !== "string" || value.length === 0) {
        throw new SyncError("credentials-invalid", "an api-key record env value must be a non-empty string")
      }
      env[name] = value
    }
    out.env = env
  }
  return out
}

/** The machine-neutral key set, with deterministic key order for hashing and dedupe. */
export function canonicalKeyBundle(bundle = {}) {
  const refs = {}
  const sourceRefs = bundle?.refs ?? {}
  if (!isPlainObject(sourceRefs)) throw new SyncError("credentials-invalid", "credential refs must be a mapping")
  for (const name of Object.keys(sourceRefs).sort()) {
    const value = sourceRefs[name]
    if (typeof value !== "string" || value.length === 0) {
      throw new SyncError("credentials-invalid", "credential ref " + JSON.stringify(name) + " must be a non-empty string")
    }
    refs[name] = value
  }
  const records = {}
  const sourceRecords = bundle?.records ?? {}
  if (!isPlainObject(sourceRecords)) throw new SyncError("credentials-invalid", "credential records must be a mapping")
  for (const name of Object.keys(sourceRecords).sort()) {
    records[name] = canonicalRecord(sourceRecords[name])
  }
  return { version: KEY_SYNC_VERSION, refs, records }
}

export function emptyKeyBundle() {
  return canonicalKeyBundle({})
}

export function entryCounts(bundle) {
  const value = canonicalKeyBundle(bundle)
  return { refs: Object.keys(value.refs).length, records: Object.keys(value.records).length }
}

function bundleText(bundle) {
  return JSON.stringify(canonicalKeyBundle(bundle)) + String.fromCharCode(10)
}

function recordHash(record) {
  return sha256Hex(Buffer.from(JSON.stringify(canonicalRecord(record)), "utf8"))
}

/** Hashes of the last exchanged values; state files never hold key material. */
export function keyBundleHashes(bundle) {
  const value = canonicalKeyBundle(bundle)
  const refs = {}
  for (const name of Object.keys(value.refs).sort()) {
    refs[name] = sha256Hex(Buffer.from(value.refs[name], "utf8"))
  }
  const records = {}
  for (const name of Object.keys(value.records).sort()) {
    records[name] = recordHash(value.records[name])
  }
  return { refs, records }
}

/** Read only the syncable subset of a DSH credentials document. */
export function parseDshKeyBundle(text) {
  if (text === undefined || text === null || String(text).trim() === "") return emptyKeyBundle()
  let parsed
  try {
    parsed = parse(String(text))
  } catch (error) {
    throw credentialError(error)
  }
  if (!isPlainObject(parsed)) {
    throw new SyncError("credentials-invalid", "the DSH credentials file must hold a mapping")
  }
  if (parsed.version !== undefined && parsed.version !== 1) {
    throw new SyncError("credentials-invalid", "unsupported DSH credentials document version")
  }
  const refs = {}
  if (parsed.refs !== undefined && parsed.refs !== null) {
    if (!isPlainObject(parsed.refs)) {
      throw new SyncError("credentials-invalid", "the DSH credentials refs section must be a mapping")
    }
    for (const [name, value] of Object.entries(parsed.refs)) {
      if (typeof value !== "string" || value.length === 0) {
        throw new SyncError("credentials-invalid", "credential ref " + JSON.stringify(name) + " must be a non-empty string")
      }
      refs[name] = value
    }
  }
  const records = {}
  if (parsed.records !== undefined && parsed.records !== null) {
    if (!isPlainObject(parsed.records)) {
      throw new SyncError("credentials-invalid", "the DSH credentials records section must be a mapping")
    }
    for (const [name, record] of Object.entries(parsed.records)) {
      if (!isPlainObject(record)) {
        throw new SyncError("credentials-invalid", "credential record " + JSON.stringify(name) + " must be a mapping")
      }
      if (record.kind === "api-key") records[name] = canonicalRecord(record)
    }
  }
  return canonicalKeyBundle({ refs, records })
}

export async function readDshKeyBundle(file = defaultCredentialsPath()) {
  let text
  try {
    text = await readFile(file, "utf8")
  } catch (error) {
    if (error.code === "ENOENT") return emptyKeyBundle()
    throw new SyncError("credentials-unreadable", "cannot read the DSH credentials file: " + String(error.code ?? "read-failed"))
  }
  return parseDshKeyBundle(text)
}

function normalizedKdf(kdf) {
  if (!isPlainObject(kdf) || kdf.name !== "scrypt") {
    throw new SyncError("keys-invalid-envelope", "the key-sync envelope uses an unsupported KDF")
  }
  const { N, r, p } = kdf
  if (!Number.isInteger(N) || N < 1024 || N > 262144 || (N & (N - 1)) !== 0) {
    throw new SyncError("keys-invalid-envelope", "the key-sync envelope has an invalid scrypt cost")
  }
  if (!Number.isInteger(r) || r < 1 || r > 16) {
    throw new SyncError("keys-invalid-envelope", "the key-sync envelope has an invalid scrypt block size")
  }
  if (!Number.isInteger(p) || p < 1 || p > 4) {
    throw new SyncError("keys-invalid-envelope", "the key-sync envelope has an invalid scrypt parallelization")
  }
  if (typeof kdf.salt !== "string" || kdf.salt === "") {
    throw new SyncError("keys-invalid-envelope", "the key-sync envelope has no salt")
  }
  let salt
  try {
    salt = Buffer.from(kdf.salt, "base64url")
  } catch {
    salt = undefined
  }
  if (salt === undefined || salt.length < 16 || salt.length > 64) {
    throw new SyncError("keys-invalid-envelope", "the key-sync envelope has an invalid salt")
  }
  return { name: "scrypt", N, r, p, salt: salt.toString("base64url") }
}

export function newKeyKdf(overrides = {}) {
  return normalizedKdf({
    ...KEY_KDF_DEFAULTS,
    ...overrides,
    salt: overrides.salt ?? randomBytes(SALT_LENGTH).toString("base64url"),
  })
}

async function deriveKey(passphrase, kdf) {
  const params = normalizedKdf(kdf)
  const salt = Buffer.from(params.salt, "base64url")
  const maxmem = Math.max(128 * 1024 * 1024, 256 * params.N * params.r)
  const derived = await scrypt(Buffer.from(passphrase, "utf8"), salt, KEY_LENGTH, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem,
  })
  return Buffer.from(derived)
}

export async function keyMaterialFromPassphrase(passphrase, kdf = newKeyKdf()) {
  if (typeof passphrase !== "string" || Array.from(passphrase).length < KEY_MIN_PASSPHRASE) {
    throw new SyncError(
      "keys-weak-passphrase",
      "the API-key sync passphrase must contain at least " + String(KEY_MIN_PASSPHRASE) + " characters",
    )
  }
  const params = normalizedKdf(kdf)
  const key = await deriveKey(passphrase, params)
  return { version: 1, kdf: params, key: key.toString("base64url") }
}

function keyBufferOfMaterial(material) {
  if (!isPlainObject(material) || material.version !== 1 || typeof material.key !== "string") {
    throw new SyncError("keys-material-invalid", "the local API-key sync material is invalid")
  }
  let buffer
  try {
    buffer = Buffer.from(material.key, "base64url")
  } catch {
    buffer = undefined
  }
  if (buffer === undefined || buffer.length !== KEY_LENGTH) {
    throw new SyncError("keys-material-invalid", "the local API-key sync material has an invalid key")
  }
  normalizedKdf(material.kdf)
  return buffer
}

export function parseKeyEnvelope(bytesOrObject) {
  let value = bytesOrObject
  if (Buffer.isBuffer(value) || typeof value === "string") {
    try {
      value = JSON.parse(Buffer.isBuffer(value) ? value.toString("utf8") : value)
    } catch {
      throw new SyncError("keys-corrupt", "the stored API-key bundle is not valid JSON")
    }
  }
  if (!isPlainObject(value) || value.version !== 1 || value.alg !== "aes-256-gcm") {
    throw new SyncError("keys-corrupt", "the stored API-key bundle has an unsupported format")
  }
  const kdf = normalizedKdf(value.kdf)
  for (const field of ["iv", "tag", "data"]) {
    if (typeof value[field] !== "string" || value[field] === "") {
      throw new SyncError("keys-corrupt", "the stored API-key bundle is missing " + field)
    }
  }
  const iv = Buffer.from(value.iv, "base64url")
  const tag = Buffer.from(value.tag, "base64url")
  if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new SyncError("keys-corrupt", "the stored API-key bundle has an invalid nonce or tag")
  }
  return { version: 1, alg: "aes-256-gcm", kdf, iv: value.iv, tag: value.tag, data: value.data }
}

export async function encryptKeyBundle(bundle, material) {
  const key = keyBufferOfMaterial(material)
  const kdf = normalizedKdf(material.kdf)
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(AAD)
  const data = Buffer.concat([cipher.update(Buffer.from(bundleText(bundle), "utf8")), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    version: 1,
    alg: "aes-256-gcm",
    kdf,
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    data: data.toString("base64url"),
  }
}

export function serializeKeyEnvelope(envelope) {
  const value = parseKeyEnvelope(envelope)
  return Buffer.from(JSON.stringify(value) + String.fromCharCode(10), "utf8")
}

export async function decryptKeyEnvelope(envelope, material) {
  const value = parseKeyEnvelope(envelope)
  const key = keyBufferOfMaterial(material)
  const materialKdf = normalizedKdf(material.kdf)
  if (materialKdf.N !== value.kdf.N || materialKdf.r !== value.kdf.r || materialKdf.p !== value.kdf.p
    || materialKdf.salt !== value.kdf.salt) {
    throw new SyncError("keys-wrong-passphrase", "this machine's key-sync passphrase does not match the stored bundle")
  }
  let plaintext
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(value.iv, "base64url"))
    decipher.setAAD(AAD)
    decipher.setAuthTag(Buffer.from(value.tag, "base64url"))
    plaintext = Buffer.concat([decipher.update(Buffer.from(value.data, "base64url")), decipher.final()])
  } catch {
    throw new SyncError("keys-wrong-passphrase", "the API-key sync passphrase is incorrect or the stored bundle was changed")
  }
  let parsed
  try {
    parsed = JSON.parse(plaintext.toString("utf8"))
  } catch {
    throw new SyncError("keys-corrupt", "the decrypted API-key bundle is not valid JSON")
  }
  return canonicalKeyBundle(parsed)
}

function normalizePolicy(policy) {
  return policy === "prefer-local" || policy === "prefer-remote" ? policy : "abort"
}

function refValue(key) {
  return key
}

function recordValue(record) {
  return canonicalRecord(record)
}

function hashValue(kind, value) {
  if (value === undefined) return undefined
  return kind === "refs" ? sha256Hex(Buffer.from(refValue(value), "utf8")) : recordHash(recordValue(value))
}

function valueOf(section, name) {
  return Object.prototype.hasOwnProperty.call(section, name) ? section[name] : undefined
}

/**
 * Three-way merge over refs and api-key records. Base stores hashes only, so
 * changes and deletions are detected without keeping a second plaintext copy.
 */
export function mergeKeyBundles({ base, local, remote, policy = "abort" }) {
  const left = canonicalKeyBundle(local)
  const right = canonicalKeyBundle(remote)
  const baseRefs = base?.refs ?? {}
  const baseRecords = base?.records ?? {}
  const selectedPolicy = normalizePolicy(policy)
  const conflicts = []
  const merged = { refs: {}, records: {} }

  function pick(kind, name, baseHashes, localSection, remoteSection) {
    const localValue = valueOf(localSection, name)
    const remoteValue = valueOf(remoteSection, name)
    const localHash = hashValue(kind, localValue)
    const remoteHash = hashValue(kind, remoteValue)
    const baseHash = Object.prototype.hasOwnProperty.call(baseHashes, name) ? baseHashes[name] : undefined
    if (localHash === remoteHash) return localValue
    if (localHash === baseHash) return remoteValue
    if (remoteHash === baseHash) return localValue
    conflicts.push({ kind, name })
    if (selectedPolicy === "prefer-local") return localValue
    if (selectedPolicy === "prefer-remote") return remoteValue
    return localValue
  }

  const refNames = new Set([
    ...Object.keys(baseRefs),
    ...Object.keys(left.refs),
    ...Object.keys(right.refs),
  ])
  for (const name of Array.from(refNames).sort()) {
    const value = pick("refs", name, baseRefs, left.refs, right.refs)
    if (value !== undefined) merged.refs[name] = value
  }
  const recordNames = new Set([
    ...Object.keys(baseRecords),
    ...Object.keys(left.records),
    ...Object.keys(right.records),
  ])
  for (const name of Array.from(recordNames).sort()) {
    const value = pick("records", name, baseRecords, left.records, right.records)
    if (value !== undefined) merged.records[name] = value
  }
  if (conflicts.length > 0 && selectedPolicy === "abort") {
    throw new SyncError(
      "keys-conflict",
      "both this machine and the server changed " + String(conflicts.length) + " API-key entr"
        + (conflicts.length === 1 ? "y" : "ies") + "; no keys were written",
      { keys: conflicts.map((item) => item.name), conflicts, options: ["prefer-local", "prefer-remote"] },
    )
  }
  return { bundle: canonicalKeyBundle(merged), conflicts }
}

export function diffKeyBundles(current, desired) {
  const left = canonicalKeyBundle(current)
  const right = canonicalKeyBundle(desired)
  const refsSet = []
  const refsDelete = []
  for (const name of Object.keys(right.refs)) {
    if (left.refs[name] !== right.refs[name]) refsSet.push([name, right.refs[name]])
  }
  for (const name of Object.keys(left.refs)) {
    if (!Object.prototype.hasOwnProperty.call(right.refs, name)) refsDelete.push(name)
  }
  const recordsSet = []
  const recordsDelete = []
  for (const name of Object.keys(right.records)) {
    if (left.records[name] === undefined || recordHash(left.records[name]) !== recordHash(right.records[name])) {
      recordsSet.push([name, right.records[name]])
    }
  }
  for (const name of Object.keys(left.records)) {
    if (!Object.prototype.hasOwnProperty.call(right.records, name)) recordsDelete.push(name)
  }
  return { refsSet, refsDelete, recordsSet, recordsDelete }
}

function deleteSectionEntry(document, section, key) {
  const map = document.get(section, true)
  if (isMap(map)) {
    const first = map.items[0]
    if (first !== undefined && isScalar(first.key) && first.key.value === key) {
      map.commentBefore = null
    }
  }
  document.deleteIn([section, key])
}

async function applyDshFile(file, changes) {
  let text
  try {
    text = await readFile(file, "utf8")
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw new SyncError("credentials-unreadable", "cannot read the DSH credentials file: " + String(error.code ?? "read-failed"))
    }
    text = undefined
  }
  let document
  if (text === undefined || text.trim() === "") {
    document = new Document({ version: 1 })
  } else {
    try {
      document = parseDocument(text, { intAsBigInt: true })
    } catch (error) {
      throw credentialError(error)
    }
    if (document.errors.length > 0) throw credentialError(document.errors[0])
    const parsed = document.toJS()
    if (!isPlainObject(parsed)) {
      throw new SyncError("credentials-invalid", "the DSH credentials file must hold a mapping")
    }
    if (parsed.version === undefined && (parsed.refs !== undefined || parsed.records !== undefined || Object.keys(parsed).length > 0)) {
      throw new SyncError("credentials-invalid", "unsupported DSH credentials layout")
    }
    document.setIn(["version"], 1)
  }
  for (const [name, value] of changes.refsSet) document.setIn(["refs", name], value)
  for (const name of changes.refsDelete) deleteSectionEntry(document, "refs", name)
  for (const [name, record] of changes.recordsSet) document.setIn(["records", name], record)
  for (const name of changes.recordsDelete) deleteSectionEntry(document, "records", name)
  const output = document.toString()
  parseDshKeyBundle(output)
  await mkdir(dirname(file), { recursive: true })
  const temporary = file + ".config-sync.tmp"
  await writeFile(temporary, output, { mode: 0o600 })
  await chmod(temporary, 0o600)
  await rename(temporary, file)
  await chmod(file, 0o600)
}

/** Apply the requested subset locally, through the Host credentials seam when available. */
export async function applyDshKeyBundle({ current, desired, credentials, credentialsPath = defaultCredentialsPath() }) {
  const changes = diffKeyBundles(current, desired)
  const count = changes.refsSet.length + changes.refsDelete.length + changes.recordsSet.length + changes.recordsDelete.length
  if (count === 0) return 0
  const canUseService = credentials !== undefined
    && typeof credentials.set === "function"
    && typeof credentials.unset === "function"
    && typeof credentials.modifyRecord === "function"
    && typeof credentials.deleteRecord === "function"
  if (!canUseService) {
    await applyDshFile(credentialsPath, changes)
    return count
  }
  for (const [name, value] of changes.refsSet) await credentials.set(name, value)
  for (const name of changes.refsDelete) await credentials.unset(name)
  for (const [name, record] of changes.recordsSet) {
    await credentials.modifyRecord(name, () => ({ ...record, env: record.env === undefined ? undefined : { ...record.env } }))
  }
  for (const name of changes.recordsDelete) await credentials.deleteRecord(name)
  return count
}

function keyIdFor(space, serverUrl) {
  const base = normalizeServerUrl(serverUrl).url
  return sha256Hex(Buffer.from(base + String.fromCharCode(10) + space, "utf8"))
}

/** Owner-only local unlock material; never synced and never contains the passphrase. */
export function createKeyMaterialStore(dir) {
  const file = join(dir, "key-material.json")

  async function readAll() {
    let text
    try {
      text = await readFile(file, "utf8")
    } catch (error) {
      if (error.code === "ENOENT") return { version: 1, entries: {} }
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new SyncError("key-store-corrupt", "cannot parse " + file)
    }
    if (!isPlainObject(parsed) || !isPlainObject(parsed.entries)) {
      throw new SyncError("key-store-corrupt", "cannot parse " + file)
    }
    return { version: 1, entries: parsed.entries }
  }

  async function writeAll(data) {
    await mkdir(dir, { recursive: true })
    await writeFile(file, JSON.stringify(data, null, 2) + String.fromCharCode(10), "utf8")
    await chmod(file, 0o600)
  }

  return {
    file,
    async get(space, serverUrl) {
      return (await readAll()).entries[keyIdFor(space, serverUrl)]
    },
    async set(space, serverUrl, material) {
      keyBufferOfMaterial(material)
      const all = await readAll()
      all.entries[keyIdFor(space, serverUrl)] = material
      await writeAll(all)
      return material
    },
    async remove(space, serverUrl) {
      const all = await readAll()
      const id = keyIdFor(space, serverUrl)
      if (!(id in all.entries)) return false
      delete all.entries[id]
      await writeAll(all)
      return true
    },
  }
}

function createKeyState(dir, space, serverUrl) {
  const base = normalizeServerUrl(serverUrl).url
  const slug = space.split("/").join("__")
  const file = join(dir, "key-state", slug + "-" + sha256Hex(Buffer.from(base, "utf8")).slice(0, 12) + ".json")

  async function load() {
    let text
    try {
      text = await readFile(file, "utf8")
    } catch (error) {
      if (error.code === "ENOENT") return { refs: {}, records: {} }
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new SyncError("key-state-corrupt", "cannot parse " + file)
    }
    if (!isPlainObject(parsed) || !isPlainObject(parsed.base) || !isPlainObject(parsed.base.refs) || !isPlainObject(parsed.base.records)) {
      throw new SyncError("key-state-corrupt", "cannot parse " + file)
    }
    return parsed.base
  }

  async function save(baseHashes, now) {
    await mkdir(dirname(file), { recursive: true })
    await writeFile(
      file,
      JSON.stringify({
        version: 1,
        space,
        serverUrl: base,
        base: baseHashes,
        updatedAt: new Date(now()).toISOString(),
      }, null, 2) + String.fromCharCode(10),
      "utf8",
    )
  }

  return { file, load, save }
}

function findKeyEntry(tree) {
  return tree.entries.find((entry) => entry.path === KEY_SYNC_FILE)
}

async function readRemoteKeys(client, space) {
  const tree = await client.getSpace(space)
  const entry = findKeyEntry(tree)
  if (entry === undefined) {
    return { tree, entry: undefined, bytes: undefined, envelope: undefined }
  }
  const bytes = await client.getBlob(entry.blob)
  if (blobIdOf(bytes) !== entry.blob) {
    throw new SyncError("hash-mismatch", "the server sent bytes that do not match " + KEY_SYNC_FILE)
  }
  return { tree, entry, bytes, envelope: parseKeyEnvelope(bytes) }
}

function treeWithKeyEntry(tree, bytes) {
  const entries = tree.entries.filter((entry) => entry.path !== KEY_SYNC_FILE)
  entries.push(entryOf(KEY_SYNC_FILE, bytes))
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return {
    entries,
    tombstones: tree.tombstones.filter((path) => path !== KEY_SYNC_FILE),
  }
}

function sameBundle(a, b) {
  return JSON.stringify(canonicalKeyBundle(a)) === JSON.stringify(canonicalKeyBundle(b))
}

export function createKeySync({
  client,
  space,
  serverUrl,
  device = "device",
  policy = "abort",
  dir,
  credentials,
  credentialsPath = defaultCredentialsPath(),
  materialStore,
  kdfOptions = {},
  now = () => Date.now(),
}) {
  const baseUrl = normalizeServerUrl(serverUrl ?? client.base.url).url
  const materials = materialStore ?? createKeyMaterialStore(dir)
  const state = createKeyState(dir, space, baseUrl)

  async function localBundle() {
    return readDshKeyBundle(credentialsPath)
  }

  async function currentMaterial() {
    return materials.get(space, baseUrl)
  }

  async function backupCredentials() {
    let text
    try {
      text = await readFile(credentialsPath, "utf8")
    } catch (error) {
      if (error.code === "ENOENT") return undefined
      throw new SyncError("credentials-unreadable", "cannot read the DSH credentials file: " + String(error.code ?? "read-failed"))
    }
    const stamp = new Date(now()).toISOString().split(":").join("-").split(".").join("-")
    const backupRoot = join(dir, "backups", "keys")
    const scopeName = space.split("/").join("__") + "-" + sha256Hex(Buffer.from(baseUrl, "utf8")).slice(0, 12)
    const scope = join(backupRoot, scopeName)
    const target = join(scope, stamp)
    const file = join(target, ".credentials.yaml")
    await mkdir(target, { recursive: true })
    await chmod(backupRoot, 0o700)
    await chmod(scope, 0o700)
    await chmod(target, 0o700)
    await writeFile(file, text, { mode: 0o600 })
    await chmod(file, 0o600)
    return target
  }

  async function unlockMaterial(passphrase, remote) {
    const existing = await currentMaterial()
    const given = typeof passphrase === "string" && passphrase !== ""
    if (existing !== undefined) {
      let matchesRemote = true
      if (remote?.envelope !== undefined) {
        try {
          await decryptKeyEnvelope(remote.envelope, existing)
        } catch (error) {
          if (error?.code !== "keys-wrong-passphrase" && error?.code !== "keys-corrupt") throw error
          matchesRemote = false
        }
      }
      if (matchesRemote) {
        if (given) {
          const check = await keyMaterialFromPassphrase(passphrase, existing.kdf)
          const expected = keyBufferOfMaterial(existing)
          const actual = Buffer.from(check.key, "base64url")
          if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
            throw new SyncError("keys-wrong-passphrase", "the API-key sync passphrase is incorrect")
          }
        }
        return existing
      }
      // The stored unlock material cannot open the remote bundle, normally
      // because another machine set a different passphrase. A provided
      // passphrase may replace the stale material; without one the caller
      // must re-enter the current sync passphrase.
      if (!given) {
        throw new SyncError(
          "keys-wrong-passphrase",
          "this machine's key-sync passphrase does not match the stored bundle; enter the current sync passphrase again",
        )
      }
      try {
        const replacement = await keyMaterialFromPassphrase(passphrase, remote.envelope.kdf)
        await decryptKeyEnvelope(remote.envelope, replacement)
        await materials.set(space, baseUrl, replacement)
        return replacement
      } catch (error) {
        if (error instanceof SyncError && error.code === "keys-wrong-passphrase") {
          throw new SyncError("keys-wrong-passphrase", "the API-key sync passphrase is incorrect")
        }
        throw error
      }
    }
    if (typeof passphrase !== "string" || passphrase === "") {
      throw new SyncError(
        "keys-locked",
        "API-key sync is locked on this machine; enter the sync passphrase in the Config sync plugin page, or run config-sync keys-unlock",
      )
    }
    if (remote?.envelope !== undefined) {
      const material = await keyMaterialFromPassphrase(passphrase, remote.envelope.kdf)
      await decryptKeyEnvelope(remote.envelope, material)
      await materials.set(space, baseUrl, material)
      return material
    }
    const material = await keyMaterialFromPassphrase(passphrase, newKeyKdf(kdfOptions))
    await materials.set(space, baseUrl, material)
    return material
  }

  async function reportStatus(local, material, remote) {
    let remoteBundle
    let remoteError
    if (remote.envelope !== undefined && material !== undefined) {
      try {
        remoteBundle = await decryptKeyEnvelope(remote.envelope, material)
      } catch (error) {
        if (error?.code !== "keys-wrong-passphrase" && error?.code !== "keys-corrupt") throw error
        remoteError = { code: error.code, message: String(error.message ?? error) }
      }
    }
    return {
      ok: true,
      unlocked: material !== undefined,
      local: entryCounts(local),
      remote: {
        present: remote.entry !== undefined,
        ...(remoteBundle === undefined ? {} : entryCounts(remoteBundle)),
      },
      ...(remoteError === undefined ? {} : { remoteError }),
      file: KEY_SYNC_FILE,
    }
  }

  async function localStatus() {
    const local = await localBundle()
    const material = await currentMaterial()
    return { unlocked: material !== undefined, local: entryCounts(local) }
  }

  async function isUnlocked() {
    return (await currentMaterial()) !== undefined
  }

  async function status() {
    const local = await localBundle()
    const material = await currentMaterial()
    const remote = await readRemoteKeys(client, space)
    return await reportStatus(local, material, remote)
  }

  async function unlock(passphrase) {
    if (typeof passphrase !== "string" || passphrase === "") {
      throw new SyncError("keys-weak-passphrase", "enter the API-key sync passphrase")
    }
    const remote = await readRemoteKeys(client, space)
    const material = await unlockMaterial(passphrase, remote)
    const local = await localBundle()
    return await reportStatus(local, material, remote)
  }

  async function forget() {
    const removed = await materials.remove(space, baseUrl)
    return { ok: true, unlocked: false, removed }
  }

  async function push({ passphrase, policy: requestedPolicy } = {}) {
    const conflictPolicy = normalizePolicy(requestedPolicy ?? policy)
    const local = await localBundle()
    let remote = await readRemoteKeys(client, space)
    const material = await unlockMaterial(passphrase, remote)
    const base = await state.load()
    let merged
    let revision = remote.tree.revision
    let uploaded = false
    let done = false
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) remote = await readRemoteKeys(client, space)
      const remoteBundle = remote.envelope === undefined ? emptyKeyBundle() : await decryptKeyEnvelope(remote.envelope, material)
      merged = mergeKeyBundles({ base, local, remote: remoteBundle, policy: conflictPolicy })
      revision = remote.tree.revision
      const remoteHasKeys = remote.entry !== undefined
      if (sameBundle(merged.bundle, remoteBundle) && (remoteHasKeys || entryCounts(merged.bundle).refs + entryCounts(merged.bundle).records === 0)) {
        done = true
        break
      }
      const envelope = await encryptKeyBundle(merged.bundle, material)
      const bytes = serializeKeyEnvelope(envelope)
      const tree = treeWithKeyEntry(remote.tree, bytes)
      const blobs = {}
      if (bytes.length <= INLINE_LIMIT) blobs[blobIdOf(bytes)] = bytes
      else await client.uploadBlob(bytes)
      try {
        const committed = await client.commit(space, {
          base: remote.tree.revision,
          tree,
          blobs,
          message: "Sync API keys",
          device,
        })
        revision = committed.revision
        uploaded = true
        done = true
        break
      } catch (error) {
        if (!(error instanceof SyncError) || error.code !== "conflict" || attempt === 2) throw error
      }
    }
    if (!done) {
      throw new SyncError("keys-conflict", "the server kept moving while API keys were being uploaded; try again")
    }
    const changes = diffKeyBundles(local, merged.bundle)
    const changeCount = changes.refsSet.length + changes.refsDelete.length
      + changes.recordsSet.length + changes.recordsDelete.length
    const backupDir = changeCount > 0 ? await backupCredentials() : undefined
    const applied = await applyDshKeyBundle({
      current: local,
      desired: merged.bundle,
      credentials,
      credentialsPath,
    })
    await state.save(keyBundleHashes(merged.bundle), now)
    return {
      ok: true,
      action: "push",
      revision,
      uploaded,
      changed: applied,
      total: entryCounts(merged.bundle),
      conflicts: merged.conflicts,
      backupDir: backupDir ?? null,
    }
  }

  async function pull({ passphrase, policy: requestedPolicy } = {}) {
    const conflictPolicy = normalizePolicy(requestedPolicy ?? policy)
    const local = await localBundle()
    const remote = await readRemoteKeys(client, space)
    let remoteBundle = emptyKeyBundle()
    if (remote.envelope !== undefined) {
      const unlocked = await unlockMaterial(passphrase, remote)
      remoteBundle = await decryptKeyEnvelope(remote.envelope, unlocked)
    }
    const base = await state.load()
    const merged = mergeKeyBundles({ base, local, remote: remoteBundle, policy: conflictPolicy })
    const changes = diffKeyBundles(local, merged.bundle)
    const changeCount = changes.refsSet.length + changes.refsDelete.length
      + changes.recordsSet.length + changes.recordsDelete.length
    const backupDir = changeCount > 0 ? await backupCredentials() : undefined
    const applied = await applyDshKeyBundle({
      current: local,
      desired: merged.bundle,
      credentials,
      credentialsPath,
    })
    // Pull records the server snapshot as the base; uncommitted local changes
    // remain visible to the next push instead of being mistaken for synced state.
    await state.save(keyBundleHashes(remoteBundle), now)
    return {
      ok: true,
      action: "pull",
      revision: remote.tree.revision,
      uploaded: false,
      changed: applied,
      total: entryCounts(merged.bundle),
      conflicts: merged.conflicts,
      backupDir: backupDir ?? null,
    }
  }

  return {
    status,
    localStatus,
    isUnlocked,
    unlock,
    forget,
    push,
    pull,
    materials,
    stateFile: state.file,
  }
}
