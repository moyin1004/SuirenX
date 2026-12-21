#!/usr/bin/env node
/**
 * config-sync CLI: pair a machine, then status/pull/push any adapter without
 * DSH running. The plugin and this binary share one implementation in ../lib.
 */
import { hostname } from "node:os"
import { createClient, normalizeServerUrl, SyncError } from "../lib/protocol.js"
import { clearGrant, configSyncHome, createFileStore, requireGrant, saveGrant } from "../lib/auth.js"
import { BUILTIN_ADAPTERS, adapterIds, resolveAdapter } from "../lib/adapters.js"
import { createSync } from "../lib/sync.js"
import { createKeySync, defaultCredentialsPath } from "../lib/keys.js"

const NL = String.fromCharCode(10)
const argv = process.argv.slice(2)
const command = argv[0] ?? "help"

function flag(name, fallback = "") {
  const index = argv.indexOf("--" + name)
  if (index === -1) return fallback
  const value = argv[index + 1]
  if (value === undefined || value.startsWith("--")) return ""
  return value
}

function has(name) {
  return argv.includes("--" + name)
}

function positional() {
  return argv.slice(1).filter((value) => !value.startsWith("--"))
}

function line(text) {
  process.stdout.write(text + NL)
}

function json(value) {
  line(JSON.stringify(value, null, 2))
}

function settings() {
  const profile = flag("profile") || process.env.DSH_PROFILE || "desktop"
  const serverUrl = flag("server") || process.env.CONFIG_SYNC_URL || ""
  const space = flag("space") || process.env.CONFIG_SYNC_SPACE || "dsh/" + profile
  const prefix = space.split("/")[0]
  const adapterId = flag("adapter") || (adapterIds().includes(prefix) ? prefix : "dsh")
  return {
    profile,
    serverUrl,
    space,
    adapterId,
    device: flag("device") || hostname(),
    policy: flag("policy", "abort"),
    dir: configSyncHome(),
    credentialsPath: flag("credentials") || defaultCredentialsPath(),
  }
}

function adapterOf(options) {
  const overrides = {}
  const root = flag("root")
  if (root !== "") overrides.root = root
  const vault = flag("vault")
  if (vault !== "") overrides.vault = vault
  return resolveAdapter(options.adapterId, { profile: options.profile, ...overrides })
}

async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString("utf8").trim()
}

async function tokenFromArgument() {
  const provided = flag("token")
  if (provided === "-") return readStdin()
  if (provided !== "") {
    process.stderr.write("warning: a token passed on the command line is kept in your shell history" + NL)
    return provided
  }
  if (process.stdin.isTTY) {
    process.stderr.write("token: ")
    const value = await new Promise((resolve) => {
      process.stdin.resume()
      process.stdin.once("data", (chunk) => {
        process.stdin.pause()
        resolve(String(chunk).trim())
      })
    })
    process.stderr.write(NL)
    return value
  }
  return readStdin()
}

async function passphraseFromInput() {
  const provided = process.env.CONFIG_SYNC_KEY_PASSPHRASE ?? ""
  if (provided !== "") return provided
  if (process.stdin.isTTY) {
    process.stderr.write("sync passphrase: ")
    const value = await new Promise((resolve) => {
      process.stdin.resume()
      process.stdin.once("data", (chunk) => {
        process.stdin.pause()
        resolve(String(chunk).trim())
      })
    })
    process.stderr.write(NL)
    return value
  }
  return readStdin()
}

