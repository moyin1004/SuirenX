# Config sync

Synchronizes this machine's configuration with a server that implements the
config-sync protocol, keeping a backup of every file it writes.

The tool exposes `status`, `pull`, `push`, `plugins`, `pair`, `pair_issue`, `logout` and the
opt-in `keys_status` / `keys_push` / `keys_pull` / `keys_forget` actions; the same engine runs as a
`config-sync` command outside DSH. In the Web and Desktop clients the page is also a
left-sidebar panel, so sync, pairing and the plugin manifest stay one click away.

For DSH it syncs the profile's settings file `cordis.patch.yml` and the
machine-neutral plugin list `plugins.json`; the profile's package files are
install state and are left alone on both sides. The plugin page lists entries
that `plugins.json` declares but this machine lacks and installs them only when
you confirm.

`plugins.json` cannot carry machine-local `link:` specs. A local link stays in
the profile's `package.json`; capture omits it, both push and pull refuse a
manifest containing one, and the plugin page warns about such entries with a
one-click way to remove them.

Ordinary file sync never transfers the credential store, sessions, caches or `node_modules`,
never takes a token as an argument, and refuses to upload a file that looks like it
contains a literal secret unless you opt in. API-key sync is a separate, default-off
DSH capability: it encrypts stored refs and `api-key` records on this machine with a
passphrase-derived key, uploads only ciphertext to `.config-sync/keys.json`, and leaves
OAuth grants and device sessions out. Passphrases never enter tool arguments or
configuration; the reserved ciphertext file is passthrough for normal config sync.

Built-in adapters cover DSH profiles, opencode, Obsidian vaults and iTerm2
settings. A conflicting change on both sides stops the operation instead of
picking a winner: the tool and plugin page report the affected paths, then offer
keep both, use local, or use server for that one run.
