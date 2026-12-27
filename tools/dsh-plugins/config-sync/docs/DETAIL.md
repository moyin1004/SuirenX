# Config sync

Synchronizes this machine's configuration with a server that implements the
config-sync protocol, keeping a backup of every file it writes.

The tool exposes `status`, `pull`, `push`, `plugins`, `pair`, `pair_issue`, `logout` and the
opt-in `keys_status` / `keys_push` / `keys_pull` / `keys_forget` actions; the same engine runs as a
`config-sync` command outside DSH. In the Web and Desktop clients the page is also a
left-sidebar panel, so sync, pairing and the plugin manifest stay one click away.

For DSH it syncs the profile's settings file `cordis.patch.yml` and the
machine-neutral plugin list `plugins.json`; the profile's package files are
install state and are left alone on both sides. The plugin page's sync card
shows the local/remote differences for those files and for plugin entries.
Push now first writes the manifest implied by this machine's plugin state and
then overwrites the server with local synced files. Pull now overwrites local
synced files with the server tree and applies its manifest (install, upgrade,
enable or disable); local files replaced or removed by a pull are backed up
first.

`plugins.json` cannot carry machine-local `link:` specs. A local link stays in
the profile's `package.json`; the automatic capture on push omits it, and pull
refuses a remote manifest containing one. There is no separate manifest
capture button.

Capture also drops a switched-off pin whose package this profile no longer
depends on. Otherwise a plugin the user uninstalled would still be declared
disabled and be reinstalled on the next apply (and could fail the compatibility
gate). Installed disabled entries and versionless installation-provided bundles
stay as `enabled: false` selection declarations.

Ordinary file sync never transfers the credential store, sessions, caches or `node_modules`,
never takes a token as an argument, and refuses to upload a file that looks like it
contains a literal secret unless you opt in. API-key sync is a default-off DSH
capability: it encrypts stored refs and `api-key` records on this machine with a
passphrase-derived key, uploads only ciphertext to `.config-sync/keys.json`, and leaves
OAuth grants and device sessions out. The sync passphrase is configured in the plugin's
unified configuration area and saved to derive local unlock material; it never enters
tool arguments or configuration. Keys join Pull now / Push now and the schedule only
when syncKeys is enabled and a passphrase or existing unlock material is available.
Without a configured passphrase the rest of the sync runs and keys are skipped. The
reserved ciphertext file is passthrough for normal config sync.

Built-in adapters cover DSH profiles, opencode, Obsidian vaults and iTerm2
settings. The `config_sync` tool and CLI keep three-way merging: a conflicting
change on both sides stops the operation instead of picking a winner, reports
the affected paths, and offers keep both, use local, or use server for that one
run. The plugin page's Pull now / Push now instead overwrite by direction;
API-key sync on that page still uses the key merge and conflict prompt.
