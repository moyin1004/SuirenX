# SuirenX Agent Guide

These instructions apply to the entire repository.

## Product direction

SuirenX is a personal toolbox. The first vertical slice is native Android asset
tracking: record an asset, show its status, calculate held days, and calculate
cost per day. Android and iOS remain native applications. The server starts in
Go and may move performance-sensitive components to C++ behind stable API and
repository boundaries.

## Architecture invariants

- Keep this repository a monorepo until release cadence, permissions, or team
  ownership make a split necessary.
- Treat `api/proto` as the language-neutral public API contract. Do not expose
  GORM records or Android DTOs across that boundary.
- The public mobile transport is HTTP + JSON described by Protobuf IDL. Do not
  silently change it to gRPC or binary Protobuf.
- HTTP JSON uses snake_case, numeric integer cents, string statuses
  (`ACTIVE` / `RETIRED`), explicit zero values, and empty arrays. Do not switch
  to canonical protojson encoding. Regenerate Hertz code with
  `services/api/scripts/generate.sh`; do not hand-edit generated models/routes.
- Keep the Go server a modular monolith: transport -> service -> repository.
- Business services depend on repository interfaces, never directly on GORM.
- Keep Android dependencies flowing inward: app -> feature -> domain/model;
  data implements domain interfaces. Domain and model modules must not import
  `android.*`.
- Use Hilt for Android dependency injection, Retrofit for HTTP, `StateFlow` for
  screen state, and stateless Compose UI below route-level composables.

## Repository map

- `apps/android/app`: Android entry point and application wiring.
- `apps/android/feature/assets`: asset UI and ViewModel.
- `apps/android/core/model`: pure Kotlin domain values.
- `apps/android/core/domain`: repository interfaces and use cases.
- `apps/android/core/data`: Retrofit DTOs, mappings, and repository adapters.
- `apps/android/core/ui`: shared Compose theme and UI primitives.
- `apps/ios/App`: universal SwiftUI iPhone/iPad application and Keychain/background wiring.
- `apps/ios/Sources/SuirenCore`: Swift domain models, SQLite, backups, HTTP JSON and sync coordinator.
- `apps/ios/Tests` / `apps/ios/UITests`: host core tests and isolated iPhone/iPad UI acceptance.
- `api/proto`: Protobuf API definitions used by every client/server language.
- `services/api`: Hertz API, domain services, GORM repository, and SQLite; the
  generic `/v2` config-sync protocol and its superadmin console live under
  `internal/configsync` and are enabled by `CONFIG_SYNC_ADMIN_TOKEN`.
- `build-logic`: Gradle convention plugins. Prefer changing shared Android
  configuration here instead of copying it into module build files.
- `docs`: architecture notes and the project task list.

## Data rules

- Asset visuals use built-in icons identified by stable `icon_key` strings.
  Render icon-library objects only in UI modules; do not add image upload/storage.
- Store money as integer cents (`int64`/`Long`), never floating point.
- Exchange date-only values as `YYYY-MM-DD` and timestamps as RFC 3339.
- An active asset's held days include both its purchase day and today.
- Retirement uses `retired_date` (`YYYY-MM-DD`, empty for active assets); held
  days include the retirement day. Retirement dates must be between purchase
  day and today. Reactivation clears the date and resumes counting from purchase.
- Keep SQLite-specific behavior in the database/migration infrastructure and
  GORM repository, outside business services.
- `001_init.sql` is the immutable server baseline. After the first production
  release, use immutable, append-only numbered migrations and include upgrade
  and rollback tests before adding further migrations. Never call GORM
  `AutoMigrate`. Keep checksum validation and transactional rollback. Never
  automatically delete or rewrite an existing database to bypass a baseline
  mismatch; back up/export data before explicitly rebuilding it. Before a
  product version's first deployment, consolidate its schema changes into one
  numbered SQL migration file; after deployment, never edit that file. Use an
  existing key/value settings table for runtime switches when no schema change
  is needed.
- Archive is reversible and independent of lifecycle status. Archived assets
  are excluded from default lists and totals, remain readable, and must be
  restored before editing, except the optional sale price which may be set,
  changed or cleared while archived. Store it as nullable integer cents, preserve
  it on restore, and show it on asset cards only when present (including zero).
  Sale price does not alter purchase totals or daily cost. Never auto-delete archived records.
- Runtime databases under `services/api/data` are local artifacts and must not
  be committed.
- Android assets and expiry items always use the local Room database as the
  sole source of truth. The persisted legacy `StorageMode` controls only whether
  background synchronization is enabled; changing it never changes the UI data
  source. Every write/delete and its sync journal entry commit in one transaction.
- The server exposes authentication, incremental synchronization and health
  endpoints only, not asset/expiry CRUD. Use `m5/v1/m5.proto` to generate routes.
