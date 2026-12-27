package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
)

// timeLayout is fixed-width so stored timestamps compare lexicographically.
const timeLayout = "2006-01-02T15:04:05.000000000Z"

func formatTime(value time.Time) string { return value.UTC().Format(timeLayout) }

// SQLiteStore is the SQLite implementation of Store.
type SQLiteStore struct {
	db *sql.DB
}

func NewSQLite(db *sql.DB) *SQLiteStore { return &SQLiteStore{db: db} }

func (s *SQLiteStore) CreateSpace(ctx context.Context, id string, emptyRevision string, emptyTree domain.Tree, device DeviceRecord) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin create space: %w", err)
	}
	defer tx.Rollback()
	now := formatTime(time.Now())
	var exists int
	if err := tx.QueryRowContext(ctx, `SELECT 1 FROM config_spaces WHERE id=?`, id).Scan(&exists); err == nil {
		return ErrExists
	} else if err != sql.ErrNoRows {
		return fmt.Errorf("check space: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO config_spaces(id,created_at) VALUES (?,?)`, id, now); err != nil {
		return fmt.Errorf("insert space: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO config_revisions(space_id,revision,tree_json,created_at) VALUES (?,?,?,?)`,
		id, emptyRevision, string(domain.CanonicalJSON(emptyTree)), now); err != nil {
		return fmt.Errorf("insert empty revision: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO config_space_heads(space_id,revision) VALUES (?,?)`, id, emptyRevision); err != nil {
		return fmt.Errorf("insert space head: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO config_devices(id,space_id,token_hash,name,scopes,created_at) VALUES (?,?,?,?,?,?)`,
		device.ID, id, device.TokenHash, device.Name, strings.Join(device.Scopes, ","), formatTime(device.CreatedAt)); err != nil {
		return fmt.Errorf("insert first device: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit create space: %w", err)
	}
	return nil
}

func (s *SQLiteStore) Head(ctx context.Context, space string) (string, error) {
	var revision string
	err := s.db.QueryRowContext(ctx, `SELECT revision FROM config_space_heads WHERE space_id=?`, space).Scan(&revision)
	if err == sql.ErrNoRows {
		return "", domain.ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("read space head: %w", err)
	}
	return revision, nil
}

func (s *SQLiteStore) Tree(ctx context.Context, space string, revision string) (domain.Tree, error) {
	if revision == "" {
		head, err := s.Head(ctx, space)
		if err != nil {
			return domain.Tree{}, err
		}
		revision = head
	}
	var body string
	err := s.db.QueryRowContext(ctx,
		`SELECT tree_json FROM config_revisions WHERE space_id=? AND revision=?`, space, revision).Scan(&body)
	if err == sql.ErrNoRows {
		return domain.Tree{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.Tree{}, fmt.Errorf("read revision: %w", err)
	}
	var tree domain.Tree
	if err := json.Unmarshal([]byte(body), &tree); err != nil {
		return domain.Tree{}, fmt.Errorf("decode stored revision: %w", err)
	}
	if tree.Entries == nil {
		tree.Entries = []domain.Entry{}
	}
	if tree.Tombstones == nil {
		tree.Tombstones = []string{}
	}
	return tree, nil
}

func (s *SQLiteStore) Commit(ctx context.Context, space, base, revision string, tree domain.Tree, config_blobs map[string][]byte, keepRevisions int, pruneBlobsBefore time.Time) error {
	if keepRevisions < 1 {
		return fmt.Errorf("commit: keep at least one revision")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin commit: %w", err)
	}
	defer tx.Rollback()

	var head string
	if err := tx.QueryRowContext(ctx, `SELECT revision FROM config_space_heads WHERE space_id=?`, space).Scan(&head); err != nil {
		if err == sql.ErrNoRows {
			return domain.ErrNotFound
		}
		return fmt.Errorf("read head for commit: %w", err)
	}
	// Validate the tree before the base check, as the protocol orders it: a
	// stale request with a bad blob is a bad request, and a refusal stores
	// nothing.
	for _, entry := range tree.Entries {
		if data, inline := config_blobs[entry.Blob]; inline {
			if int64(len(data)) != entry.Size {
				return &domain.BlobSizeError{Blob: entry.Blob, Expected: entry.Size, Actual: int64(len(data))}
			}
			continue
		}
		var size int64
		err := tx.QueryRowContext(ctx, `SELECT size FROM config_blobs WHERE hash=?`, entry.Blob).Scan(&size)
		if err == sql.ErrNoRows {
			return &domain.MissingBlobError{Blob: entry.Blob}
		}
		if err != nil {
			return fmt.Errorf("read blob size: %w", err)
		}
		if size != entry.Size {
			return &domain.BlobSizeError{Blob: entry.Blob, Expected: entry.Size, Actual: size}
		}
	}
	if head != base {
		return &domain.StaleError{Head: head}
	}

	now := formatTime(time.Now())
	for id, data := range config_blobs {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO config_blobs(hash,size,data,created_at) VALUES (?,?,?,?) ON CONFLICT(hash) DO UPDATE SET created_at=excluded.created_at`,
			id, int64(len(data)), data, now); err != nil {
			return fmt.Errorf("store inline blob %s: %w", id, err)
		}
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT OR IGNORE INTO config_revisions(space_id,revision,tree_json,created_at) VALUES (?,?,?,?)`,
		space, revision, string(domain.CanonicalJSON(tree)), now); err != nil {
		return fmt.Errorf("store revision: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE config_space_heads SET revision=? WHERE space_id=?`, revision, space); err != nil {
		return fmt.Errorf("advance space head: %w", err)
	}
	// Keep the head explicitly so a backwards clock adjustment cannot prune the
	// revision the space currently points at. Revision pruning does not touch
	// blobs; pruneBlobs below decides whether any expired content is now orphaned.
	if _, err := tx.ExecContext(ctx, `
DELETE FROM config_revisions
WHERE space_id = ? AND revision <> ?
  AND revision NOT IN (
    SELECT revision FROM config_revisions
    WHERE space_id = ? AND revision <> ?
    ORDER BY created_at DESC, revision DESC
    LIMIT ?
  )`, space, revision, space, revision, keepRevisions-1); err != nil {
		return fmt.Errorf("prune old revisions: %w", err)
	}
	if err := pruneBlobs(ctx, tx, pruneBlobsBefore); err != nil {
		return fmt.Errorf("prune blobs after commit: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit revision: %w", err)
	}
	return nil
}

func (s *SQLiteStore) Blob(ctx context.Context, id string) ([]byte, bool, error) {
	var data []byte
	err := s.db.QueryRowContext(ctx, `SELECT data FROM config_blobs WHERE hash=?`, id).Scan(&data)
	if err == sql.ErrNoRows {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, fmt.Errorf("read blob: %w", err)
	}
	return data, true, nil
}

func (s *SQLiteStore) PutBlob(ctx context.Context, id string, data []byte) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO config_blobs(hash,size,data,created_at) VALUES (?,?,?,?) ON CONFLICT(hash) DO UPDATE SET created_at=excluded.created_at`,
		id, int64(len(data)), data, formatTime(time.Now()))
	if err != nil {
		return fmt.Errorf("store blob: %w", err)
	}
	return nil
}

func (s *SQLiteStore) PruneBlobs(ctx context.Context, before time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin blob garbage collection: %w", err)
	}
	defer tx.Rollback()
	if err := pruneBlobs(ctx, tx, before); err != nil {
		return fmt.Errorf("prune blobs: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit blob garbage collection: %w", err)
	}
	return nil
}

func (s *SQLiteStore) CreateDevice(ctx context.Context, device DeviceRecord) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO config_devices(id,space_id,token_hash,name,scopes,created_at) VALUES (?,?,?,?,?,?)`,
		device.ID, device.SpaceID, device.TokenHash, device.Name, strings.Join(device.Scopes, ","), formatTime(device.CreatedAt))
	if err != nil {
		return fmt.Errorf("insert device: %w", err)
	}
	return nil
}

func (s *SQLiteStore) DeviceByTokenHash(ctx context.Context, tokenHash string) (DeviceRecord, error) {
	var device DeviceRecord
	var scopes, createdAt string
	err := s.db.QueryRowContext(ctx,
		`SELECT id,space_id,token_hash,name,scopes,created_at FROM config_devices WHERE token_hash=? AND revoked_at IS NULL`,
		tokenHash).Scan(&device.ID, &device.SpaceID, &device.TokenHash, &device.Name, &scopes, &createdAt)
	if err == sql.ErrNoRows {
		return DeviceRecord{}, domain.ErrNotFound
	}
	if err != nil {
		return DeviceRecord{}, fmt.Errorf("read device: %w", err)
	}
	device.CreatedAt = parseTime(createdAt)
	if scopes != "" {
		device.Scopes = strings.Split(scopes, ",")
	} else {
		device.Scopes = []string{}
	}
	return device, nil
}

func (s *SQLiteStore) RevokeDevice(ctx context.Context, id string, at time.Time) error {
	result, err := s.db.ExecContext(ctx,
		`UPDATE config_devices SET revoked_at=? WHERE id=? AND revoked_at IS NULL`, formatTime(at), id)
	if err != nil {
		return fmt.Errorf("revoke device: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("count revoked device: %w", err)
	}
	if affected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (s *SQLiteStore) DeleteDevice(ctx context.Context, id string) error {
	result, err := s.db.ExecContext(ctx, `DELETE FROM config_devices WHERE id=?`, id)
	if err != nil {
		return fmt.Errorf("delete device: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("count deleted device: %w", err)
	}
	if affected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (s *SQLiteStore) CreatePairingCode(ctx context.Context, code PairingCodeRecord) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO config_pairing_codes(code_hash,space_id,expires_at,used_at,created_at) VALUES (?,?,?,NULL,?)`,
		code.CodeHash, code.SpaceID, formatTime(code.ExpiresAt), formatTime(code.CreatedAt))
	if err != nil {
		return fmt.Errorf("insert pairing code: %w", err)
	}
	return nil
}

func (s *SQLiteStore) RedeemPairingCode(ctx context.Context, codeHash string, now time.Time, device DeviceRecord) (string, bool, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", false, fmt.Errorf("begin pair: %w", err)
	}
	defer tx.Rollback()

	var space string
	var expires string
	err = tx.QueryRowContext(ctx,
		`SELECT space_id,expires_at FROM config_pairing_codes WHERE code_hash=? AND used_at IS NULL`, codeHash).Scan(&space, &expires)
	if err == sql.ErrNoRows {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("read pairing code: %w", err)
	}
	expiresAt := parseTime(expires)
	if expiresAt.IsZero() {
		return "", false, fmt.Errorf("decode pairing expiry: %q", expires)
	}
	if !now.Before(expiresAt) {
		return "", false, nil
	}
	result, err := tx.ExecContext(ctx,
		`UPDATE config_pairing_codes SET used_at=? WHERE code_hash=? AND used_at IS NULL`, formatTime(now), codeHash)
	if err != nil {
		return "", false, fmt.Errorf("consume pairing code: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return "", false, fmt.Errorf("count consumed pairing code: %w", err)
	}
	if affected == 0 {
		return "", false, nil
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO config_devices(id,space_id,token_hash,name,scopes,created_at) VALUES (?,?,?,?,?,?)`,
		device.ID, space, device.TokenHash, device.Name, strings.Join(device.Scopes, ","), formatTime(device.CreatedAt)); err != nil {
		return "", false, fmt.Errorf("insert paired device: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return "", false, fmt.Errorf("commit pair: %w", err)
	}
	return space, true, nil
}

func (s *SQLiteStore) ListSpaces(ctx context.Context) ([]SpaceRecord, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT s.id, s.created_at, h.revision, COALESCE(r.created_at, s.created_at)
FROM config_spaces s
LEFT JOIN config_space_heads h ON h.space_id = s.id
LEFT JOIN config_revisions r ON r.space_id = s.id AND r.revision = h.revision
ORDER BY s.id`)
	if err != nil {
		return nil, fmt.Errorf("list spaces: %w", err)
	}
	defer rows.Close()
	spaces := make([]SpaceRecord, 0)
	for rows.Next() {
		var record SpaceRecord
		var created, updated string
		if err := rows.Scan(&record.ID, &created, &record.Head, &updated); err != nil {
			return nil, fmt.Errorf("decode space: %w", err)
		}
		record.CreatedAt = parseTime(created)
		record.UpdatedAt = parseTime(updated)
		spaces = append(spaces, record)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate spaces: %w", err)
	}
	return spaces, nil
}

func (s *SQLiteStore) ListDevices(ctx context.Context, space string) ([]DeviceRecord, error) {
	rows, err := s.db.QueryContext(ctx, `
SELECT id, space_id, token_hash, name, scopes, created_at, revoked_at
FROM config_devices WHERE space_id = ? ORDER BY created_at, id`, space)
	if err != nil {
		return nil, fmt.Errorf("list devices: %w", err)
	}
	defer rows.Close()
	devices := make([]DeviceRecord, 0)
	for rows.Next() {
		var record DeviceRecord
		var scopes, created string
		var revoked sql.NullString
		if err := rows.Scan(&record.ID, &record.SpaceID, &record.TokenHash, &record.Name, &scopes, &created, &revoked); err != nil {
			return nil, fmt.Errorf("decode device: %w", err)
		}
		record.CreatedAt = parseTime(created)
		if revoked.Valid {
			at := parseTime(revoked.String)
			record.RevokedAt = &at
		}
		record.Scopes = splitScopes(scopes)
		devices = append(devices, record)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate devices: %w", err)
	}
	return devices, nil
}

func (s *SQLiteStore) ListRevisions(ctx context.Context, space string, limit int) ([]RevisionRecord, error) {
	if limit <= 0 {
		limit = 30
	}
	rows, err := s.db.QueryContext(ctx, `
SELECT revision, tree_json, created_at FROM config_revisions
WHERE space_id = ? ORDER BY created_at DESC, revision DESC LIMIT ?`, space, limit)
	if err != nil {
		return nil, fmt.Errorf("list revisions: %w", err)
	}
	defer rows.Close()
	revisions := make([]RevisionRecord, 0)
	for rows.Next() {
		var record RevisionRecord
		var treeJSON, created string
		if err := rows.Scan(&record.Revision, &treeJSON, &created); err != nil {
			return nil, fmt.Errorf("decode revision: %w", err)
		}
		if err := json.Unmarshal([]byte(treeJSON), &record.Tree); err != nil {
			return nil, fmt.Errorf("decode revision tree: %w", err)
		}
		record.CreatedAt = parseTime(created)
		revisions = append(revisions, record)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate revisions: %w", err)
	}
	return revisions, nil
}

func (s *SQLiteStore) DeleteSpace(ctx context.Context, space string, pruneBlobsBefore time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin delete space: %w", err)
	}
	defer tx.Rollback()
	for _, query := range []string{
		`DELETE FROM config_pairing_codes WHERE space_id=?`,
		`DELETE FROM config_devices WHERE space_id=?`,
		`DELETE FROM config_revisions WHERE space_id=?`,
		`DELETE FROM config_space_heads WHERE space_id=?`,
	} {
		if _, err := tx.ExecContext(ctx, query, space); err != nil {
			return fmt.Errorf("delete space children: %w", err)
		}
	}
	result, err := tx.ExecContext(ctx, `DELETE FROM config_spaces WHERE id=?`, space)
	if err != nil {
		return fmt.Errorf("delete space: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("count deleted space: %w", err)
	}
	if affected == 0 {
		return domain.ErrNotFound
	}
	if err := pruneBlobs(ctx, tx, pruneBlobsBefore); err != nil {
		return fmt.Errorf("prune blobs after deleting space: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit delete space: %w", err)
	}
	return nil
}

// pruneBlobs deletes content that is past its retention period and no longer
// referenced by any retained revision in any space. The caller must run it
// inside the same write transaction as the revision change so the reference
// snapshot and deletion stay atomic.
func pruneBlobs(ctx context.Context, tx *sql.Tx, before time.Time) error {
	referenced, err := referencedBlobs(ctx, tx)
	if err != nil {
		return err
	}
	cutoff := formatTime(before)
	rows, err := tx.QueryContext(ctx, `SELECT hash FROM config_blobs WHERE created_at < ?`, cutoff)
	if err != nil {
		return fmt.Errorf("list expired blobs: %w", err)
	}
	defer rows.Close()
	var orphans []string
	for rows.Next() {
		var hash string
		if err := rows.Scan(&hash); err != nil {
			return fmt.Errorf("scan expired blob: %w", err)
		}
		if _, ok := referenced[hash]; !ok {
			orphans = append(orphans, hash)
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate expired blobs: %w", err)
	}
	if err := rows.Close(); err != nil {
		return fmt.Errorf("close expired blobs: %w", err)
	}
	if len(orphans) == 0 {
		return nil
	}
	statement, err := tx.PrepareContext(ctx, `DELETE FROM config_blobs WHERE hash=? AND created_at < ?`)
	if err != nil {
		return fmt.Errorf("prepare delete expired blob: %w", err)
	}
	defer statement.Close()
	for _, hash := range orphans {
		if _, err := statement.ExecContext(ctx, hash, cutoff); err != nil {
			return fmt.Errorf("delete expired blob %s: %w", hash, err)
		}
	}
	return nil
}

func referencedBlobs(ctx context.Context, tx *sql.Tx) (map[string]struct{}, error) {
	rows, err := tx.QueryContext(ctx, `SELECT tree_json FROM config_revisions`)
	if err != nil {
		return nil, fmt.Errorf("list retained revisions for blob GC: %w", err)
	}
	defer rows.Close()
	referenced := make(map[string]struct{})
	for rows.Next() {
		var body string
		if err := rows.Scan(&body); err != nil {
			return nil, fmt.Errorf("scan retained revision for blob GC: %w", err)
		}
		var tree domain.Tree
		if err := json.Unmarshal([]byte(body), &tree); err != nil {
			return nil, fmt.Errorf("decode retained revision for blob GC: %w", err)
		}
		for _, entry := range tree.Entries {
			referenced[entry.Blob] = struct{}{}
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate retained revisions for blob GC: %w", err)
	}
	return referenced, nil
}

func parseTime(value string) time.Time {
	for _, layout := range []string{timeLayout, time.RFC3339Nano, "2006-01-02 15:04:05.999999999-07:00", "2006-01-02 15:04:05"} {
		if parsed, err := time.Parse(layout, value); err == nil {
			return parsed
		}
	}
	return time.Time{}
}

func splitScopes(value string) []string {
	if value == "" {
		return []string{}
	}
	return strings.Split(value, ",")
}
