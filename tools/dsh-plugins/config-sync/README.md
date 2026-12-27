# Config sync

Keep the configuration of this machine in step with a server you own. The plugin
registers one `config_sync` tool; the same engine ships as a `config-sync` CLI so
opencode, Obsidian and iTerm2 can sync without DSH running.

The server contract is [PROTOCOL.md](PROTOCOL.md) v2: content-addressed trees,
three-way merges on the client, and pairing codes instead of accounts.

## What it syncs

| Adapter | Root | Files |
|---|---|---|
| `dsh` | `~/.dsh/profiles/<profile>` | `cordis.patch.yml`, `plugins.json` |
| `opencode` | `~/.config/opencode` | `opencode.json`, `cli.json`, `agents/`, `commands/`, `skills/` |
| `obsidian` | `<vault>` | `.obsidian/app.json`, `hotkeys.json`, plugin `data.json`, snippets |
| `iterm2` | `~` | `Library/Preferences/com.googlecode.iterm2.plist` (normalized through `plutil`) |

Normal file sync never reads the DSH credential store (`~/.dsh/.credentials.yaml`), `.env`,
opencode's `service.json`, Obsidian plugin state, and so on. The default-off API-key sync
for DSH described below is the single exception: it reads only stored refs and `api-key`
records and encrypts them before upload. OAuth grants and device sessions still never
transfer.

## Install

Normal installation does not depend on where a SuirenX checkout lives. Install the
bundle from its Git source into the DSH profile, which keeps the package in
the profile's own `node_modules` (`~/.dsh/profiles/<profile>/node_modules`);
nothing links back to a workspace directory.

From the plugin market, add the SuirenX index in Discover — as the Git source
`git+https://github.com/moyin1004/SuirenX.git?path=tools%2Fdsh-plugins%2Findex.json`
or its raw JSON file — then install Config sync. Without the market, install the
same commit-pinned Git spec recorded by `tools/dsh-plugins/index.json`:

```sh
dsh plugin --profile desktop add \
  'git+https://github.com/moyin1004/SuirenX.git#<commit>&path:/tools/dsh-plugins/config-sync'
```

Use a full commit on the default branch, not a branch name. The bundle has one
pure-JavaScript dependency (`yaml`) and no build step, so a Git install needs no
`allowBuilds` approval.

`link:/absolute/path/to/tools/dsh-plugins/config-sync` is only for developing the
plugin from a local checkout: it points at that machine's working tree, breaks
when the checkout moves, and must never be written to `plugins.json` or synced.

## Server and web management

The production server ships inside the SuirenX API under
[`services/api/internal/configsync`](../../../services/api/internal/configsync).
It is enabled by setting `CONFIG_SYNC_ADMIN_TOKEN` (at least 16 bytes) and
exposes the `/v2` protocol plus a superadmin page at `#configsync` in the
existing Web UI. The server stores only token and pairing-code digests, treats a
space as an opaque tenant, and keeps the protocol independent of DSH.

## Configure

In DSH, open **Plugins -> 配置同步 -> 配置**, enter the **服务器地址** and
**空间**, then press **保存**. The two fields are volatile settings, so the
change takes effect immediately without restarting the plugin. The same page
shows whether this machine is paired and lets you paste a one-time pairing code
or unpair. **Sync API keys** and its **sync passphrase** are part of this same
configuration area: enter the passphrase and press **保存** to unlock the local
key-sync material. Pull and push on this page are one unified action: they move
the configuration files, transfer API keys when a passphrase is configured, and
apply `plugins.json` to this machine. On this page **Push now** overwrites the
server with local synced files (first writing `plugins.json` from this machine's
plugin state), while **Pull now** overwrites local synced files with the server
tree and then applies its manifest. The single sync card lists the local and
remote differences before you act.

The row can also be pre-seeded in [cordis.patch.yml](cordis.patch.yml):

```yaml
- id: config-sync
  config:
    serverUrl: https://sync.example.com
    space: dsh/desktop
    conflict: abort
```

| Key | Default | Meaning |
|---|---|---|
| `serverUrl` | `CONFIG_SYNC_URL` or empty | Base URL of the sync server. |
| `space` | `dsh/<profile>` | The namespace this machine belongs to. |
| `adapter` | `dsh` | One of the adapters above. |
| `device` | hostname | Label recorded with each commit. |
| `conflict` | `abort` | `abort`, `keep-both`, `prefer-local` or `prefer-remote`. |
| `timeoutMs` | `15000` | Per-request deadline. |
| `allowSecrets` | `false` | Upload files that look like they contain a literal secret. |
| `syncKeys` | `false` | Enable end-to-end encrypted DSH API-key sync. Keys join pull/push only when a sync passphrase is configured (or unlock material already exists). |

