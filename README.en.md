# SuirenX

[简体中文](README.md) | English

SuirenX is a local-first personal asset tracker: the native Android and iOS/iPadOS apps keep assets and supplies on device and manage held days, daily cost, optional sale prices and expiry dates, with local JSON backup/restore and a Chinese/English UI. The Go server provides accounts, optional multi-device incremental sync, generic config sync at `/v2`, a superadmin Web console, plus a DSH config-sync plugin and an encrypted backup tool.

The latest release is [v0.1.5](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.5) (source and signed Android APK), with earlier releases [v0.1.4](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.4), [v0.1.3](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.3), and [v0.1.2](https://github.com/moyin1004/SuirenX/releases/tag/v0.1.2). Android stores assets and expiry items in local Room for offline use and JSON backup/restore; iOS/iPadOS uses SwiftUI with local SQLite; the Go/Hertz service provides accounts, optional incremental sync, generic config sync at `/v2`, and a superadmin Web console.

v0.1.5 counts only active, unarchived assets on the home page, makes the asset page totals (amount, count, and average daily cost) follow the current group with tag and search filters, and adds per-tool usage modes in Settings: "Home card", "Tools only", and "Disabled". It also adds the DSH config-sync plugin and the server-side `/v2` protocol, including opt-in end-to-end encrypted API-key sync. v0.1.4 added Simplified Chinese and English to Android, iOS/iPadOS, and Web, with device/browser-local language preferences and improved accessibility text layouts and error messages. Release records, data-preserving upgrades, and matching server deployments are in the [execution log](docs/history/roadmap-execution.md); remaining acceptance work and expiry reminders are in [TODO](docs/TODO.md).

## Tech stack

- Android: Kotlin, Jetpack Compose, Hilt, Retrofit, Room (local assets and expiry items)
- iOS / iPadOS: SwiftUI (iOS 17+), Swift Concurrency, SQLite, Keychain; Chinese/English and accessibility text-size simulator acceptance is complete; physical-device and release boundaries are tracked in TODO
- API: Go, Hertz, Protobuf IDL
- Database: SQLite, GORM
- Build: Gradle 9.6, Version Catalog, Convention Plugins
- Web: native HTML/CSS/JavaScript embedded in Go; PostgreSQL and C++ modules remain under evaluation
- Config sync: Go server `/v2` protocol plus the DSH plugin and CLI in `tools/dsh-plugins/config-sync` (Node.js 20+)
- Server backup: `suirenx-backup` (SQLite snapshot packed into a WinZip AES-256 encrypted zip)

The Proto files describe an HTTP + JSON API contract; they do not require gRPC or binary Protobuf. This keeps the mobile contract stable if Go modules are later replaced with C++.

## Repository layout

```text
.
├── api/proto/                       Protobuf API contracts
├── apps/android/
│   ├── app/                         Android entry point and application wiring
│   ├── core/model/                  Pure Kotlin domain models
│   ├── core/domain/                 Repository interfaces and use cases
│   ├── core/data/                   Retrofit, DTOs, and repository implementations
│   ├── core/ui/                     Compose theme and shared UI
│   ├── feature/assets/              Asset list and add/edit forms
│   ├── feature/tools/               Tools entry
│   ├── feature/expiry/              Expiry item management
│   └── feature/settings/            Account, sync, server, and tool settings
├── build-logic/convention/          Gradle convention plugins
├── apps/ios/                        Universal SwiftUI iPhone/iPad project and independently testable Swift core
├── docs/                            Architecture notes and task list
├── tools/dsh-plugins/config-sync/   DSH config-sync plugin, CLI, protocol, and tests
└── services/api/                    Hertz + GORM + SQLite service (including /v2 config sync and suirenx-backup)
```

The documentation entry point is [docs](docs/README.md); the [v0.1.0 scope](docs/prd/v0.1.0.md), [release readiness](docs/release-readiness.md), and [current TODO](docs/TODO.md) cover requirements, release steps, and remaining work. Repository documentation under `docs/` is maintained in Simplified Chinese.

## Requirements

- macOS on Apple Silicon
- Android Studio 2026.1 or a compatible version
- Android CLI (the `android` command, for SDK and emulator management and app install/run)
- Android SDK Platform 37, Build Tools 36, Platform Tools
- JDK bundled with Android Studio
- iOS development: Xcode 16+ and the matching iOS Simulator runtimes; physical-device runs require your own signing setup
- Go 1.25+
- `hz` 0.9.7 (fixed code-generation version)
- `protoc`
- Node.js 20+ (config-sync plugin, CLI, and plugin tests)

Gradle, the Android Gradle Plugin, and app dependencies are managed by the project wrapper; you do not need to install Gradle with Homebrew.

## Start the backend

```shell
cd services/api
export SUIRENX_JWT_SECRET='replace-with-at-least-32-random-bytes'
export CONFIG_SYNC_ADMIN_TOKEN='replace-with-at-least-16-random-bytes'
go run ./cmd/server
```

The default listen address is `http://localhost:8888`. `SUIRENX_JWT_SECRET` is the HS256 signing key for the account API and must be at least 32 bytes. The first start creates `services/api/data/suirenx.db`; it does not create ownerless demo assets, and this directory is not committed to Git. Production must inject secrets from the deployment platform's secret store and use a separate key for each environment.

With `CONFIG_SYNC_ADMIN_TOKEN` set, the same process also serves the generic config-sync protocol at `/v2` and the superadmin Web console at `#configsync`; without it those routes are not registered, and tokens shorter than 16 bytes are rejected at startup. The console can create or delete spaces, view, download, or delete head files, view revision history, revoke or delete devices, and generate one-time pairing codes. Client setup and sync behavior are documented in the [config-sync plugin](tools/dsh-plugins/config-sync/README.md) and [PROTOCOL.md](tools/dsh-plugins/config-sync/PROTOCOL.md). Server-side encrypted backups are covered in [the backup tool](docs/web-deployment.md#加密备份工具suirenx-backup).

Check health:

```shell
curl --fail http://localhost:8888/healthz
```

Assets and expiry items are created, edited, and deleted locally on Android. The server only handles accounts and cross-device sync; see [data and sync](docs/data-sync.md).

## Database upgrades

The API runs built-in numbered SQL migrations at startup and records them in `schema_migrations`; the current set is the `001_init.sql` baseline plus `002_web_admin.sql`, `003_asset_sale_price.sql`, and `004_config_sync.sql`. `001_init.sql` and deployed migrations are immutable; schema changes must append a new numbered SQL file with upgrade and rollback tests. A migration checksum failure stops startup and never automatically rebuilds an old database; back up or export first and handle it explicitly. Prefer the existing settings table for runtime switches. See [migration and recovery notes](docs/database-migrations.md).

## Run Android

1. Open the repository root in Android Studio.
2. Wait for Gradle Sync to finish.
3. Start the Go API in a terminal.
4. Select the `app` configuration and an Android device, then click Run.

The emulator reaches the API on the Mac at `http://10.0.2.2:8888/`.

Tap `+` in the lower-right corner to enter an asset name, purchase amount (CNY, at most two decimal places), and purchase date. Saving returns to the asset list; saves do not wait for the network, and a failed sync can be retried separately.

First launch uses local Room directly and needs no server. Settings can optionally enable sync, configure an account and address, and choose sync after each change or scheduled sync; manual sync is always available. Background failures keep local data and pending batches. Backup/restore always covers the full local dataset and automatically backs up before restoring.

The home page counts only active, unarchived assets; the asset page's amount, count, and average daily cost follow the current group, tag, and search filters. Settings → Tool settings lets you choose "Home card", "Tools only", or "Disabled" per tool; disabling only hides the entry and keeps business records, sync metadata, and backups.

The emulator reaches the development server at `http://10.0.2.2:8888/`; cleartext HTTP is enabled only in Debug. Before the first sync the app backs up and tidies the current account's legacy cache; changing accounts never uploads an already-bound dataset. See [TODO](docs/TODO.md) for real multi-device acceptance scope.

Build a debug APK directly:

```shell
./gradlew :apps:android:app:assembleDebug
```

The output is at `apps/android/app/build/outputs/apk/debug/app-debug.apk`.

## Run iPhone / iPad

Open `apps/ios/SuirenX.xcodeproj` in Xcode with an iOS SDK, then select the `SuirenX` scheme and an iPhone or iPad simulator. Deploying to a physical device requires a maintainer to choose their own signing Team; the repository contains no certificates or provisioning profiles. The minimum OS is iOS / iPadOS 17, supporting iPad portrait/landscape, split view, and wide-screen sidebars; narrow windows use bottom navigation.

```shell
swift test --package-path apps/ios
xcodebuild -project apps/ios/SuirenX.xcodeproj -scheme SuirenX \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

Core tests skip live HTTP cases by default. To verify them, start a local Go server with a separate temporary database, then set `SUIRENX_IOS_TEST_SERVER=http://127.0.0.1:8888/` and run `swift test`. The cases register synthetic accounts and write test records, so never point them at production. UI regression runs through Xcode Test, creates data in a separate directory, and does not overwrite daily-use data. Results and uncovered areas are in [TODO](docs/TODO.md).

Simulator runs use Xcode's default local ad-hoc signing; `Simulator.entitlements` only gives the simulator binary this app's identity for Keychain access and is not used on physical devices. `CODE_SIGNING_ALLOWED=NO` is suitable for compile checks; keep signing when exercising account flows. When running isolated HTTP UI cases from the CLI, pass the test server address through the `TEST_RUNNER_SUIRENX_IOS_TEST_SERVER` environment variable; ordinary UI cases do not need a server.

The real window-resize case on iPadOS 26 requires enabling "Windowed Apps" on a dedicated simulator and explicitly setting `TEST_RUNNER_SUIRENX_IOS_WINDOWING_TESTS=1`; it drags the system window control to check drafts and navigation in narrow windows and is skipped by default so it does not change window state on daily devices. The largest-text-size regression uses the native Command-S save entry on iPad, while normal sizes have a separate touch regression. Reuse runtimes already installed in Xcode. Record unsigned device-target builds, simulator runs, and physical-device acceptance separately.

Data lives in the device SQLite database; account tokens stay only in non-migratable Keychain items. Backups use Android-compatible local JSON v1 and restore business data only; a safety backup is saved before restoring or switching sync targets. iOS background sync timing is decided by the system: the scheduled option is a requested frequency, and a sync-now entry is always available. Debug may use a development HTTP server; Release accepts only HTTPS addresses.

Like Android, the iOS/iPadOS home page counts only active, unarchived assets, and Tool settings offers "Home card", "Tools only", and "Disabled" per tool.

## Current API

After changing the Proto definitions, run `services/api/scripts/generate.sh` from the repository root.
The script uses the fixed `hz` version to update `biz/model`, `biz/router`, and handler skeletons from `m5.proto`, and validates the Proto.
Existing handler business adapters are maintained by developers and preserved by `hz update`; do not hand-edit generated models or routes.
Install the generator with `go install github.com/cloudwego/hertz/cmd/hz@v0.9.7`.

HTTP JSON uses snake_case field names, integer cents, and `ACTIVE` / `RETIRED` string statuses; zero values are kept and an empty asset list returns `[]`. This is not Protobuf canonical JSON encoding.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/healthz` | Health check |
| `POST` | `/api/v1/auth/register` | Register an account and return a bearer token |
| `POST` | `/api/v1/auth/login` | Log in and return a bearer token |
| `POST` | `/api/v1/auth/logout` | Confirm local session end (the JWT is not revoked immediately) |
| `POST` | `/api/v1/sync/assets` | Versioned batch asset/expiry sync and incremental pull |

### API examples

Register and log in share the same request shape. Send passwords only over HTTPS; the server stores hashed credentials. Never write real passwords into shell history or logs.

```http
POST /api/v1/auth/register
Content-Type: application/json

{"username":"alice","password":"a-long-password"}
```

Registration returns `201` on success. Clients should store `access_token` as a bearer token and send it only to the server address that issued it. Logout requires authentication, but the JWT is stateless: logout only confirms local session end and does not invalidate issued tokens immediately; tokens remain accepted until expiry. **Disabling an account (`PATCH /api/v1/admin/accounts/{id}/status`) likewise only blocks future logins and does not revoke issued tokens**; to cut off access immediately after a credential leak, rotate `SUIRENX_JWT_SECRET` on the server and restart so all token signature checks fail.

Registration and login are rate limited in the service layer by both the requested account name and the connection peer address. Over-limit requests return `429` with `code` `too_many_attempts`, and even the correct password is rejected for that window. Limiter keys never come from client-controlled headers such as `X-Forwarded-For`; behind a loopback reverse proxy all requests share one peer budget, which is intended fail-closed behavior. Configuration file bodies are capped at 10 MiB (10485760 bytes), and the HTTP request body cap is derived as six times the content cap plus 2 MiB, currently 62 MiB, to cover worst-case JSON escaping.

Sync requests use stable idempotency keys; clients must persist the entire batch first and reuse exactly the same key and payload on network retries. Here is an empty-batch incremental pull example:

```http
POST /api/v1/sync/assets
Authorization: Bearer <access_token>
Content-Type: application/json

{"cursor":0,"expiry_cursor":0,"idempotency_key":"<stable-unique-key>","changes":[],"expiry_changes":[]}
```

The response contains the applied batch, incremental changes, conflicts, and the next cursors. Asset and expiry CRUD is still managed by local Room on Android; the sync API offers no general remote CRUD. Fields and validation rules follow [`m5.proto`](api/proto/suirenx/m5/v1/m5.proto) and the [data sync notes](docs/data-sync.md).

The server returns `X-Request-ID`; error responses keep a readable `error` string plus a stable `code` and `request_id`, so clients can present errors and maintainers can correlate structured server logs. Server read, write, and idle timeouts default to 10, 30, and 60 seconds; Android normal requests time out after 10 seconds to connect and 30 seconds total, and health probes use a shorter 5/8-second budget.

## Config sync

With `CONFIG_SYNC_ADMIN_TOKEN` set, the same Go process mounts the generic config-sync protocol at `/v2` and exposes a superadmin console at `#configsync` in the existing Web UI. The server treats a space as an opaque tenant, stores only digests of device tokens and one-time pairing codes, and rate limits pairing by code digest and real peer address. See [PROTOCOL.md](tools/dsh-plugins/config-sync/PROTOCOL.md) for endpoints and [the config-sync plugin](tools/dsh-plugins/config-sync/README.md) for installation and client behavior.

- Clients cover DSH, opencode, Obsidian, and iTerm2. The plugin page shows local/remote differences in files and plugin entries before a unified pull, push, manifest apply, or configured key sync. **Push now** first writes `plugins.json` from this machine's plugin state, then overwrites the server with local synced files; **Pull now** overwrites local synced files with the server tree and applies its manifest, backing up local managed files it replaces or deletes. The CLI and `config_sync` tool keep three-way merging and conflict handling.
- `plugins.json` is a machine-neutral plugin manifest: `hosts` is unsupported, local `link:` dependencies are rejected, and `enabled` controls selection independently of installation. The manifest can install missing plugins, upgrade to the declared version, and enable or disable bundles. Sync never writes the profile's `package.json` or lock files.
- Opt-in DSH API-key sync is off by default and covers only `refs` and `kind: api-key` records from the credential store; OAuth grants, device sessions, and `.env` files are never synced. The passphrase is stretched with scrypt and used locally for AES-256-GCM; only ciphertext is uploaded to the reserved `.config-sync/keys.json` path, and ordinary config sync passes that file through untouched.
- The server keeps only the latest 30 revisions per space: a successful commit prunes older revisions in the same transaction (always keeping the head), and reading a pruned revision returns `404`. A successful commit or space deletion garbage-collects blobs older than 30 days that no retained revision references; blobs still referenced or uploaded within 30 days are kept, and re-uploading refreshes the 30-day deadline. The server also runs collection at startup and daily.

## Development conventions

- Store money as integer cents.
- Use `YYYY-MM-DD` for dates and RFC 3339 for timestamps.
- The Android domain layer does not depend on the Android framework.
- The server's business layer does not depend on GORM.
- Change `api/proto` first, then update the server and clients.
- Keep `/v2` config sync generic: the server treats a space as an opaque tenant and adds no application-specific fields.
- The root README defaults to Simplified Chinese (`README.md`); the English version is `README.en.md`. Update both together and keep the language links at the top.
- Do not commit APKs, build directories, local SQLite files, signing files, or `local.properties`.

## Verification

```shell
go test ./...
python3 scripts/check_android_localizations.py
(cd services/api && go test ./... && go vet ./...)
node --test services/api/internal/transport/http/webui/i18n.test.cjs
./gradlew :apps:android:app:assembleDebug
./gradlew :apps:android:feature:assets:testDebugUnitTest :apps:android:feature:expiry:testDebugUnitTest
swift test --package-path apps/ios
xcodebuild -project apps/ios/SuirenX.xcodeproj -scheme SuirenX \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
git diff --check
```

Config-sync plugin tests (install dependencies in the plugin directory first):

```shell
(cd tools/dsh-plugins/config-sync && npm install && npm test)
```

## License

See [LICENSE](LICENSE).

Android 3D asset icons reuse [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji/tree/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc) at the fixed commit `1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`, under the MIT license. The 27 PNGs from the official `assets/<name>/3D/` directories are embedded unchanged in the asset module's `drawable-nodpi` (filenames prefixed with `fluent_`), covering generic items (Package box, the default), computers, phones, headphones, watches, cameras, gaming devices, keyboards, books, houses, and bicycles, plus mouse, printer, TV, microphone, battery, chair, sofa, light bulb, glasses, sneakers, wrench, backpack, suitcase, car, and motorcycle. Tablets use the project's original standalone landscape vector icon `drawable/suiren_tablet.xml`, matching the paths and gradients of the source `assets/suiren/tablet.svg`. The app ships the [copyright and license notice](apps/android/feature/assets/src/main/assets/licenses/FluentEmoji-MIT.txt).

Consumer electronics have another 17 original project vector icons: speaker, monitor, power supply, hard drive, air purifier, robot vacuum, router, charger, power bank, power strip, projector, NAS, mini PC, dock, fan, humidifier, and hair dryer. Android `drawable/suiren_<icon_key>.xml` and the source `assets/suiren/<icon_key>.svg` share paths, strokes, and gradients; together with the tablet that makes 18 original vectors under the project license. The speaker uses a rounded 3D cabinet with two drivers and keeps the stable identifier `speaker`; iOS uses SVGs from the same source. The icon library totals 45 items (27 PNGs + 18 vectors), all available offline, with defaults and existing identifiers kept compatible.
