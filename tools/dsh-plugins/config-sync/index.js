/**
 * config-sync: a Host plugin that registers the config_sync tool and the
 * configuration surface that pairs this machine. Protocol and transport live
 * in ./lib so the CLI shares them.
 */
import { hostname, homedir } from "node:os"
import { readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import Schema from "@deepseek-ai/schemastery"
import { defineTool } from "@deepseek-ai/dsh-tools"
import { createClient, normalizeServerUrl, SyncError } from "./lib/protocol.js"
import {
  clearGrant,
  credentialIdFor,
  configSyncHome,
  createFileStore,
  getGrant,
  requireGrant,
  saveGrant,
  spaceKeyOf,
} from "./lib/auth.js"
import { adapterIds, resolveAdapter } from "./lib/adapters.js"
import {
  applyPlugins,
  captureManifest,
  diffManifests,
  localLinkEntries,
  parseManifest,
  planPlugins,
  readManifest,
} from "./lib/plugins.js"
import { createSync } from "./lib/sync.js"
import { buildTool } from "./lib/tool.js"
import { createKeySync, defaultCredentialsPath } from "./lib/keys.js"
import { runUnifiedSync } from "./lib/unified.js"

export const name = "config-sync"
export const inject = ["tools"]

const CONFLICT_POLICIES = ["abort", "keep-both", "prefer-local", "prefer-remote"]
const ROUTE_PREFIX = "/plugins/config-sync"
const SCHEDULE_PERIODS = { minute: 60_000, hour: 3_600_000, day: 86_400_000 }

export const Config = Schema.object({
  // The configuration page edits these two live values; changing either one
  // must not restart the plugin that the page itself is running in.
  serverUrl: Schema.string().default("").volatile(),
  space: Schema.string().default("").volatile(),
  adapter: Schema.string().default("dsh"),
  profile: Schema.string().default(""),
  device: Schema.string().default(""),
  conflict: Schema.string().default("abort"),
  schedule: Schema.string().default("off").volatile(),
  timeoutMs: Schema.number().default(15000),
  allowSecrets: Schema.boolean().default(false).volatile(),
  syncKeys: Schema.boolean().default(false).volatile(),
})

let credentialKey = (scope, id) => scope + "/" + id
try {
  const mod = await import("@deepseek-ai/dsh-credentials")
  if (typeof mod.credentialKey === "function") credentialKey = mod.credentialKey
} catch {
  /* a composition without the credentials package still pairs through the file store */
}

/** Read a plain Config value or a volatile reference. */
function valueOf(value, fallback) {
  const current = value !== null && typeof value === "object" && typeof value.get === "function" ? value.get() : value
  if (current === undefined || current === null || current === "") return fallback
  return current
}

function numberValue(value, fallback) {
  const current = valueOf(value, fallback)
  const parsed = Number(current)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function jsonResponse(response, status, body) {
  const text = JSON.stringify(body)
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  })
  response.end(text)
}

async function readJSON(request, limit = 64 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of request) {
    total += chunk.length
    if (total > limit) throw new SyncError("too-large", "request body is too large")
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString("utf8").trim()
  if (text === "") return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new SyncError("bad-json", "request body must be JSON")
  }
}

function routeStatus(error) {
  if (!(error instanceof SyncError)) return 500
  if (error.code === "expired") return 410
  if (error.code === "rate-limited") return 429
  if (error.code === "keys-conflict") return 409
  if (error.code === "wrong-space") return 409
  if (error.code === "installer-unavailable" || error.code === "nothing-to-install") return 409
  if (error.code === "unsupported-adapter" || error.code === "profile-unreadable") return 400
  if (error.code === "unauthorized") return 401
  if (error.code === "not-configured" || error.code === "missing-code" || error.code === "bad-json") return 400
  return 400
}

