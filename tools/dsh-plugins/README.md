# DSH plugins

DSH bundles maintained next to the SuirenX server and apps. Each subdirectory is
one self-contained npm package with `dsh.bundle.patch` in its manifest;
[index.json](index.json) is generated from them.

| Bundle | What it does |
|---|---|
| `config-sync` | Syncs DSH and other apps' configuration with the SuirenX `/v2` server. |

The server side lives in `services/api/internal/configsync`; set
`CONFIG_SYNC_ADMIN_TOKEN` to mount `/v2` and the `#configsync` superadmin page.

## Add a plugin

1. Create `<name>/` with its own `package.json` (`name`, `version`, `dsh.bundle.patch`),
   the patch, `locale/en.json`, `locale/zh.json`, `icon.svg` and `docs/DETAIL.md`.
2. Keep the package self-contained: no dependency on a sibling directory and no
   `workspace:` range, because a Git install reads only this directory. Ship
   plain JavaScript; a package with a `prepare` script needs pnpm's build approval
   on every machine that installs it.
3. Run the tests of that package with `node --test`, then regenerate the index.

## Generate the index

```sh
node tools/dsh-plugins/scripts/build-index.mjs
node tools/dsh-plugins/scripts/build-index.mjs --check   # CI: fail when stale
```

Every version is a Git source pinned to a full commit: a market install reads
`https://github.com/moyin1004/SuirenX.git#<commit>&path:/tools/dsh-plugins/<name>`.
DSH never follows a branch, so the pin must be a commit that exists on the
default branch:

1. merge the bundle change;
2. on the updated default branch, run `node tools/dsh-plugins/scripts/build-index.mjs`
   and commit the regenerated `index.json`.

Do not pin a commit from an unmerged branch: a squash merge rewrites it, and the
install then fails to fetch. `--check` catches a stale index by proving the pinned
commit still holds that manifest and that the bundle has not changed since.

## Install

- From the index: add the index source in Discover. Either a Git source
  (`git+https://github.com/moyin1004/SuirenX.git?path=tools%2Fdsh-plugins%2Findex.json`)
  or the raw JSON file. A private repository needs this machine's Git credentials
  before either form works. Install the bundle from the market; no local checkout
  is needed.
- Directly from Git, using the commit pinned in `index.json`:
  `dsh plugin --profile <name> add 'git+https://github.com/moyin1004/SuirenX.git#<commit>&path:/tools/dsh-plugins/<name>'`.
  DSH installs the package into the profile's own `node_modules`.
- For plugin development from a checkout only: **Plugins -> Add plugin**, with an
  absolute path to the bundle directory, or `link:/absolute/path` via the CLI.
  Such a link is local and breaks when the checkout moves; it must never enter
  `plugins.json` or a synced manifest.
- Publishing to npm later keeps every entry valid: the index format allows a
  registry source per version instead of a commit.

## Constraints worth remembering

- A Git-sourced bundle is installed from its directory as an ordinary package, so
  it must build and resolve without the rest of the repository.
- The index entry's `name` and `version` must equal the package manifest at that
  path, or the install is rolled back as an unexpected package.
- A Git index cannot use a relative icon; use an absolute URL or a data URL.