### What the DSH adapter syncs

`cordis.patch.yml`, the profile's settings and override layer, and
`plugins.json`, the machine-neutral list of bundles this profile wants. It does
not sync `package.json`, `pnpm-lock.yaml` or `pnpm-workspace.yaml`: those describe
installed bundles and contain machine-specific `link:` paths and resolved
versions. They are never written, deleted or uploaded; if an older space already
holds them, they stay on the server unchanged and are ignored locally. The
profile `package.json` is read only to compare it with `plugins.json`.

Local `link:` dependencies are machine-local too. Capture leaves them out of
`plugins.json`, and push and pull refuse a manifest that contains one, because
an absolute path from one machine is meaningless (or dangerous) on another.

### Sync API keys (opt-in, end-to-end encrypted)

API-key sync is off by default and applies to the DSH adapter. Enable **Sync API
keys** and set the **sync passphrase** in the configuration area, then save.
Pull, push and scheduled runs include keys only when `syncKeys` is enabled and
this machine is unlocked or a passphrase is supplied to that run. Without a
configured passphrase, keys are skipped and the rest of the sync still runs.

- **What is included:** stored DSH `refs` (named API keys) and credential records
  with `kind: api-key`, including model-provider records such as
  `llm-pi-ai/opencode-go` and their provider environment values. OAuth `grant`
  records, device sessions, config-sync tokens and unrelated metadata are never
  included. `.env` files are not read.
- **Encryption:** the sync passphrase (at least 12 characters) is stretched with
  scrypt (`N=32768`, `r=8`, `p=1`, random salt) and used for AES-256-GCM. Only
  the encrypted envelope is uploaded, to the reserved `.config-sync/keys.json`
  path in the same space. The server never receives the passphrase or plaintext.
  The derived unlock material stays only in
  `~/.config/config-sync/key-material.json` (mode `0600`), never in configuration
  and never in the sync tree. The passphrase itself is not stored.
- **First use and another machine:** enter the passphrase in the configuration
  area and press **保存**. On the first machine this sets the passphrase for the
  new bundle; pull or push uploads it. On another machine paired to the same
  space, enter the same passphrase, save, then pull. On first setup the plugin
  asks for the passphrase twice. A wrong passphrase for an existing bundle is
  refused before anything is written. If this machine's saved unlock material no
  longer matches the server bundle (for example after another machine changed
  the passphrase), the page reports that instead of staying on a loading state;
  enter the current passphrase and save to replace the stale material.
- **Merge and conflicts:** changes are merged three ways per entry using only
  hashes of the last exchanged values, so local state does not hold a second
  plaintext copy. Independent adds, updates and deletions combine; a conflict
  stops unless the run uses `prefer-local` or `prefer-remote`. **Forget local
  unlock material** removes only this machine's derived material, not keys on
  this machine or the server.
- **Files and backups:** local writes go through the DSH credentials service
  when available, otherwise through an atomic owner-only update of
  `.credentials.yaml` that preserves comments and unrelated grant records. A
  pull or push that changes local keys first backs up `.credentials.yaml` under
  `~/.config/config-sync/backups/keys/<space>-<server>/<timestamp>/`. Normal
  config sync treats `.config-sync/keys.json` as passthrough in both directions,
  so it never overwrites or applies the ciphertext as a profile file.
- **Limits:** there is no passphrase rotation in this version; forgetting the
  passphrase makes the server ciphertext unrecoverable, although the local DSH
  keys remain readable. Use a fresh space or reset through your DSH credential
  store if the passphrase is lost.

Pull and push apply the synced plugin manifest on this machine: missing plugins
are installed, plain upgrades are applied, and declared `enabled` selection
changes are made. Package install scripts may therefore run during a sync; if
the package manager requires explicit build-script approval, the page pauses and
offers **Allow and retry**. Because `cordis.patch.yml` rows name bundles that
must exist locally, machines with very different bundle sets can also use
different spaces, such as `dsh/desktop-<host>`.

### Install missing plugins and manage selection