export function apply(ctx, config = {}) {
  const profile = String(valueOf(config.profile, process.env.DSH_PROFILE ?? "desktop"))
  const adapter = resolveAdapter(String(valueOf(config.adapter, "dsh")), { profile })
  const device = String(valueOf(config.device, hostname()))
  const policy = CONFLICT_POLICIES.includes(String(valueOf(config.conflict, "abort")))
    ? String(valueOf(config.conflict, "abort"))
    : "abort"
  const dir = configSyncHome()
  const store = createFileStore(dir)
  const credentials = ctx.get("credentials")
  const credentialsPath = defaultCredentialsPath({ env: process.env, home: homedir() })

  const serverUrlOf = () => {
    const configured = String(valueOf(config.serverUrl, ""))
    return configured !== "" ? configured : process.env.CONFIG_SYNC_URL ?? ""
  }
  const spaceOf = () => {
    const configured = String(valueOf(config.space, ""))
    return configured !== "" ? configured : "dsh/" + profile
  }
  const timeout = () => numberValue(config.timeoutMs, 15000)
  const scheduleOf = () => {
    const value = String(valueOf(config.schedule, "off"))
    return Object.hasOwn(SCHEDULE_PERIODS, value) ? value : "off"
  }

  function recordKeyFor() {
    const raw = serverUrlOf()
    if (raw === "") return undefined
    return credentialKey("config-sync", credentialIdFor(spaceOf()))
  }

  function requireServer() {
    const raw = serverUrlOf()
    if (raw === "") {
      throw new SyncError(
        "not-configured",
        "no sync server configured; open the Config sync plugin page and enter a server URL",
      )
    }
    return normalizeServerUrl(raw)
  }

  async function connect() {
    const base = requireServer()
    const grant = await requireGrant({
      space: spaceOf(),
      serverUrl: base.url,
      store,
      credentials,
      recordKey: recordKeyFor(),
    })
    return createClient({ serverUrl: base.url, token: grant.token, timeoutMs: timeout() })
  }

  function engine(client, allowSecrets = valueOf(config.allowSecrets, false) === true, conflictPolicy) {
    return createSync({
      client,
      adapter,
      space: spaceOf(),
      device,
      policy: CONFLICT_POLICIES.includes(String(conflictPolicy ?? "")) ? String(conflictPolicy) : policy,
      allowSecrets: allowSecrets === true || valueOf(config.allowSecrets, false) === true,
      dir,
    })
  }

  const syncKeysEnabled = () => valueOf(config.syncKeys, false) === true

  function requireKeysEnabled() {
    if (adapter.id !== "dsh") {
      throw new SyncError("unsupported-adapter", "API-key sync is available for the DSH adapter only")
    }
    if (!syncKeysEnabled()) {
      throw new SyncError("keys-disabled", "API-key sync is disabled; enable it in the Config sync plugin page")
    }
  }

  function keySyncFor(client) {
    return createKeySync({
      client,
      serverUrl: client?.base?.url ?? requireServer().url,
      space: spaceOf(),
      device,
      policy,
      dir,
      credentials,
      credentialsPath,
    })
  }

  /** The Host plugin manager, when this composition provides it. */
  function installer() {
    const manager = ctx.get("pluginManager")
    return manager !== undefined && typeof manager.installBundle === "function" ? manager : undefined
  }

  async function profileState() {
    try {
      const parsed = JSON.parse(await readFile(join(adapter.root, "package.json"), "utf8"))
      const dependencies = parsed !== null && typeof parsed === "object" ? parsed.dependencies : undefined
      const bundles = parsed?.dsh?.profile?.bundles
      return {
        dependencies: dependencies !== null && typeof dependencies === "object" && !Array.isArray(dependencies)
          ? dependencies
          : {},
        bundles: Array.isArray(bundles) ? bundles.filter((name) => typeof name === "string") : [],
      }
    } catch (error) {
      if (error.code === "ENOENT") return { dependencies: {}, bundles: [] }
      throw new SyncError("profile-unreadable", "cannot read this profile's package.json: " + String(error.message))
    }
  }

  /** plugins.json against this machine, without installing anything. */
  async function localPlugins() {
    const host = hostname()
    const manager = installer()
    const base = {
      supported: adapter.id === "dsh",
      host,
      installer: manager !== undefined,
      updater: manager !== undefined && (
        typeof manager.updateBundle === "function" ||
        (typeof manager.listBundles === "function" && typeof manager.removeBundle === "function")
      ),
      selector: manager !== undefined && typeof manager.setBundleEnabled === "function",
    }
    if (!base.supported) return base
    const { dependencies, bundles } = await profileState()
    let manifest
    try {
      manifest = await readManifest(adapter.root)
    } catch (error) {
      if (!(error instanceof SyncError)) throw error
      return {
        ...base,
        manifest: { present: true, version: 1, plugins: [] },
        plan: { wanted: [], missing: [], drifted: [], upgradable: [], enable: [], disable: [] },
        error: { code: error.code, message: error.message },
      }
    }
    return {
      ...base,
      manifest: { present: manifest.present, version: manifest.version, plugins: manifest.plugins },
      plan: planPlugins({ manifest, dependencies, bundles }),
      localLinks: localLinkEntries(manifest).map(entry => ({ name: entry.name, spec: entry.spec })),
    }
  }

  /** Write the manifest implied by this machine's current selection and dependencies. */
  async function captureLocalManifest() {
    if (adapter.id !== "dsh") return { skipped: true, reason: "unsupported-adapter" }
    const { dependencies, bundles } = await profileState()
    const manifest = await readManifest(adapter.root)
    const captured = captureManifest({ manifest, dependencies, bundles })
    const target = join(adapter.root, "plugins.json")
    const text = JSON.stringify(captured, null, 2) + String.fromCharCode(10)
    let current
    try {
      current = await readFile(target, "utf8")
    } catch (error) {
      if (error.code !== "ENOENT") throw error
    }
    if (current === text) return { skipped: true, reason: "nothing-to-capture" }
    const temporary = target + ".config-sync.tmp"
    await writeFile(temporary, text, { mode: 0o600 })
    await rename(temporary, target)
    return { skipped: false, captured: true }
  }

  async function readRemoteManifest(client) {
    const tree = await client.getSpace(spaceOf())
    const entry = (tree.entries ?? []).find((item) => item.path === "plugins.json")
    if (entry === undefined) return { present: false, version: 1, plugins: [] }
    const bytes = await client.getBlob(entry.blob)
    let value
    try {
      value = JSON.parse(bytes.toString("utf8"))
    } catch (error) {
      throw new SyncError("manifest-invalid", "the server's plugins.json is not valid JSON")
    }
    return { present: true, ...parseManifest(value) }
  }

  /** File and plugin-manifest differences between this machine and the server. */
  async function difference() {
    const client = await connect()
    const sync = engine(client)
    const status = await sync.status()
    const plugins = {
      supported: adapter.id === "dsh",
      localPresent: false,
      remotePresent: false,
      localCount: 0,
      remoteCount: 0,
      differences: [],
      error: null,
    }
    if (adapter.id !== "dsh") return { ok: true, files: status, plugins }
    let local
    try {
      const { dependencies, bundles } = await profileState()
      const manifest = await readManifest(adapter.root)
      local = captureManifest({ manifest, dependencies, bundles })
      plugins.localPresent = manifest.present
      plugins.localCount = local.plugins.length
    } catch (error) {
      if (!(error instanceof SyncError)) throw error
      plugins.error = String(error.message ?? error)
      return { ok: true, files: status, plugins }
    }
    try {
      const remote = await readRemoteManifest(client)
      plugins.remotePresent = remote.present
      plugins.remoteCount = remote.plugins.length
      plugins.differences = diffManifests(local, remote)
    } catch (error) {
      if (!(error instanceof SyncError)) throw error
      plugins.error = String(error.message ?? error)
    }
    return { ok: true, files: status, plugins }
  }

  /** Apply the plugin manifest locally; used by unified sync and build approval. */
  async function applyLocalPlugins(approvedBuilds) {
    const manager = installer()
    if (manager === undefined) return { skipped: true, reason: "installer-unavailable" }
    if (adapter.id !== "dsh") return { skipped: true, reason: "unsupported-adapter" }
    const before = await localPlugins()
    if (before.error !== undefined) return { skipped: true, reason: "invalid-manifest", plugins: before }
    if (before.manifest?.present !== true) return { skipped: true, reason: "no-manifest", plugins: before }
    const plan = before.plan ?? {}
    const missing = plan.missing ?? []
    const upgradable = plan.upgradable ?? []
    const enable = plan.enable ?? []
    const disable = plan.disable ?? []
    if (missing.length + upgradable.length + enable.length + disable.length === 0) {
      return { skipped: true, reason: "nothing-to-apply", results: [], plugins: before }
    }
    const results = await applyPlugins({
      manager,
      missing,
      upgradable,
      enable,
      disable,
      ...(Array.isArray(approvedBuilds) && approvedBuilds.length > 0
        ? { approvedBuilds: approvedBuilds.map(String) }
        : {}),
    })
    return { skipped: false, results, plugins: await localPlugins() }
  }

  async function pairWithCode(input) {
    const code = String(input ?? "").trim()
    if (code === "") throw new SyncError("missing-code", "a pairing code is required")
    const base = requireServer()
    const target = spaceOf()
    const anonymous = createClient({ serverUrl: base.url, timeoutMs: timeout() })
    const granted = await anonymous.pair(code, device)
    if (granted.space !== target) {
      throw new SyncError("wrong-space", "that code belongs to " + String(granted.space) + ", not " + target)
    }
    await saveGrant({
      space: target,
      serverUrl: base.url,
      store,
      credentials,
      recordKey: recordKeyFor(),
      payload: granted,
      method: "pairing-code",
    })
    return {
      ok: true,
      paired: true,
      space: target,
      serverUrl: base.url,
      deviceId: granted.device_id ?? granted.deviceId ?? "",
      scopes: granted.scopes ?? ["read", "write"],
    }
  }

  async function logoutGrant() {
    const base = requireServer()
    const target = spaceOf()
    const grant = await getGrant({
      space: target,
      serverUrl: base.url,
      store,
      credentials,
      recordKey: recordKeyFor(),
    })
    if (grant !== undefined && grant.deviceId !== "") {
      try {
        await createClient({ serverUrl: base.url, token: grant.token, timeoutMs: timeout() }).deleteDevice(grant.deviceId)
      } catch {
        /* the local token is still removed; the server may be gone */
      }
    }
    await clearGrant({ space: target, serverUrl: base.url, store, credentials, recordKey: recordKeyFor() })
    return { ok: true, paired: false, space: target }
  }

  async function runSync(direction = "push", allowSecrets = false, conflictPolicy) {
    const client = await connect()
    const sync = engine(client, allowSecrets === true, conflictPolicy)
    if (direction === "pull") return sync.pull()
    if (direction === "push") return sync.push()
    throw new SyncError("bad-direction", "direction must be push or pull")
  }

  async function runKeys(action, { passphrase = "", conflictPolicy } = {}) {
    requireKeysEnabled()
    if (action === "forget") {
      const base = requireServer()
      const keys = createKeySync({
        serverUrl: base.url,
        space: spaceOf(),
        device,
        policy,
        dir,
        credentials,
        credentialsPath,
      })
      return await keys.forget()
    }
    if (action === "status") {
      const client = await connect()
      return { ...(await keySyncFor(client).status()), adapter: adapter.id }
    }
    if (action !== "unlock" && action !== "push" && action !== "pull") {
      throw new SyncError("unknown-action", "unknown API-key action " + String(action))
    }
    if (action === "unlock" && String(passphrase) === "") {
      throw new SyncError("keys-weak-passphrase", "enter the API-key sync passphrase")
    }
    const client = await connect()
    const keys = keySyncFor(client)
    if (action === "unlock") return await keys.unlock(String(passphrase))
    if (String(passphrase) !== "") await keys.unlock(String(passphrase))
    if (action === "push") return await keys.push({ policy: conflictPolicy })
    return await keys.pull({ policy: conflictPolicy })
  }

  /** True when this machine already holds valid derived unlock material. */
  async function keySyncIsUnlocked() {
    if (adapter.id !== "dsh") return false
    const raw = serverUrlOf()
    if (raw === "") return false
    const base = normalizeServerUrl(raw)
    const keys = createKeySync({
      serverUrl: base.url,
      space: spaceOf(),
      device,
      dir,
      credentials,
      credentialsPath,
    })
    return await keys.isUnlocked()
  }

  /**
   * Local key state is always reported. Remote counts are best effort, so a
   * stale passphrase or an unreachable server can never leave the page stuck
   * loading; the error is returned alongside the local state instead.
   */
  async function keyState() {
    if (adapter.id !== "dsh") {
      return { supported: false, enabled: false, unlocked: false, local: { refs: 0, records: 0 }, remote: null }
    }
    const enabled = syncKeysEnabled()
    let local = { unlocked: false, local: { refs: 0, records: 0 } }
    const raw = serverUrlOf()
    if (raw !== "") {
      try {
        const base = normalizeServerUrl(raw)
        const keys = createKeySync({
          serverUrl: base.url,
          space: spaceOf(),
          device,
          dir,
          credentials,
          credentialsPath,
        })
        local = await keys.localStatus()
      } catch (error) {
        return {
          supported: true,
          enabled,
          unlocked: false,
          local: { refs: 0, records: 0 },
          remote: null,
          adapter: adapter.id,
          remoteError: { code: error?.code ?? "failed", message: String(error?.message ?? error) },
        }
      }
    }
    const baseState = {
      supported: true,
      enabled,
      unlocked: local.unlocked === true,
      local: local.local,
      adapter: adapter.id,
      remote: null,
      remoteError: null,
    }
    if (!enabled) return baseState
    try {
      const client = await connect()
      const full = await keySyncFor(client).status()
      return {
        ...baseState,
        ...full,
        adapter: adapter.id,
        remote: full.remote ?? null,
        remoteError: full.remoteError ?? null,
      }
    } catch (error) {
      const code = error?.code ?? "failed"
      if (code === "not-configured" || code === "not-paired") return baseState
      return { ...baseState, remoteError: { code, message: String(error?.message ?? error) } }
    }
  }

  /**
   * Config files, API keys (only when a passphrase or unlock material is
   * configured) and the plugin manifest all move together in one run.
   */
  async function runCombined(direction, options = {}) {
    const keys = adapter.id === "dsh"
      ? {
        async state() {
          return { enabled: syncKeysEnabled(), unlocked: await keySyncIsUnlocked() }
        },
        async sync({ direction: runDirection, passphrase, conflictPolicy }) {
          const result = await runKeys(runDirection, { passphrase, conflictPolicy })
          return { ...result, adapter: adapter.id }
        },
      }
      : undefined
    const plugins = adapter.id === "dsh"
      ? { sync: async ({ approvedBuilds }) => await applyLocalPlugins(approvedBuilds) }
      : undefined
    return await runUnifiedSync({
      direction,
      allowSecrets: options.allowSecrets === true,
      conflictPolicy: options.conflictPolicy,
      approvedBuilds: options.approvedBuilds,
      passphrase: typeof options.passphrase === "string" ? options.passphrase : "",
      files: {
        async sync({ direction: runDirection, allowSecrets, conflictPolicy }) {
          const client = await connect()
          const sync = engine(client, allowSecrets === true, conflictPolicy)
          // Push is local-overwrites-remote, so write the manifest this
          // machine's actual selection and installed versions imply first.
          if (runDirection === "push" && adapter.id === "dsh") await captureLocalManifest()
          return await sync.overwrite(runDirection)
        },
      },
      keys,
      plugins,
    })
  }

  async function pairingState() {
    const raw = serverUrlOf()
    const target = spaceOf()
    if (raw === "") return { configured: false, paired: false, space: target }
    const base = normalizeServerUrl(raw)
    const grant = await getGrant({
      space: target,
      serverUrl: base.url,
      store,
      credentials,
      recordKey: recordKeyFor(),
    })
    return {
      configured: true,
      paired: grant !== undefined,
      serverUrl: base.url,
      space: target,
      deviceId: grant?.deviceId ?? "",
      scopes: grant?.scopes ?? [],
      schedule: scheduleOf(),
    }
  }

  const service = {
    adapter,
    get space() {
      return spaceOf()
    },
    async run(args) {
      const action = args.action
      if (action === "pair") return pairWithCode(args.code)
      if (action === "logout") return logoutGrant()
      if (action === "plugins") return localPlugins()
      if (action === "keys_forget") return runKeys("forget")
      if (action === "keys_status") return runKeys("status")
      if (action === "keys_push" || action === "keys_pull") {
        const conflictPolicy = CONFLICT_POLICIES.includes(String(args.conflict ?? "")) ? String(args.conflict) : undefined
        return runKeys(action === "keys_push" ? "push" : "pull", { conflictPolicy })
      }

      const client = await connect()
      const conflictPolicy = CONFLICT_POLICIES.includes(String(args.conflict ?? "")) ? String(args.conflict) : undefined
      const sync = engine(client, undefined, conflictPolicy)
      if (action === "status") {
        const report = await sync.status()
        return { ...report, adapter: adapter.id, root: adapter.root, device }
      }
      if (action === "pull") return sync.pull()
      if (action === "push") return sync.push()
      if (action === "sync") return runSync("push", false, conflictPolicy)
      if (action === "pair_issue") {
        const result = await client.issuePairingCode(spaceOf())
        return { ok: true, space: spaceOf(), code: result.code, expiresAt: result.expires_at }
      }
      throw new SyncError("unknown-action", "unknown action " + String(action))
    },
  }

  ctx.tools.register(buildTool({ defineTool, service }))

  // The settings page and the plugin page both read these volatile fields.
  // Tell Settings not to auto-generate a second page for this entry.
  if (typeof ctx.inject === "function" && ctx.fiber !== undefined) {
    ctx.inject(["settings"], (scope) => {
      scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
    })
  }

  const authorization = ctx.get("authorization")
  if (authorization !== undefined && serverUrlOf() !== "") {
    const key = recordKeyFor()
    if (key !== undefined) {
      const dispose = authorization.registerFlow({
        key,
        label: "Config sync: " + spaceOf(),
        methods: [
          { id: "pairing-code", label: "输入配对码" },
          { id: "paste-token", label: "粘贴 token" },
        ],
        async run(session) {
          const base = requireServer()
          const target = spaceOf()
          let payload
          if (session.method === "paste-token") {
            const token = await session.prompt({ kind: "secret", message: "粘贴 config-sync token" })
            const who = await createClient({ serverUrl: base.url, token, timeoutMs: timeout() }).whoami()
            if (who.space !== target) {
              throw new SyncError("wrong-space", "that token belongs to " + String(who.space) + ", not " + target)
            }
            payload = { ...who, token }
          } else {
            session.notify({ message: "在已配对的机器上运行 config-sync pair-issue 获取配对码" })
            const code = await session.prompt({ kind: "secret", message: "输入配对码" })
            payload = await createClient({ serverUrl: base.url, timeoutMs: timeout() }).pair(code.trim(), device)
          }
          await session.commit({
            kind: "grant",
            payload: {
              serverUrl: base.url,
              token: payload.token,
              deviceId: payload.device_id ?? payload.deviceId ?? "",
              scopes: payload.scopes ?? ["read", "write"],
              space: target,
            },
          })
          await store.set(spaceKeyOf(target, base.url), {
            space: target,
            serverUrl: base.url,
            token: payload.token,
            deviceId: payload.device_id ?? payload.deviceId ?? "",
            scopes: payload.scopes ?? ["read", "write"],
            grantedAt: Date.now(),
            method: session.method,
          })
        },
      })
      if (typeof ctx.effect === "function" && typeof dispose === "function") {
        ctx.effect(() => () => dispose())
      }
    }
  }

  // The plugin page talks to these same-origin routes. They are authenticated
  // by the Host's web server and never return a token.
  function registerWebRoutes(scope) {
    const webServer = scope.get("webServer")
    if (webServer === undefined || typeof webServer.register !== "function") return
    const disposers = [
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/state",
        auth: "required",
        handler: async (_request, response) => {
          try {
            jsonResponse(response, 200, await pairingState())
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error) })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/pair",
        auth: "required",
        handler: async (request, response) => {
          try {
            const body = await readJSON(request)
            jsonResponse(response, 200, await pairWithCode(body.code))
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/sync",
        auth: "required",
        handler: async (request, response) => {
          try {
            const body = await readJSON(request)
            const direction = body.direction === "pull" ? "pull" : "push"
            const passphrase = typeof body.passphrase === "string" ? body.passphrase : ""
            const approvedBuilds = Array.isArray(body.approvedBuilds)
              ? body.approvedBuilds.map(String)
              : undefined
            jsonResponse(response, 200, await runCombined(direction, {
              allowSecrets: body.allowSecrets === true,
              conflictPolicy: typeof body.conflict === "string" ? body.conflict : undefined,
              approvedBuilds,
              passphrase,
            }))
          } catch (error) {
            jsonResponse(response, routeStatus(error), {
              error: String(error?.message ?? error),
              code: error?.code,
              details: error?.details,
            })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/logout",
        auth: "required",
        handler: async (_request, response) => {
          try {
            jsonResponse(response, 200, await logoutGrant())
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/plugins",
        auth: "required",
        handler: async (_request, response) => {
          try {
            jsonResponse(response, 200, await localPlugins())
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/diff",
        auth: "required",
        handler: async (_request, response) => {
          try {
            jsonResponse(response, 200, await difference())
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/plugins/install",
        auth: "required",
        handler: async (request, response) => {
          try {
            const body = await readJSON(request)
            const manager = installer()
            if (manager === undefined) {
              throw new SyncError("installer-unavailable", "this composition does not expose plugin management")
            }
            if (adapter.id !== "dsh") {
              throw new SyncError("unsupported-adapter", "the plugin manifest applies to the dsh adapter only")
            }
            const before = await localPlugins()
            const missing = before.plan.missing
            const upgradable = before.plan.upgradable ?? []
            const enable = before.plan.enable ?? []
            const disable = before.plan.disable ?? []
            const installable = [...missing, ...upgradable, ...enable, ...disable]
            const requested = Array.isArray(body.names) && body.names.length > 0
              ? body.names.map(String)
              : installable.map((entry) => entry.name)
            const selectedMissing = missing.filter((entry) => requested.includes(entry.name))
            const selectedUpgradable = upgradable.filter((entry) => requested.includes(entry.name))
            const selectedEnable = enable.filter((entry) => requested.includes(entry.name))
            const selectedDisable = disable.filter((entry) => requested.includes(entry.name))
            if (selectedMissing.length + selectedUpgradable.length + selectedEnable.length + selectedDisable.length === 0) {
              throw new SyncError("nothing-to-install", "no install, upgrade or selection change matches this request")
            }
            if (selectedUpgradable.length > 0 && typeof manager.updateBundle !== "function"
              && (typeof manager.listBundles !== "function" || typeof manager.removeBundle !== "function")) {
              throw new SyncError("updater-unavailable", "this composition cannot update an installed bundle")
            }
            if (selectedEnable.length + selectedDisable.length > 0 && typeof manager.setBundleEnabled !== "function") {
              throw new SyncError("selection-unavailable", "this composition cannot change a bundle selection")
            }
            const approvedBuilds = Array.isArray(body.approvedBuilds) && body.approvedBuilds.length > 0
              ? body.approvedBuilds.map(String)
              : undefined
            const results = await applyPlugins({
              manager,
              missing: selectedMissing,
              upgradable: selectedUpgradable,
              enable: selectedEnable,
              disable: selectedDisable,
              approvedBuilds,
            })
            jsonResponse(response, 200, { results, plugins: await localPlugins() })
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/keys/state",
        auth: "required",
        handler: async (_request, response) => {
          try {
            jsonResponse(response, 200, await keyState())
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/keys/unlock",
        auth: "required",
        handler: async (request, response) => {
          try {
            const body = await readJSON(request)
            const passphrase = typeof body.passphrase === "string" ? body.passphrase : ""
            jsonResponse(response, 200, await runKeys("unlock", { passphrase }))
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/keys/push",
        auth: "required",
        handler: async (request, response) => {
          try {
            const body = await readJSON(request)
            const passphrase = typeof body.passphrase === "string" ? body.passphrase : ""
            const conflict = typeof body.conflict === "string" ? body.conflict : undefined
            jsonResponse(response, 200, await runKeys("push", { passphrase, conflictPolicy: conflict }))
          } catch (error) {
            jsonResponse(response, routeStatus(error), {
              error: String(error?.message ?? error),
              code: error?.code,
              details: error?.details,
            })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/keys/pull",
        auth: "required",
        handler: async (request, response) => {
          try {
            const body = await readJSON(request)
            const passphrase = typeof body.passphrase === "string" ? body.passphrase : ""
            const conflict = typeof body.conflict === "string" ? body.conflict : undefined
            jsonResponse(response, 200, await runKeys("pull", { passphrase, conflictPolicy: conflict }))
          } catch (error) {
            jsonResponse(response, routeStatus(error), {
              error: String(error?.message ?? error),
              code: error?.code,
              details: error?.details,
            })
          }
        },
      }),
      webServer.register({
        kind: "exact",
        path: ROUTE_PREFIX + "/keys/forget",
        auth: "required",
        handler: async (_request, response) => {
          try {
            jsonResponse(response, 200, await runKeys("forget"))
          } catch (error) {
            jsonResponse(response, routeStatus(error), { error: String(error?.message ?? error), code: error?.code })
          }
        },
      }),
    ]
    if (typeof scope.effect === "function") {
      scope.effect(() => () => {
        for (const dispose of disposers) {
          if (typeof dispose === "function") dispose()
        }
      })
    }
  }
  // The web server can mount after this plugin in some compositions; wait for
  // the service instead of registering only when it happens to be present.
  if (typeof ctx.inject === "function" && ctx.fiber !== undefined) {
    ctx.inject(["webServer"], registerWebRoutes)
  } else {
    registerWebRoutes(ctx)
  }

  const logger = ctx.get("logger")
  if (logger !== undefined && typeof logger.info === "function") {
    logger.info("config-sync: space " + spaceOf() + " adapter " + adapter.id + " root " + adapter.root)
  }

  if (typeof ctx.effect === "function") {
    ctx.effect(() => {
      let timer
      let running = false
      let lastRun = Date.now()
      let lastSchedule = scheduleOf()
      const tick = async () => {
        const schedule = scheduleOf()
        if (schedule !== lastSchedule) {
          lastSchedule = schedule
          lastRun = Date.now()
          return
        }
        if (schedule === "off" || running) return
        if (Date.now() - lastRun < SCHEDULE_PERIODS[schedule]) return
        running = true
        lastRun = Date.now()
        try {
          const result = await runCombined("push")
          logger?.info?.("config-sync: scheduled sync completed", result)
        } catch (error) {
          logger?.warn?.("config-sync: scheduled sync failed", error)
        } finally {
          running = false
        }
      }
      timer = setInterval(() => { void tick() }, 30_000)
      return () => clearInterval(timer)
    }, "config-sync: schedule")
  }
}

export const adapters = adapterIds