- Sync batches and idempotency keys are durable before HTTP; retries reuse the
  identical batch. Never hold a Room transaction across network I/O. Acknowledging
  an older revision must not overwrite a newer local edit. Conflicts pause only
  the affected record and preserve both versions until explicit resolution.
- A local dataset may synchronize to a different server/account after the user
  signs in and explicitly enables sync. Do not block on a previous target binding.
  Before changing targets, back up local data and old sync recovery metadata,
  then transactionally reset target-specific versions, cursors, batches and
  conflict state. Retain local records and tombstones; same-ID differences use
  explicit conflict resolution. Saving/selecting a server or logging in alone
  never starts uploading. Legacy cache enrollment remains account-scoped.
- Account and server-address settings are independent. The app has at most one
  signed-in account; its credential remains bound to the normalized server URL
  that issued it and is never sent to a different address. Changing, selecting,
  or removing a saved address must not silently clear account credentials.
  Adding or changing an address requires a successful health probe of that exact
  address. Health probes never send credentials, save settings, or enable sync;
  success means reachability only. If sync authentication fails or the account
  is absent on the selected server, tell the user to explicitly log out before
  signing in again; do not silently switch or clear accounts.
- Expiry item location is optional on both Android and the sync API; never invent
  placeholder business values to satisfy mismatched server validation.
- Deletion is explicit and separate from archive: remove the visible local row,
  retain a sync tombstone, and never garbage-collect tombstones without a device
  acknowledgement or full-resync protocol. Archive remains reversible.
- Local JSON backups are versioned, target the local Room database only,
  include archived records and expiry items, exclude credentials, and restore
  through validation plus an automatic pre-restore backup.
- Android platform backups must exclude authentication credentials from cloud
  backup and device transfer. Keep both the legacy `fullBackupContent` and the
  Android 12+ `dataExtractionRules` exclusion for the `auth.xml` preferences
  file; retain the other app data backup behavior.

## Android rules

- Add dependencies and plugin versions to `gradle/libs.versions.toml`.
- Put shared Gradle configuration in `build-logic/convention`.
- Composable state flows down and events flow up. Public reusable composables
  take `modifier: Modifier = Modifier` as their first optional parameter.
- Collect `StateFlow` with `collectAsStateWithLifecycle()`.
- Launch ViewModel work in `viewModelScope`; rethrow `CancellationException`.
- Remote DTOs must be mapped into `core:model` types in the data layer.
- Cleartext HTTP is permitted only in the Debug manifest for local development.
- Room schema changes require explicit migrations; never reset an installed
  database as an upgrade strategy. See docs/data-sync.md for synchronization rules.

AGP 9 built-in Kotlin is enabled. Android annotation processors use KSP; keep
Hilt and Room processors on KSP when adding or updating generated Android code.
Pure Kotlin/JVM modules continue to use the Kotlin JVM plugin. Check processor
support before adding another annotation-processing dependency.

## iOS rules

- Keep `apps/ios/App` native SwiftUI and `apps/ios/Sources/SuirenCore` independent of SwiftUI/UIKit. Support iPhone and iPad from one universal target (iOS 17+), including rotation, split-screen widths and Dynamic Type.
- The iOS local SQLite database is the sole business source of truth. Serialize access through `LocalStore`; business mutations and journal entries, frozen batches and response acknowledgements each commit atomically. Never hold a database transaction across HTTP.
- Persist credentials only in a non-synchronizing Keychain item with `AfterFirstUnlockThisDeviceOnly`; never put tokens in settings, logs or backups. Preserve issuer URL binding, explicit sync enrollment, tombstones and conflict snapshots as on Android.
- Use Android-compatible local JSON backup v1. Validate before restore and create an automatic safety backup before replacing business records or resetting target-specific sync metadata. Never reset an installed database to handle an upgrade.
- Treat iOS background intervals as requested timing, not guaranteed schedules. Manual sync remains available. Run Swift core tests and build the universal Xcode target; actual iPhone/iPad UI evidence is separate from compilation.

## Go rules

- Run `gofmt` on changed Go packages.
- Wrap infrastructure errors with operation context.
- Validate input in the service layer so behavior is shared by all transports.
- Keep login, register and other unauthenticated endpoints rate limited in the
  service layer, keyed by the requested account name and the real peer address,
  through the shared keyed token bucket in `internal/ratelimit`
  (`golang.org/x/time/rate`) instead of a second bespoke counter. Charge the
  budget before verification or lookup so rejected attempts cost exactly as much
  as successful ones, and keep a peer dimension on every unauthenticated
  endpoint whose other key the caller chooses (an API token hash, for example),
  because that key alone hands out a fresh budget per guess. Never derive a
  limit key from client-controlled headers such as `X-Forwarded-For`: hertz
  trusts every peer for those headers by default. Retain only fixed-size
  digests of caller-controlled limiter keys so oversized rejected inputs
  cannot amplify cache memory.