Put `plugins.json` in the profile root and sync it like any other setting:

```json
{
  "version": 1,
  "plugins": [
    { "name": "dsh-context", "version": "0.94.1" },
    { "name": "@deepseek-ai/dsh-client-ui-connectors", "enabled": true }
  ]
}
```

`name` is required; `version` pins `name@version`; `spec` installs an explicit
package spec such as a Git URL; `enabled` declares the bundle
selection. Every entry applies to every machine, and a package name must be
unique in the manifest: a second entry with the same name is rejected as a
duplicate. The old `hosts` field is no longer supported and is dropped when the
manifest is parsed.
A `link:` spec is local-only: it may stay in this profile's `package.json`,
but it is not manifest data and is refused by both push and pull.

`enabled: true` selects the bundle after installation, or selects an
installation-provided bundle that is not a profile dependency yet.
`enabled: false` leaves the bundle unselected; a pinned entry is still installed
and stays switched off, while a versionless installation-provided bundle is
simply not selected. Installation and selection are independent: every entry
with a `version` or `spec` is installed whether or not it is enabled, and
`enabled` only decides whether its bundle layer is selected. Omit `enabled` to
leave the selection exactly as it is on this machine. Selection changes go
through `pluginManager.setBundleEnabled`, the same call as the switch on the
Plugins page, so the profile `package.json` is updated by the Host.

A **push** writes the manifest from this machine's current selection and the
dependency recorded in this profile's `package.json`: a plain version becomes
`version`, and a non-plain install spec becomes `spec`; a local `link:`
dependency is left out of the manifest instead. An installed but switched-off
entry stays with `enabled: false`, and so does a versionless
installation-provided bundle that is not selected. A pinned entry whose package
this profile no longer depends on is dropped when its bundle is switched off;
keeping that stale pin would reinstall the package on the next apply. Pins for
packages not declared locally are kept only while their bundle is still
selected. Selected bundles missing from the manifest are appended (except local
links), and the three core bundles are skipped. Because a push rewrites the
shared manifest, the other machine follows the change on its next apply.

This also covers plugins installed from the Plugins market: once a market
install declares `dsh.bundle`, it behaves like any other bundle, so `enabled`
selects or removes its layer. A package that declares no bundle cannot be
selected, a market install pinned to a Git source needs `spec`
rather than `version`, and an install from the manifest still resolves the
package from the registry, not from the market UI.
A local link dependency stays only in this profile's `package.json` and is
never written to `plugins.json`.

Older config-sync releases drop `enabled` when they parse `plugins.json`. Update
every machine to that release before sharing an entry that uses it, or the other
machine will treat the entry as a missing plugin.

The plugin page's single sync card lists the difference between the local
manifest implied by this machine and the server's copy, including entries that
are only on one side or that change the pin or `enabled` selection. **Pull now**
overwrites local synced files with the server tree, then applies the downloaded
manifest through the Host plugin manager: missing packages use `installBundle`
(with `enabled: false` when the entry is switched off); third-party upgrades use
`updateBundle`, which checks the registry version and the running DSH, then
removes and reinstalls with rollback. Official bundles cannot use that path,
because it accepts only third-party profile bundles; they are replaced the way
the Plugins page does: `removeBundle`, then `installBundle` of the manifest's
exact version, with the previous version restored when the installation fails.
Selection changes use `setBundleEnabled`. A package whose install scripts need
approval pauses and asks again with **Allow and retry**; the result then says
whether a restart is required. This is the same manager and the same profile a
plugin-source install uses, so the plugin remains a normal profile dependency
the plugin page can still update or remove. A version below the declared pin, or
a non-exact declaration such as a range, is reported as drift and is never
changed automatically. `config_sync` action `plugins` exposes the local plan
comparison without applying anything.

An entry the compatibility gate rejects is reported with its `engines.dsh`
requirement and the running DSH version; nothing is installed, and the panel
suggests updating the plugin or granting an explicit version exemption.

### Restore a fresh profile

A new machine is restored in this order; the sync plugin cannot install itself.

1. Install the same DSH release, so the bundles that ship with the installation
   exist and the manifest's versionless entries resolve.
2. Install `@suirenx/dsh-config-sync` on the new machine with the Git install
   above and pair it.
3. On the plugin page press **Pull now**: it overwrites local synced files with
   the server tree, so `cordis.patch.yml` and `plugins.json` arrive and the manifest is applied. It installs the pinned packages
   (switched-off ones included, and they stay unselected), enables the declared
   bundles, and disables the ones the manifest turns off.
