# config-sync protocol v2

The client ships with this repository; any server that implements this page can
sync it. Transport is HTTP(S) with JSON bodies. MCP is not part of the contract:
the plugin runs inside the DSH Host and never needs a model turn.

The official server is part of the SuirenX API
(`services/api/internal/configsync`). It is mounted at `/v2` only when
`CONFIG_SYNC_ADMIN_TOKEN` is set; its superadmin console is the existing Web
page's `#configsync` route. The console is not part of this protocol.

## Conventions

- The base URL is configured per machine, for example `https://sync.example.com` or `http://127.0.0.1:8756`.
- A **space** names one set of files: `<target>/<scope>`, such as `dsh/desktop`, `opencode/global` or `obsidian/vault-a`.
  The server treats it as an opaque key and never interprets the target.
- Every JSON response carries `"protocol": 2`. A client that reads another number must refuse the server.
- Bodies are UTF-8 JSON. Binary content travels as raw bytes on the blob endpoints, never as JSON.
- Auth is `Authorization: Bearer <token>`. Missing or unknown tokens answer `401`; a valid token that may not
  touch that space or that operation answers `403`.

## Trees and revisions

A **tree** is the complete managed state of a space:

```json
{
  "entries": [{ "path": "cordis.patch.yml", "blob": "sha256:...", "size": 1204, "mode": "100644" }],
  "tombstones": ["old-file.json"]
}
```

- `path` is a relative POSIX path. Absolute paths, backslashes, empty segments, `.` and `..` are invalid.
- `blob` is the `sha256:` digest of the exact file bytes the server stores.
- `mode` is `100644` or `100755`; omitted means `100644`.
- `tombstones` lists paths this space has deleted, so a deletion survives a machine that never saw the file.
- The **canonical serialization** is `{"entries":...,"tombstones":...}` with entries sorted by path, unique
  tombstones sorted, and the keys in the order above.
- `revision = "sha256:" + sha256(canonical serialization)`. A revision therefore names its content: two
  machines with the same files always agree on the revision, and a no-op commit is not a new revision.
- The official server keeps the latest 30 revisions of each space. A successful commit prunes older
  revisions in the same transaction and always retains the head; reading a pruned revision answers `404`.
- Blobs are content-addressed and may be shared across spaces. A successful commit or space deletion
  garbage-collects blobs last uploaded more than 30 days ago when no retained revision references them;
  referenced blobs are kept regardless of age. Uploading a blob again (PUT or inline) refreshes its
  30-day retention deadline. The official server also runs this collection at startup and daily, so
  unreferenced blobs expire even when a space receives no new writes.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /v2/spaces | admin | Create a space and return its first device token. |
| GET | /v2/whoami | read | Name the space, scopes and device a token belongs to. |
| GET | /v2/space?space=<id>[&revision=<rev>] | read | Read the head tree, or a stored revision. |
| POST | /v2/commit?space=<id> | write | Publish a tree against a base revision. |
| GET | /v2/blobs/<hex> | read | Download blob bytes. |
| PUT | /v2/blobs/<hex> | write | Upload blob bytes; idempotent. |
| POST | /v2/pairing-codes?space=<id> | write | Mint a one-time pairing code. |
| POST | /v2/pair | none | Redeem a pairing code for a device token. |
| DELETE | /v2/devices/<id> | admin or same device | Revoke one device token. |

### GET /v2/space

```json
{ "protocol": 2, "revision": "sha256:...", "entries": [ ... ], "tombstones": [ ... ] }
```

`404` when the space does not exist or the revision is unknown. A space created through `POST /v2/spaces`
starts at the revision of the empty tree, so its first read is never a 404.

### POST /v2/commit

Request:

```json
{
  "protocol": 2,
  "base": "sha256:...",
  "entries": [ ... ],
  "tombstones": [ ... ],
  "blobs": { "sha256:...": "<base64>" },
  "message": "optional",
  "device": "optional"
}
```

`base` is the revision this commit was computed from. The server compares it with the current head:

- equal: store the tree, answer `200 { "protocol": 2, "revision": "<new>" }`. A tree identical to the head answers
  `200` with the same revision and changes nothing.
- different: answer `409` with the current head tree and change nothing. The client merges and retries.

The server must verify, in this order, before storing anything:

1. Every path is valid (see above), and every `size` is a non-negative integer.
2. Every inline blob decodes to bytes whose `sha256` equals its key.
3. Every entry names a blob the server already holds, and its `size` equals that blob's length.

A refused commit never changes the head. `blobs` may be omitted when every entry already exists server-side;
larger files are uploaded through `PUT /v2/blobs` first.

### Blobs

- `PUT /v2/blobs/<hex>` takes the raw bytes and answers `204`. A body whose hash differs from `<hex>` is `400`.
- `GET /v2/blobs/<hex>` answers the bytes with `application/octet-stream`, or `404`.
- Blobs are content-addressed and may be shared by every space; deleting them is the server's business.

## Authorization

There is no account system. A space is the tenant, and a device token is the credential.

- `POST /v2/spaces` requires an **admin token** configured on the server out of band
  (`CONFIG_SYNC_ADMIN_TOKEN` in the reference implementation). It answers:

  ```json
  { "protocol": 2, "space": "dsh/desktop", "token": "sxs_...", "device_id": "dev_1", "scopes": ["read", "write"] }
  ```

  The token is shown once. A `409` means the space already exists.
- `POST /v2/pairing-codes?space=<id>` requires a `write` token and answers
  `{ "code": "7Q4K-2M9X", "expires_at": "<RFC 3339>" }`. A code is single use, expires within five minutes, and
  is stored only as `sha256(code)`.
- `POST /v2/pair` takes `{ "code": "...", "device": "name" }` and answers the same body as space creation, for a
  token bound to that space. An unknown, expired or already-used code answers `410` with an identical message,
  so a code cannot be probed for existence.
- `DELETE /v2/devices/<id>` revokes one token; an admin token may revoke any device of its deployment.
- Stores must keep only digests of tokens and codes, compare them in constant time, and rate limit `/v2/pair`
  by code digest and by real peer address.
- A token belongs to exactly one space. A token for `dsh/desktop` gets `403` on any other space.

The client binds a stored token to the base URL that issued it and refuses to send it anywhere else; changing
the configured address requires pairing again.

## Errors

| Status | Meaning | Client reaction |
|---|---|---|
| 400 | Malformed body, unsafe path, hash or size mismatch | Report and stop. |
| 401 | Missing or unknown token | Mark the machine unpaired; never retry blindly. |
| 403 | Token valid, wrong space or missing scope | Report the scope problem. |
| 404 | Unknown space, revision or blob | Report; do not create anything implicitly. |
| 409 | Commit base is stale | Merge the returned head and retry once. |
| 410 | Pairing code expired or used | Ask for a new code. |
| 429 | Too many pairing attempts | Wait. |

## What is never transferred

Ordinary tree sync never includes credential stores, session logs, caches, attachments, plugin
`node_modules`, or anything an adapter lists as a secret. Values that differ per machine are written as
placeholders such as `${var:NAME}` before upload and resolved locally on write, so the server never holds them.

The DSH client adds one explicit opt-in exception outside ordinary file sync: an encrypted API-key bundle at
the reserved path `.config-sync/keys.json`. The server stores it as an opaque blob like any other file and
does not interpret it. The client encrypts only stored credential refs and `api-key` records with
AES-256-GCM using a key derived from a local passphrase; OAuth grants, device sessions and provider
passphrases never enter the bundle. Normal config sync treats that path as passthrough in both directions,
so it is never applied as a profile file and is never overwritten by a stale ordinary config push.

## Reference client calls

```sh
TOKEN="$CONFIG_SYNC_TOKEN"
curl -s "https://sync.example.com/v2/space?space=dsh%2Fdesktop" -H "Authorization: Bearer $TOKEN"
curl -s -X POST "https://sync.example.com/v2/commit?space=dsh%2Fdesktop" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" --data @commit.json
```