- Logout, account disabling and password rotation never revoke an issued JWT;
  tokens stay valid for their 30-day TTL, and only rotating
  `SUIRENX_JWT_SECRET` invalidates them. Say so in the Web UI and
  `docs/web-deployment.md` instead of implying that disabling ends access.
- Bounds are shared values: configuration content is capped by
  `domain.MaxConfigContentBytes` (10 MiB) and the HTTP request body by
  `httpMaxRequestBodySize` (six times the content cap plus 2 MiB, currently
  62 MiB) in the transport to allow worst-case JSON string escaping. Keep
  decoded content validation in the service and the derived wire cap aligned.
- Keep derived values such as held days and daily cost in the service layer.
- Keep config-sync generic: the server treats a space as an opaque tenant and
  never learns which application owns it. Mount `/v2` and its superadmin console
  only when `CONFIG_SYNC_ADMIN_TOKEN` is set; device tokens and pairing codes are
  stored as digests, an admin token is separate from JWT sessions, and the Web
  console must never expose token hashes or a token after its one-time display.
- Add service unit tests for business rules and transport integration tests for
  each new endpoint.

## Localization rules

- Android, iOS/iPadOS and Web maintain their own native language resources with
  stable semantic keys. Keep Simplified Chinese and English complete, including
  errors, accessibility labels, icon names and plural forms. Do not translate
  rendered DOM text or introduce a shared translation runtime across platforms.
- Language is a device/browser display preference, separate from accounts,
  business backups and synchronization. Use Android's app-language APIs with
  low-version compatibility and iOS's system App language settings. Follow the
  full preference list; preserve Chinese script distinctions and fall back to
  Simplified Chinese when no supported language matches.
- Translate display copy only. User names, notes, tags, locations and config
  bodies remain verbatim; API keys/enums, backup fields and date wire formats
  remain stable. Currency stays CNY and money remains integer cents regardless
  of display language. Date-only formatting must not shift calendar days.
- Propagate stable error identities and parameters to the presentation layer;
  do not compare translated messages or display arbitrary server prose, file
  paths or exception diagnostics. Unknown failures use localized generic copy
  and a bounded diagnostic code when available.
- Language changes and native Activity recreation must preserve navigation,
  filters and in-memory form drafts. Never persist password drafts in saved
  instance state or backups. Test both languages and use stable accessibility
  identifiers for navigation where appropriate.

## Verification

Run the relevant commands before handing off changes:

```shell
go test ./...
python3 scripts/check_android_localizations.py
cd services/api && go test ./...
protoc -I api/proto -I "$(go env GOPATH)/pkg/mod/github.com/cloudwego/hertz/cmd/hz@v0.9.7/protobuf/api" \
  --descriptor_set_out=/tmp/suirenx-api.pb api/proto/suirenx/asset/v1/asset.proto
./gradlew :apps:android:app:assembleDebug
swift test --package-path apps/ios
xcodebuild -project apps/ios/SuirenX.xcodeproj -scheme SuirenX \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
git diff --check
```

If the locally installed `hz` version changes, update the Protobuf include path
in the verification command instead of vendoring files from a module cache.

## Design and implementation consistency

- Use the current OpenDesign UI artifact as the reference for application UI.
- If the design differs from real data, domain rules, available capabilities,
  or required interaction states, update the OpenDesign artifact first. Only
  then implement the corresponding app/UI changes; never silently diverge in
  code or substitute fabricated fields, counts, timestamps, or status values.
- Keep the updated design and application consistent. If OpenDesign is blocked,
  record the discrepancy and leave dependent UI work pending; continue unrelated
  authorized work. Do not add an approval step unless the user requested one.

## Change discipline

- Android/iOS/Web share the product version in root `version.xcconfig`.
  The root Go metadata module embeds this file; the API module uses its local
  replacement, so server source archives must retain the repository root metadata
  files as well as `services/api`. Web renders the compiled product version;
  never maintain a separate version literal in JavaScript. Use
  `scripts/package.py` for numbered local packages and the existing GitHub
  release workflow for distribution numbers. Ordinary IDE builds do not consume
  numbers. Freeze package identity before compilation; never distribute a dirty
  release or reuse a tag for different source. Development About screens show
  commit/time metadata; release About screens show only version/build.
- Preserve user changes and avoid broad formatting-only rewrites.
- Do not commit secrets, signing keys, `local.properties`, generated build
  output, APKs, or local SQLite files.
- Do not create documentation files casually. Prefer updating an existing
  document in the appropriate location. Keep machine-specific or other
  uncommitted operational notes in an ignored local document (for example,
  `DEPLOYMENT.local.md`) instead of adding them to the repository.
- Update `docs/TODO.md` when completing or introducing meaningful work. Keep it
  focused on unfinished work by release. Product requirements belong in
  `docs/prd`; completed execution evidence and decisions worth revisiting belong
  in `docs/history`. Keep active architecture and operational rules outside history.
- Update this file when an architectural decision becomes a repository-wide
  invariant.