function usage() {
  line("config-sync <command> [options]")
  line("")
  line("  init        --server URL [--space ID] [--admin-token TOKEN]   create a space and pair this machine")
  line("  pair        [CODE] [--device NAME]                           redeem a one-time pairing code")
  line("  pair-issue                                                   mint a code for another machine")
  line("  login       [--token -]                                      store a token you already have")
  line("  logout                                                       forget this machine's token")
  line("  status      [--adapter ID] [--space ID] [--json]             compare without writing")
  line("  pull        [--policy abort|keep-both|prefer-local|prefer-remote]")
  line("  push        [--allow-secrets] [--json]")
  line("  adapters                                                     list built-in adapters")
  line("  keys-status                                                  show encrypted API-key sync state")
  line("  keys-unlock                                                  unlock with CONFIG_SYNC_KEY_PASSPHRASE or stdin")
  line("  keys-push   [--policy abort|prefer-local|prefer-remote]      upload/merge encrypted DSH API keys")
  line("  keys-pull   [--policy abort|prefer-local|prefer-remote]      pull/merge encrypted DSH API keys")
  line("  keys-forget                                                  forget local unlock material only")
  line("")
  line("Server defaults come from --server or CONFIG_SYNC_URL; a space from --space,")
  line("CONFIG_SYNC_SPACE, or dsh/<profile>. Tokens live in " + configSyncHome() + "/credentials.json.")
  line("API-key sync reads DSH credentials from " + defaultCredentialsPath() + " unless --credentials is set.")
  line("The key-sync passphrase is never a command-line flag: use CONFIG_SYNC_KEY_PASSPHRASE or stdin.")
}