4. Restart DSH so the patch rows and the new bundles load, then sign in to the
   account providers again: the DeepSeek account and Notion OAuth both keep
   their grant on the machine, not in the synced files.
5. If API-key sync is enabled, enter the same sync passphrase in the
   configuration area and save, then pull. This restores stored refs and
   `api-key` records; OAuth sign-ins still stay per-machine and may need to be
   repeated.

What a manifest cannot carry:

- OAuth grants and device sessions (ordinary config sync never reads
  `.credentials.yaml`; only the explicit encrypted API-key sync handles stored
  refs and `api-key` records);
- browser-local display preferences and workspaces;
- `~/.dsh/skills` (the skill library is machine state);
- local directory links (`link:` install specs); keep those in the profile's
  `package.json` and install the plugin locally instead;
- read-only bundles marked `management-required` (for example
  `@deepseek-ai/dsh-cua-mcp`) cannot be selected through a manifest.

Selection travels through `enabled`, but a selected bundle can still fail to
start for its own reasons, such as a missing credential or an incompatible
runtime.

## Pair this machine

Pairing is a one-time exchange; the token is never configuration. The preferred
path is the plugin's configuration page: on the SuirenX Web console open
`#configsync`, view the space, generate a pairing code, then paste it into the
plugin page and press **配对**.

For headless machines, with the server's admin token available:

```sh
CONFIG_SYNC_URL=https://sync.example.com CONFIG_SYNC_ADMIN_TOKEN=secret config-sync init --space dsh/desktop
```

Or from the CLI on any other machine:

```sh
config-sync pair 7Q4K-2M9X --server https://sync.example.com
```

The code comes from an already-paired machine: `config-sync pair-issue`, or the
`config_sync` tool with `action: "pair_issue"`. A code is single use and expires
after five minutes.

Tokens land in `~/.config/config-sync/credentials.json` (mode `0600`), and the Host
also stores a `config-sync/<space>` credential record when the credentials service
is loaded. A token is bound to the address that issued it: changing `serverUrl`
requires pairing again, and the old token is never sent anywhere else.

## Use

The tool takes `action` and, for pairing only, a one-time `code`. There is no token
parameter, because tool arguments are recorded in the session log.
The tool actions and CLI use the three-way merge described below. The plugin
page's **Pull now** / **Push now** use directional overwrite instead.

- `status` compares local and server without writing.
- `plugins` compares `plugins.json` with this profile and reports what is missing, without installing.
- `pull` merges and writes, after backing up every file it touches.
- `push` merges and uploads, refusing a literal secret unless `allowSecrets` is set.
- A conflict stops by default and reports the paths. Retry the same action with
  `conflict: keep-both`, `prefer-local` or `prefer-remote` to resolve it once,
  without changing the plugin configuration.
- `pair` / `pair_issue` redeem and mint pairing codes.
- `logout` revokes this device and forgets its token.
- `keys_status` reports whether local API-key sync is unlocked and how many
  local/server entries it sees, without returning values.
- `keys_push` and `keys_pull` merge stored DSH refs and `api-key` records. They
  take no passphrase parameter: unlock first in the plugin page or with the CLI,
  or the action reports `keys-locked`.
- `keys_forget` forgets only this machine's local unlock material.

The plugin's detail page exposes **Pull now** and **Push now** in one sync card
that lists the local/remote file and plugin-manifest differences. On this page
neither direction performs a three-way file merge: **Push now** first writes the
manifest implied by this machine's plugin selection and installed versions,
then overwrites the server tree with local synced files (plaintext secrets are
still refused unless allowed). **Pull now** overwrites local synced files with
the server tree, deleting local-only managed files after backing them up, and
then applies the downloaded manifest. Both buttons use the encrypted key-sync
path described above when a passphrase or unlock material is configured; key
sync keeps its three-way merge and conflict prompt. A schedule of off / every
minute / every hour / every day runs the same push sequence; it is skipped
while another sync is running and logs failures without interrupting DSH. The
schedule is a volatile setting, so changing it takes effect without a restart.
The tool actions and CLI commands remain granular: `pull` / `push` move
configuration files only and keep their three-way merge, `plugins` compares the
manifest, and `keys_push` / `keys_pull` move encrypted API keys.

