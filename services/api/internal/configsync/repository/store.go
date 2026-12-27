// Package repository owns persistence. Business logic depends on Store and
// never on SQLite.
package repository

import (
	"context"
	"errors"
	"time"

	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
)

// ErrExists reports a space or device id that is already taken.
var ErrExists = errors.New("already exists")

// DeviceRecord is one issued device token. TokenHash is the sha256 digest of
// the token; the token itself is never stored.
type DeviceRecord struct {
	ID        string
	SpaceID   string
	TokenHash string
	Name      string
	Scopes    []string
	CreatedAt time.Time
	RevokedAt *time.Time
}

// SpaceRecord is one managed space and its current head.
type SpaceRecord struct {
	ID        string
	CreatedAt time.Time
	UpdatedAt time.Time
	Head      string
}

// RevisionRecord is one stored tree.
type RevisionRecord struct {
	Revision  string
	Tree      domain.Tree
	CreatedAt time.Time
}

// PairingCodeRecord is one single-use pairing code.
type PairingCodeRecord struct {
	CodeHash  string
	SpaceID   string
	ExpiresAt time.Time
	CreatedAt time.Time
}

// Store is the persistence contract used by the service.
type Store interface {
	// CreateSpace stores the space, its empty revision and its first device in
	// one transaction.
	CreateSpace(ctx context.Context, id string, emptyRevision string, emptyTree domain.Tree, device DeviceRecord) error
	Head(ctx context.Context, space string) (string, error)
	Tree(ctx context.Context, space string, revision string) (domain.Tree, error)
	// Commit stores blobs and a revision when base is still the head, then
	// prunes the space down to its most recent keepRevisions revisions. It also
	// deletes blobs created before pruneBlobsBefore when no retained revision
	// references them. A stale base returns *domain.StaleError and changes
	// nothing.
	Commit(ctx context.Context, space, base, revision string, tree domain.Tree, blobs map[string][]byte, keepRevisions int, pruneBlobsBefore time.Time) error

	Blob(ctx context.Context, id string) ([]byte, bool, error)
	PutBlob(ctx context.Context, id string, data []byte) error
	// PruneBlobs deletes blobs created before before that no retained revision
	// references. It is used by the periodic garbage collector; Commit and
	// DeleteSpace run the same collection inside their own transactions.
	PruneBlobs(ctx context.Context, before time.Time) error

	CreateDevice(ctx context.Context, device DeviceRecord) error
	DeviceByTokenHash(ctx context.Context, tokenHash string) (DeviceRecord, error)
	RevokeDevice(ctx context.Context, id string, at time.Time) error
	DeleteDevice(ctx context.Context, id string) error

	CreatePairingCode(ctx context.Context, code PairingCodeRecord) error
	// RedeemPairingCode atomically marks codeHash used and stores device. It
	// reports false for unknown, expired or already-used codes alike.
	RedeemPairingCode(ctx context.Context, codeHash string, now time.Time, device DeviceRecord) (string, bool, error)

	ListSpaces(ctx context.Context) ([]SpaceRecord, error)
	ListDevices(ctx context.Context, space string) ([]DeviceRecord, error)
	ListRevisions(ctx context.Context, space string, limit int) ([]RevisionRecord, error)
	// DeleteSpace removes a space and its revisions, devices and codes, then
	// deletes blobs created before pruneBlobsBefore that no retained revision
	// still references.
	DeleteSpace(ctx context.Context, space string, pruneBlobsBefore time.Time) error
}