async function main() {
  const options = settings()
  const store = createFileStore(options.dir)
  const asJson = has("json")

  if (command === "help" || command === "--help" || command === "-h") {
    usage()
    return 0
  }

  if (command === "adapters") {
    for (const id of adapterIds()) line(id + "  " + BUILTIN_ADAPTERS[id].title)
    return 0
  }

  if (command === "init") {
    if (options.serverUrl === "") throw new SyncError("missing-server", "init needs --server or CONFIG_SYNC_URL")
    const adminToken = flag("admin-token") || process.env.CONFIG_SYNC_ADMIN_TOKEN || ""
    const base = normalizeServerUrl(options.serverUrl)
    const client = createClient({ serverUrl: base.url, token: adminToken })
    const created = await client.createSpace(options.space)
    await saveGrant({
      space: options.space,
      serverUrl: base.url,
      store,
      payload: created,
      method: "init",
    })
    if (asJson) json({ ok: true, space: options.space, serverUrl: base.url, scopes: created.scopes })
    else line("created " + options.space + " at " + base.url + " and paired this machine")
    return 0
  }

  if (command === "pair") {
    if (options.serverUrl === "") throw new SyncError("missing-server", "pair needs --server or CONFIG_SYNC_URL")
    const code = flag("code") || positional()[0] || ""
    if (code === "") throw new SyncError("missing-code", "pair needs the one-time code")
    const base = normalizeServerUrl(options.serverUrl)
    const created = await createClient({ serverUrl: base.url }).pair(code, options.device)
    await saveGrant({ space: created.space, serverUrl: base.url, store, payload: created, method: "pairing-code" })
    if (asJson) json({ ok: true, ...created })
    else line("paired " + created.space + " at " + base.url + " as " + options.device)
    return 0
  }

  if (command === "login") {
    if (options.serverUrl === "") throw new SyncError("missing-server", "login needs --server or CONFIG_SYNC_URL")
    const token = await tokenFromArgument()
    if (token === "") throw new SyncError("missing-token", "login needs a token on stdin or after --token")
    const base = normalizeServerUrl(options.serverUrl)
    const who = await createClient({ serverUrl: base.url, token }).whoami()
    if (who.space !== options.space) {
      throw new SyncError("wrong-space", "that token belongs to " + String(who.space) + ", not " + options.space)
    }
    await saveGrant({ space: options.space, serverUrl: base.url, store, payload: { ...who, token }, method: "token" })
    if (asJson) json({ ok: true, ...who })
    else line("stored a token for " + who.space + " at " + base.url)
    return 0
  }

  if (options.serverUrl === "") throw new SyncError("missing-server", "set --server or CONFIG_SYNC_URL")
  const base = normalizeServerUrl(options.serverUrl)

  if (command === "keys-forget") {
    const keys = createKeySync({
      serverUrl: base.url,
      space: options.space,
      device: options.device,
      policy: options.policy,
      dir: options.dir,
      credentialsPath: options.credentialsPath,
    })
    const result = await keys.forget()
    if (asJson) json(result)
    else line(result.removed ? "forgot local key unlock material" : "no local key unlock material was stored")
    return 0
  }

  const grant = await requireGrant({ space: options.space, serverUrl: base.url, store })
  const client = createClient({ serverUrl: base.url, token: grant.token })

  if (command === "logout") {
    if (grant.deviceId !== "") {
      try {
        await client.deleteDevice(grant.deviceId)
      } catch {
        /* revoking is best effort; the local token still goes */
      }
    }
    await clearGrant({ space: options.space, serverUrl: base.url, store })
    if (asJson) json({ ok: true, paired: false })
    else line("logged out of " + options.space + " at " + base.url)
    return 0
  }

  if (command === "pair-issue") {
    const result = await client.issuePairingCode(options.space)
    if (asJson) json({ ok: true, ...result })
    else {
      line("pairing code: " + result.code)
      line("valid until " + result.expires_at + ", single use")
      line("on the other machine: config-sync pair " + result.code + " --server " + base.url)
    }
    return 0
  }

  if (command === "keys-status" || command === "keys-unlock" || command === "keys-push" || command === "keys-pull") {
    const keys = createKeySync({
      client,
      serverUrl: base.url,
      space: options.space,
      device: options.device,
      policy: options.policy,
      dir: options.dir,
      credentialsPath: options.credentialsPath,
    })
    let result
    if (command === "keys-status") {
      result = await keys.status()
    } else if (command === "keys-unlock") {
      result = await keys.unlock(await passphraseFromInput())
    } else {
      const passphrase = process.env.CONFIG_SYNC_KEY_PASSPHRASE ?? ""
      if (passphrase !== "") await keys.unlock(passphrase)
      result = command === "keys-push" ? await keys.push() : await keys.pull()
    }
    if (asJson) {
      json(result)
      return 0
    }
    if (command === "keys-status") {
      line("API-key sync: " + (result.unlocked ? "unlocked" : "locked"))
      line("  local   refs " + result.local.refs + ", api-key records " + result.local.records)
      line("  server  " + (result.remote.present ? "ciphertext present" : "no keys yet"))
      return 0
    }
    if (command === "keys-unlock") {
      line("API-key sync unlocked")
      return 0
    }
    line(command + " ok: " + result.changed + " item(s) written locally, "
      + (result.uploaded ? "encrypted bundle uploaded" : "no upload"))
    return 0
  }

  const adapter = adapterOf(options)
  const sync = createSync({
    client,
    adapter,
    space: options.space,
    device: options.device,
    policy: options.policy,
    allowSecrets: has("allow-secrets"),
    dir: options.dir,
  })

  if (command === "status") {
    const report = await sync.status()
    if (asJson) return json(report), 0
    line(report.space + " at " + report.serverUrl + " (" + adapter.id + ": " + adapter.root + ")")
    if (report.upToDate) line("up to date at " + report.revision)
    else {
      for (const path of report.changed) line("  changed     " + path)
      for (const path of report.onlyLocal) line("  only local  " + path)
      for (const path of report.onlyRemote) line("  only remote " + path)
      for (const path of report.deletedRemote) line("  deleted remotely " + path)
      for (const path of report.deletedLocal) line("  deleted locally  " + path)
    }
    if (report.remoteMoved) line("note: the server moved since the last sync")
    return 0
  }

  if (command === "pull" || command === "push") {
    const result = command === "pull" ? await sync.pull() : await sync.push()
    if (asJson) return json(result), 0
    line(command + " ok at " + result.revision)
    for (const path of result.wrote) line("  wrote   " + path)
    for (const path of result.deleted) line("  deleted " + path)
    if (result.conflicts.length > 0) line("  conflicts resolved by policy: " + result.conflicts.join(", "))
    if (result.backupDir) line("backup: " + result.backupDir)
    return 0
  }

  usage()
  return 2
}

main().then(
  (code) => {
    process.exitCode = code
  },
  (error) => {
    if (error instanceof SyncError) {
      process.stderr.write("config-sync: " + error.message + " [" + error.code + "]" + NL)
    } else {
      process.stderr.write("config-sync: " + String(error && error.stack ? error.stack : error) + NL)
    }
    process.exitCode = 1
  },
)