If a push reports suspected plaintext secrets, the default is to refuse before
anything is uploaded. Prefer replacing the value with a `${var:NAME}` placeholder
or moving it out of the synced file. If the server is trusted and the file must
carry the literal value, enable **Allow detected plaintext secrets** in the
configuration (this also applies to scheduled runs), or use the one-time
**Upload anyway** control after a refusal.

### CLI

```sh
config-sync adapters
config-sync status  --space dsh/desktop --root ~/.dsh/profiles/desktop
config-sync pull    --space dsh/desktop
config-sync push    --policy keep-both
config-sync logout
config-sync keys-status --space dsh/desktop
config-sync keys-unlock --space dsh/desktop
config-sync keys-push   --space dsh/desktop
config-sync keys-pull   --space dsh/desktop
config-sync keys-forget --space dsh/desktop
```

Options: `--server`, `--space`, `--adapter`, `--profile`, `--root`, `--vault`,
`--device`, `--policy`, `--allow-secrets`, `--credentials`, `--json`.
Environment: `CONFIG_SYNC_URL`, `CONFIG_SYNC_SPACE`, `CONFIG_SYNC_ADMIN_TOKEN`,
`CONFIG_SYNC_HOME`, `CONFIG_SYNC_KEY_PASSPHRASE`, `DSH_HOME`. For `keys-unlock`
the passphrase comes from `CONFIG_SYNC_KEY_PASSPHRASE` or standard input; it is
never a command-line flag. `keys-push` and `keys-pull` use the already stored
local unlock material, or unlock first when that environment variable is set.

## Safety

- A pull or push backs up every touched file under
  `~/.config/config-sync/backups/<space>/<timestamp>/` before writing.
- API-key sync backs up `.credentials.yaml` under
  `~/.config/config-sync/backups/keys/<space>-<server>/<timestamp>/` before it
  writes local key changes.
- Writes are temporary file plus rename; a crash leaves the old file.
- Downloads are verified against the tree's SHA-256 before anything is written.
- The tool and CLI file actions stop on a conflict by default; nothing is
  overwritten. The plugin page instead overwrites by direction as described
  above and backs up local files first; its encrypted API-key sync still stops
  on a key conflict and offers local or server.
- `${var:NAME}` placeholders are filled from the environment on write, so machine
  values never leave the machine.
- API-key sync encrypts the selected DSH key subset on the client with a
  passphrase-derived AES-256-GCM key; only ciphertext reaches the server, and the
  reserved ciphertext path is never applied as a profile file by ordinary config sync.

## Limits

- The configuration page is a DSH Web surface, reachable from the Plugins page
  and from a dedicated left-sidebar panel; a headless or ACP profile still uses
  the CLI or the `config_sync` tool.
- The iTerm2 adapter needs macOS and `plutil`.
- The plugin page's Pull now / Push now apply entries that `plugins.json`
  declares: install missing packages, upgrade an exact version below the
  declared pin, and apply an explicit `enabled`. They never downgrade; a
  version above the pin is left alone and reported as drift. Pull overwrites
  local synced files with the server tree; Push writes the local plugin state
  to `plugins.json` and overwrites the server. Installing runs package scripts,
  so the page pauses for build-script approval and retries only after Allow and
  retry. An unresolved key conflict or a refused plaintext secret stops the run
  before the manifest step.
- The plugin is installed and verified in a desktop profile: the tool is
  registered, the plugin page renders its icon/detail document and row
  configuration, and both the pairing route and the authorization flow methods
  committed a grant against a real server.
- `node_modules`, sessions, caches, `.env`, OAuth grants and device credentials
  are never transferred. API keys move only through the encrypted key-sync
  path, which joins the plugin page's unified Pull now / Push now and scheduled
  sync when `syncKeys` is enabled and a sync passphrase or existing unlock
  material is available.
- The manifest proves an entry is installed, not that it is working. Selection
  is managed only when `enabled` is present; without it, enabling stays in the
  plugin page or `plugin_manager`, and every pinned entry is still installed.
- An install waits for the package manager, so the page can look unresponsive for a
  while; the result reports a required restart or build-script approval.
- The sync plugin cannot bootstrap itself from `plugins.json`: install it on a new
  machine first, then let the manifest fill in the rest.

## Develop

```sh
cd tools/dsh-plugins/config-sync
npm install
npm test
```

`test/mock-server.mjs` is a complete reference implementation of the protocol.
