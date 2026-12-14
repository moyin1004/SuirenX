#!/usr/bin/env node
/**
 * Generate index.json for the DSH bundles in this directory. Every entry is a
 * Git source pinned to one commit, so the index must be regenerated after the
 * plugin change it points at is merged.
 *
 * `--check` verifies the index rather than the commit id: each pinned version
 * must still describe the manifest at that commit, and no later commit may have
 * touched the bundle since. That keeps an index-only commit from invalidating
 * itself.
 */
import { execFileSync } from "node:child_process"
import { readFile, readdir, writeFile } from "node:fs/promises"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, "..")
const repo = join(root, "..", "..")
const argv = process.argv.slice(2)

function option(name, fallback) {
  const index = argv.indexOf("--" + name)
  if (index === -1) return fallback
  const value = argv[index + 1]
  return value === undefined || value.startsWith("--") ? fallback : value
}

function git(args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()
}

function stripGitSuffix(value) {
  return value.endsWith(".git") ? value.slice(0, -4) : value
}

function remoteUrl() {
  const raw = git(["remote", "get-url", "origin"])
  if (raw.startsWith("git@")) {
    const separator = raw.indexOf(":")
    return "https://" + raw.slice(4, separator) + "/" + stripGitSuffix(raw.slice(separator + 1))
  }
  if (raw.startsWith("ssh://")) {
    const parsed = new URL(raw)
    return "https://" + parsed.hostname + stripGitSuffix(parsed.pathname)
  }
  return stripGitSuffix(raw)
}

async function localized(dir, language, key) {
  try {
    const locale = JSON.parse(await readFile(join(dir, "locale", language + ".json"), "utf8"))
    return locale.meta === undefined ? undefined : locale.meta[key]
  } catch {
    return undefined
  }
}

async function pluginEntry(entry, commit) {
  const dir = join(root, entry.name)
  const manifest = JSON.parse(await readFile(join(dir, "package.json"), "utf8"))
  const rel = relative(repo, dir).split(String.fromCharCode(92)).join("/")
  const titleEn = (await localized(dir, "en", "title")) ?? manifest.name
  const titleZh = (await localized(dir, "zh", "title")) ?? titleEn
  const descriptionEn = (await localized(dir, "en", "description")) ?? ""
  const descriptionZh = (await localized(dir, "zh", "description")) ?? descriptionEn
  let published = Math.floor(Date.now() / 1000)
  try {
    published = Number(git(["log", "-1", "--format=%ct", "--", rel])) || published
  } catch {
    /* an uncommitted plugin still produces a usable entry */
  }
  return {
    name: manifest.name,
    title: { en: titleEn, zh: titleZh },
    description: { en: descriptionEn, zh: descriptionZh },
    author: "moyin1004",
    repository: { url: remoteUrl(), directory: rel },
    metadata: { keywords: [], labels: [], sortKeys: {} },
    versions: [
      {
        version: manifest.version,
        publishTimestamp: published,
        source: { type: "git", url: remoteUrl() + ".git", commit, path: rel },
        engines: manifest.engines && manifest.engines.dsh ? { dsh: manifest.engines.dsh } : {},
      },
    ],
  }
}

function complain(message) {
  process.stderr.write(message + String.fromCharCode(10))
  process.exitCode = 1
}

async function check(out) {
  let index
  try {
    index = JSON.parse(await readFile(out, "utf8"))
  } catch {
    return complain("missing or unreadable index: " + out)
  }
  let problems = 0
  for (const plugin of index.plugins ?? []) {
    for (const version of plugin.versions ?? []) {
      const commit = version.source && version.source.commit
      const path = version.source && version.source.path
      if (typeof commit !== "string" || typeof path !== "string") {
        problems += 1
        complain(plugin.name + ": a version has no Git commit and path")
        continue
      }
      let manifest
      try {
        manifest = JSON.parse(git(["show", commit + ":" + path + "/package.json"]))
      } catch {
        problems += 1
        complain(plugin.name + ": " + commit + " has no package.json at " + path)
        continue
      }
      if (manifest.name !== plugin.name) {
        problems += 1
        complain(plugin.name + ": the pinned manifest is named " + String(manifest.name))
      }
      if (manifest.version !== version.version) {
        problems += 1
        complain(plugin.name + ": the pinned manifest is version " + String(manifest.version) + ", not " + version.version)
      }
      let later = ""
      try {
        later = git(["log", "--oneline", commit + "..HEAD", "--", path])
      } catch {
        later = ""
      }
      if (later !== "") {
        problems += 1
        complain(plugin.name + ": " + path + " changed after " + commit.slice(0, 7) + "; regenerate the index")
      }
    }
  }
  if (problems === 0) process.stdout.write("index.json matches the pinned commits" + String.fromCharCode(10))
}

async function main() {
  const out = option("out", join(root, "index.json"))
  if (argv.includes("--check")) return check(out)

  const commit = option("commit", git(["rev-parse", "HEAD"]))
  if (!/^[0-9a-f]{7,40}$/.test(commit)) return complain("not a commit id: " + commit)
  const plugins = []
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "scripts") continue
    let manifest
    try {
      manifest = JSON.parse(await readFile(join(root, entry.name, "package.json"), "utf8"))
    } catch {
      continue
    }
    if (manifest.dsh === undefined || manifest.dsh.bundle === undefined) continue
    plugins.push(await pluginEntry(entry, commit))
  }
  plugins.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

  const index = {
    format: 1,
    title: { en: "SuirenX DSH plugins", zh: "SuirenX DSH 插件" },
    description: {
      en: "Bundles maintained next to the SuirenX server and apps.",
      zh: "与 SuirenX 服务端和应用一起维护的 DSH 插件。",
    },
    metadata: { categories: {}, labels: {}, sortKeys: {} },
    plugins,
  }
  await writeFile(out, JSON.stringify(index, null, 2) + String.fromCharCode(10), "utf8")
  process.stdout.write("wrote " + out + " with " + plugins.length + " plugin(s) at " + commit.slice(0, 7) + String.fromCharCode(10))
}

main().catch((error) => {
  process.stderr.write(String(error && error.stack ? error.stack : error) + String.fromCharCode(10))
  process.exitCode = 1
})
