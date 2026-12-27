// Package service implements the config-sync protocol independently of HTTP.
// Validation, authorization and pairing rules live here so every transport
// shares them.
package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/repository"
	"github.com/moyin1004/suirenx/services/api/internal/ratelimit"
)

const (
	defaultMaxBlobBytes  = 16 << 20
	maxInlineBytes       = 32 << 20
	revisionHistoryLimit = 30
	blobRetentionPeriod  = 30 * 24 * time.Hour
	pairingCodeTTL       = 5 * time.Minute
	minPairingCodeTTL    = time.Minute
	pairCodeAttempts     = 10
	pairPeerAttempts     = 30
	pairWindow           = 5 * time.Minute
)

var codeAlphabet = []rune("23456789ABCDEFGHJKLMNPQRSTUVWXYZ")

// Kind groups service failures so a transport can map them to a status.
type Kind string

const (
	KindBadRequest   Kind = "bad-request"
	KindUnauthorized Kind = "unauthorized"
	KindForbidden    Kind = "forbidden"
	KindNotFound     Kind = "not-found"
	KindConflict     Kind = "conflict"
	KindGone         Kind = "gone"
	KindRateLimited  Kind = "rate-limited"
	KindInternal     Kind = "internal"
)

// Error is a protocol-level failure.
type Error struct {
	Kind         Kind
	Message      string
	Head         *domain.Tree
	HeadRevision string
}

func (e *Error) Error() string { return e.Message }

func fail(kind Kind, format string, args ...any) *Error {
	return &Error{Kind: kind, Message: fmt.Sprintf(format, args...)}
}

// Grant is what pairing and space creation return.
type Grant struct {
	Space    string
	Token    string
	DeviceID string
	Scopes   []string
}

// SpaceSummary is the read model used by the web administration page.
type SpaceSummary struct {
	Space             string    `json:"space"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
	HeadRevision      string    `json:"head_revision"`
	EntryCount        int       `json:"entry_count"`
	TombstoneCount    int       `json:"tombstone_count"`
	DeviceCount       int       `json:"device_count"`
	ActiveDeviceCount int       `json:"active_device_count"`
}

// DeviceSummary never carries a token or its digest.
type DeviceSummary struct {
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	Scopes    []string   `json:"scopes"`
	CreatedAt time.Time  `json:"created_at"`
	RevokedAt *time.Time `json:"revoked_at,omitempty"`
}

// RevisionSummary is one stored tree in a space's history.
type RevisionSummary struct {
	Revision       string    `json:"revision"`
	CreatedAt      time.Time `json:"created_at"`
	EntryCount     int       `json:"entry_count"`
	TombstoneCount int       `json:"tombstone_count"`
}

// SpaceDetail is everything the administration page shows for one space.
type SpaceDetail struct {
	Space      SpaceSummary      `json:"space"`
	Entries    []domain.Entry    `json:"entries"`
	Tombstones []string          `json:"tombstones"`
	Devices    []DeviceSummary   `json:"devices"`
	Revisions  []RevisionSummary `json:"revisions"`
}

// Identity is an authenticated caller.
type Identity struct {
	Space    string
	Scopes   []string
	DeviceID string
	Admin    bool
}

func (i Identity) has(scope string) bool {
	for _, candidate := range i.Scopes {
		if candidate == scope {
			return true
		}
	}
	return false
}

// CommitRequest is one tree publication.
type CommitRequest struct {
	Base    string
	Tree    domain.Tree
	Inline  map[string]string
	Message string
	Device  string
}

// Option adjusts a Service; tests use it to pin time and limits.
type Option func(*Service)

// WithClock replaces the service clock.
func WithClock(now func() time.Time) Option {
	return func(s *Service) { s.now = now }
}

// WithMaxBlobBytes changes the per-blob size limit.
func WithMaxBlobBytes(limit int64) Option {
	return func(s *Service) { s.maxBlobBytes = limit }
}

// Service holds the protocol rules.
type Service struct {
	store        repository.Store
	adminHash    [sha256.Size]byte
	now          func() time.Time
	limiter      *ratelimit.Limiter
	maxBlobBytes int64
}

// New builds a service. adminToken is configured out of band and is never
// stored; only its digest stays in memory.
func New(store repository.Store, adminToken string, options ...Option) (*Service, error) {
	if store == nil {
		return nil, fmt.Errorf("new service: nil store")
	}
	if len(adminToken) < 16 {
		return nil, fmt.Errorf("new service: admin token must be at least 16 bytes")
	}
	now := time.Now
	service := &Service{
		store:        store,
		adminHash:    sha256.Sum256([]byte(adminToken)),
		now:          now,
		maxBlobBytes: defaultMaxBlobBytes,
	}
	for _, option := range options {
		option(service)
	}
	service.limiter = ratelimit.New(service.now)
	if service.maxBlobBytes <= 0 {
		return nil, fmt.Errorf("new service: blob limit must be positive")
	}
	return service, nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (s *Service) authenticate(ctx context.Context, token string) (Identity, error) {
	if token == "" {
		return Identity{}, fail(KindUnauthorized, "a bearer token is required")
	}
	digest := sha256.Sum256([]byte(token))
	if subtle.ConstantTimeCompare(digest[:], s.adminHash[:]) == 1 {
		return Identity{
			Scopes:   []string{"admin", "read", "write"},
			DeviceID: "admin",
			Admin:    true,
		}, nil
	}
	device, err := s.store.DeviceByTokenHash(ctx, hashToken(token))
	if errors.Is(err, domain.ErrNotFound) {
		return Identity{}, fail(KindUnauthorized, "the bearer token is unknown")
	}
	if err != nil {
		return Identity{}, fmt.Errorf("authenticate device: %w", err)
	}
	if subtle.ConstantTimeCompare([]byte(device.TokenHash), []byte(hashToken(token))) != 1 {
		return Identity{}, fail(KindUnauthorized, "the bearer token is unknown")
	}
	return Identity{Space: device.SpaceID, Scopes: device.Scopes, DeviceID: device.ID}, nil
}

func authorize(identity Identity, space, scope string) error {
	if identity.Admin {
		return nil
	}
	if identity.Space != space {
		return fail(KindForbidden, "the token belongs to another space")
	}
	if !identity.has(scope) {
		return fail(KindForbidden, "the token lacks the %s scope", scope)
	}
	return nil
}

func (s *Service) CreateSpace(ctx context.Context, adminToken, space string) (Grant, error) {
	identity, err := s.authenticate(ctx, adminToken)
	if err != nil {
		return Grant{}, err
	}
	if !identity.Admin {
		return Grant{}, fail(KindForbidden, "an admin token is required")
	}
	return s.createSpace(ctx, space)
}

func (s *Service) createSpace(ctx context.Context, space string) (Grant, error) {
	if err := validateSpace(space); err != nil {
		return Grant{}, err
	}
	token, err := newToken()
	if err != nil {
		return Grant{}, fmt.Errorf("generate device token: %w", err)
	}
	deviceID, err := newDeviceID()
	if err != nil {
		return Grant{}, fmt.Errorf("generate device id: %w", err)
	}
	scopes := []string{"read", "write"}
	record := repository.DeviceRecord{
		ID:        deviceID,
		SpaceID:   space,
		TokenHash: hashToken(token),
		Name:      "initial",
		Scopes:    scopes,
		CreatedAt: s.now(),
	}
	if err := s.store.CreateSpace(ctx, space, domain.EmptyRevision(), domain.EmptyTree(), record); err != nil {
		if errors.Is(err, repository.ErrExists) {
			return Grant{}, fail(KindConflict, "the space already exists")
		}
		return Grant{}, fmt.Errorf("create space: %w", err)
	}
	return Grant{Space: space, Token: token, DeviceID: deviceID, Scopes: scopes}, nil
}

func (s *Service) WhoAmI(ctx context.Context, token string) (Identity, error) {
	return s.authenticate(ctx, token)
}

func (s *Service) GetTree(ctx context.Context, token, space, revision string) (string, domain.Tree, error) {
	identity, err := s.authenticate(ctx, token)
	if err != nil {
		return "", domain.Tree{}, err
	}
	if err := authorize(identity, space, "read"); err != nil {
		return "", domain.Tree{}, err
	}
	tree, err := s.store.Tree(ctx, space, revision)
	if errors.Is(err, domain.ErrNotFound) {
		return "", domain.Tree{}, fail(KindNotFound, "no such space or revision")
	}
	if err != nil {
		return "", domain.Tree{}, fmt.Errorf("read tree: %w", err)
	}
	if revision == "" {
		if head, headErr := s.store.Head(ctx, space); headErr == nil {
			revision = head
		}
	}
	return revision, tree, nil
}

func (s *Service) Commit(ctx context.Context, token, space string, request CommitRequest) (string, error) {
	identity, err := s.authenticate(ctx, token)
	if err != nil {
		return "", err
	}
	if err := authorize(identity, space, "write"); err != nil {
		return "", err
	}
	if request.Base == "" {
		return "", fail(KindBadRequest, "commit needs a base revision")
	}
	if err := domain.CheckBlobID(request.Base); err != nil {
		return "", fail(KindBadRequest, "base must be a sha256 revision")
	}
	if len(request.Message) > 1024 {
		return "", fail(KindBadRequest, "commit message is too long")
	}
	if len(request.Device) > 128 {
		return "", fail(KindBadRequest, "device label is too long")
	}
	tree, err := domain.Canonicalize(request.Tree)
	if err != nil {
		return "", fail(KindBadRequest, "%s", err)
	}
	inline, err := s.decodeInlineBlobs(request.Inline)
	if err != nil {
		return "", err
	}
	revision := domain.Revision(tree)
	if err := s.store.Commit(ctx, space, request.Base, revision, tree, inline, revisionHistoryLimit, s.now().Add(-blobRetentionPeriod)); err != nil {
		var stale *domain.StaleError
		if errors.As(err, &stale) {
			headTree, treeErr := s.store.Tree(ctx, space, stale.Head)
			if treeErr != nil {
				return "", fmt.Errorf("read head after stale commit: %w", treeErr)
			}
			return "", &Error{
				Kind:         KindConflict,
				Message:      "the base revision is stale",
				Head:         &headTree,
				HeadRevision: stale.Head,
			}
		}
		var missing *domain.MissingBlobError
		if errors.As(err, &missing) {
			return "", fail(KindBadRequest, "the tree references a missing blob")
		}
		var size *domain.BlobSizeError
		if errors.As(err, &size) {
			return "", fail(KindBadRequest, "a blob size does not match its entry")
		}
		if errors.Is(err, domain.ErrNotFound) {
			return "", fail(KindNotFound, "no such space")
		}
		return "", fmt.Errorf("commit tree: %w", err)
	}
	return revision, nil
}

func (s *Service) decodeInlineBlobs(inline map[string]string) (map[string][]byte, error) {
	if len(inline) == 0 {
		return nil, nil
	}
	decoded := make(map[string][]byte, len(inline))
	var total int64
	for id, encoded := range inline {
		if err := domain.CheckBlobID(id); err != nil {
			return nil, fail(KindBadRequest, "invalid inline blob id")
		}
		data, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			data, err = base64.RawStdEncoding.DecodeString(encoded)
		}
		if err != nil {
			return nil, fail(KindBadRequest, "inline blob %s is not valid base64", id)
		}
		if int64(len(data)) > s.maxBlobBytes {
			return nil, fail(KindBadRequest, "inline blob %s is too large", id)
		}
		total += int64(len(data))
		if total > maxInlineBytes {
			return nil, fail(KindBadRequest, "inline blobs exceed the request budget")
		}
		if domain.BlobID(data) != id {
			return nil, fail(KindBadRequest, "inline blob hash mismatch for %s", id)
		}
		decoded[id] = data
	}
	return decoded, nil
}

func (s *Service) PutBlob(ctx context.Context, token, id string, data []byte) error {
	identity, err := s.authenticate(ctx, token)
	if err != nil {
		return err
	}
	if !identity.Admin && !identity.has("write") {
		return fail(KindForbidden, "the token lacks the write scope")
	}
	if err := domain.CheckBlobID(id); err != nil {
		return fail(KindBadRequest, "invalid blob id")
	}
	if int64(len(data)) > s.maxBlobBytes {
		return fail(KindBadRequest, "blob is too large")
	}
	if domain.BlobID(data) != id {
		return fail(KindBadRequest, "blob hash mismatch")
	}
	if err := s.store.PutBlob(ctx, id, data); err != nil {
		return fmt.Errorf("store blob: %w", err)
	}
	return nil
}

func (s *Service) GetBlob(ctx context.Context, token, id string) ([]byte, error) {
	identity, err := s.authenticate(ctx, token)
	if err != nil {
		return nil, err
	}
	if !identity.Admin && !identity.has("read") {
		return nil, fail(KindForbidden, "the token lacks the read scope")
	}
	if err := domain.CheckBlobID(id); err != nil {
		return nil, fail(KindBadRequest, "invalid blob id")
	}
	data, found, err := s.store.Blob(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("read blob: %w", err)
	}
	if !found {
		return nil, fail(KindNotFound, "no such blob")
	}
	return data, nil
}

func (s *Service) IssuePairingCode(ctx context.Context, token, space string, ttlSeconds int) (string, time.Time, error) {
	identity, err := s.authenticate(ctx, token)
	if err != nil {
		return "", time.Time{}, err
	}
	if err := authorize(identity, space, "write"); err != nil {
		return "", time.Time{}, err
	}
	return s.issuePairingCode(ctx, space, ttlSeconds)
}

func (s *Service) issuePairingCode(ctx context.Context, space string, ttlSeconds int) (string, time.Time, error) {
	if _, err := s.store.Head(ctx, space); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return "", time.Time{}, fail(KindNotFound, "no such space")
		}
		return "", time.Time{}, fmt.Errorf("read space for pairing: %w", err)
	}
	ttl := pairingCodeTTL
	if ttlSeconds > 0 {
		ttl = time.Duration(ttlSeconds) * time.Second
		if ttl > pairingCodeTTL {
			ttl = pairingCodeTTL
		}
		if ttl < minPairingCodeTTL {
			return "", time.Time{}, fail(KindBadRequest, "a pairing code must last at least one minute")
		}
	}
	code, err := newPairingCode()
	if err != nil {
		return "", time.Time{}, fmt.Errorf("generate pairing code: %w", err)
	}
	now := s.now()
	expires := now.Add(ttl)
	if err := s.store.CreatePairingCode(ctx, repository.PairingCodeRecord{
		CodeHash:  hashToken(code),
		SpaceID:   space,
		ExpiresAt: expires,
		CreatedAt: now,
	}); err != nil {
		return "", time.Time{}, fmt.Errorf("store pairing code: %w", err)
	}
	return code, expires, nil
}

func (s *Service) Pair(ctx context.Context, code, deviceName, peer string) (Grant, error) {
	normalized := strings.ToUpper(strings.TrimSpace(code))
	codeHash := hashToken(normalized)
	if !s.limiter.Allow("code:"+codeHash, pairCodeAttempts, pairWindow) ||
		!s.limiter.Allow("peer:"+peer, pairPeerAttempts, pairWindow) {
		return Grant{}, fail(KindRateLimited, "too many pairing attempts; wait before retrying")
	}
	if normalized == "" {
		return Grant{}, fail(KindGone, "the pairing code is invalid or expired")
	}
	deviceName = strings.TrimSpace(deviceName)
	if deviceName == "" {
		deviceName = "device"
	}
	if len(deviceName) > 128 {
		return Grant{}, fail(KindBadRequest, "the device name is too long")
	}
	token, err := newToken()
	if err != nil {
		return Grant{}, fmt.Errorf("generate device token: %w", err)
	}
	deviceID, err := newDeviceID()
	if err != nil {
		return Grant{}, fmt.Errorf("generate device id: %w", err)
	}
	scopes := []string{"read", "write"}
	record := repository.DeviceRecord{
		ID:        deviceID,
		TokenHash: hashToken(token),
		Name:      deviceName,
		Scopes:    scopes,
		CreatedAt: s.now(),
	}
	space, ok, err := s.store.RedeemPairingCode(ctx, codeHash, s.now(), record)
	if err != nil {
		return Grant{}, fmt.Errorf("redeem pairing code: %w", err)
	}
	if !ok {
		return Grant{}, fail(KindGone, "the pairing code is invalid or expired")
	}
	return Grant{Space: space, Token: token, DeviceID: deviceID, Scopes: scopes}, nil
}

func (s *Service) RevokeDevice(ctx context.Context, token, deviceID string) error {
	identity, err := s.authenticate(ctx, token)
	if err != nil {
		return err
	}
	if !identity.Admin && identity.DeviceID != deviceID {
		return fail(KindForbidden, "a device may only revoke itself")
	}
	if err := s.store.RevokeDevice(ctx, deviceID, s.now()); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return fail(KindNotFound, "no such device")
		}
		return fmt.Errorf("revoke device: %w", err)
	}
	return nil
}

// AdminListSpaces is the web administration read model. The HTTP layer checks
// the superadmin session before calling it.
func (s *Service) AdminListSpaces(ctx context.Context) ([]SpaceSummary, error) {
	records, err := s.store.ListSpaces(ctx)
	if err != nil {
		return nil, fmt.Errorf("list spaces: %w", err)
	}
	summaries := make([]SpaceSummary, 0, len(records))
	for _, record := range records {
		tree, treeErr := s.store.Tree(ctx, record.ID, record.Head)
		if treeErr != nil {
			return nil, fmt.Errorf("read head tree for %s: %w", record.ID, treeErr)
		}
		devices, deviceErr := s.store.ListDevices(ctx, record.ID)
		if deviceErr != nil {
			return nil, fmt.Errorf("list devices for %s: %w", record.ID, deviceErr)
		}
		active := 0
		for _, device := range devices {
			if device.RevokedAt == nil {
				active++
			}
		}
		summaries = append(summaries, SpaceSummary{
			Space:             record.ID,
			CreatedAt:         record.CreatedAt,
			UpdatedAt:         record.UpdatedAt,
			HeadRevision:      record.Head,
			EntryCount:        len(tree.Entries),
			TombstoneCount:    len(tree.Tombstones),
			DeviceCount:       len(devices),
			ActiveDeviceCount: active,
		})
	}
	return summaries, nil
}

// AdminCreateSpace creates a space from the web console and returns its first
// token exactly once.
func (s *Service) AdminCreateSpace(ctx context.Context, space string) (Grant, error) {
	return s.createSpace(ctx, space)
}

// AdminSpaceDetail reads a space, its head files, devices and recent
// revisions.
func (s *Service) AdminSpaceDetail(ctx context.Context, space string) (SpaceDetail, error) {
	head, err := s.store.Head(ctx, space)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return SpaceDetail{}, fail(KindNotFound, "no such space")
		}
		return SpaceDetail{}, fmt.Errorf("read space: %w", err)
	}
	records, err := s.store.ListSpaces(ctx)
	if err != nil {
		return SpaceDetail{}, fmt.Errorf("list spaces: %w", err)
	}
	var summary *SpaceSummary
	for index := range records {
		if records[index].ID == space {
			summary = &SpaceSummary{
				Space:        records[index].ID,
				CreatedAt:    records[index].CreatedAt,
				UpdatedAt:    records[index].UpdatedAt,
				HeadRevision: records[index].Head,
			}
			break
		}
	}
	if summary == nil {
		return SpaceDetail{}, fail(KindNotFound, "no such space")
	}
	tree, err := s.store.Tree(ctx, space, head)
	if err != nil {
		return SpaceDetail{}, fmt.Errorf("read head tree: %w", err)
	}
	devices, err := s.store.ListDevices(ctx, space)
	if err != nil {
		return SpaceDetail{}, fmt.Errorf("list devices: %w", err)
	}
	revisions, err := s.store.ListRevisions(ctx, space, revisionHistoryLimit)
	if err != nil {
		return SpaceDetail{}, fmt.Errorf("list revisions: %w", err)
	}
	detail := SpaceDetail{
		Space:      *summary,
		Entries:    nonNilEntries(tree.Entries),
		Tombstones: nonNilStrings(tree.Tombstones),
		Devices:    make([]DeviceSummary, 0, len(devices)),
		Revisions:  make([]RevisionSummary, 0, len(revisions)),
	}
	active := 0
	for _, device := range devices {
		if device.RevokedAt == nil {
			active++
		}
		detail.Devices = append(detail.Devices, DeviceSummary{
			ID:        device.ID,
			Name:      device.Name,
			Scopes:    device.Scopes,
			CreatedAt: device.CreatedAt,
			RevokedAt: device.RevokedAt,
		})
	}
	detail.Space.EntryCount = len(tree.Entries)
	detail.Space.TombstoneCount = len(tree.Tombstones)
	detail.Space.DeviceCount = len(devices)
	detail.Space.ActiveDeviceCount = active
	for _, revision := range revisions {
		detail.Revisions = append(detail.Revisions, RevisionSummary{
			Revision:       revision.Revision,
			CreatedAt:      revision.CreatedAt,
			EntryCount:     len(revision.Tree.Entries),
			TombstoneCount: len(revision.Tree.Tombstones),
		})
	}
	return detail, nil
}

func (s *Service) AdminDeleteSpace(ctx context.Context, space string) error {
	if err := s.store.DeleteSpace(ctx, space, s.now().Add(-blobRetentionPeriod)); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return fail(KindNotFound, "no such space")
		}
		return fmt.Errorf("delete space: %w", err)
	}
	return nil
}

// CollectBlobGarbage deletes blobs older than the retention period that no
// retained revision in any space references.
func (s *Service) CollectBlobGarbage(ctx context.Context) error {
	if err := s.store.PruneBlobs(ctx, s.now().Add(-blobRetentionPeriod)); err != nil {
		return fmt.Errorf("collect blob garbage: %w", err)
	}
	return nil
}

// AdminDeleteFile removes one path from a space's head by publishing a new
// revision. The path becomes a tombstone so every client reads the removal as a
// server-side deletion; the blob stays content-addressed and is reclaimed by
// retention-based garbage collection once no revision references it.
func (s *Service) AdminDeleteFile(ctx context.Context, space, path string) (string, error) {
	if err := domain.CheckPath(path); err != nil {
		return "", fail(KindBadRequest, "%s", err)
	}
	head, err := s.store.Head(ctx, space)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return "", fail(KindNotFound, "no such space")
		}
		return "", fmt.Errorf("read space for file delete: %w", err)
	}
	tree, err := s.store.Tree(ctx, space, head)
	if err != nil {
		return "", fmt.Errorf("read head tree for file delete: %w", err)
	}
	entries := make([]domain.Entry, 0, len(tree.Entries))
	found := false
	for _, entry := range tree.Entries {
		if entry.Path == path {
			found = true
			continue
		}
		entries = append(entries, entry)
	}
	if !found {
		return "", fail(KindNotFound, "no such file in the head")
	}
	next := domain.Tree{
		Entries:    entries,
		Tombstones: append(append([]string{}, tree.Tombstones...), path),
	}
	next, err = domain.Canonicalize(next)
	if err != nil {
		return "", fail(KindBadRequest, "%s", err)
	}
	revision := domain.Revision(next)
	if err := s.store.Commit(ctx, space, head, revision, next, nil, revisionHistoryLimit, s.now().Add(-blobRetentionPeriod)); err != nil {
		var stale *domain.StaleError
		if errors.As(err, &stale) {
			return "", fail(KindConflict, "the head moved; reload the space and try again")
		}
		if errors.Is(err, domain.ErrNotFound) {
			return "", fail(KindNotFound, "no such space")
		}
		return "", fmt.Errorf("commit file delete: %w", err)
	}
	return revision, nil
}

func (s *Service) AdminIssuePairingCode(ctx context.Context, space string, ttlSeconds int) (string, time.Time, error) {
	return s.issuePairingCode(ctx, space, ttlSeconds)
}

func (s *Service) AdminRevokeDevice(ctx context.Context, deviceID string) error {
	if err := s.store.RevokeDevice(ctx, deviceID, s.now()); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return fail(KindNotFound, "no such device")
		}
		return fmt.Errorf("revoke device: %w", err)
	}
	return nil
}

func (s *Service) AdminDeleteDevice(ctx context.Context, deviceID string) error {
	if err := s.store.DeleteDevice(ctx, deviceID); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return fail(KindNotFound, "no such device")
		}
		return fmt.Errorf("delete device: %w", err)
	}
	return nil
}

func (s *Service) AdminGetBlob(ctx context.Context, id string) ([]byte, error) {
	if err := domain.CheckBlobID(id); err != nil {
		return nil, fail(KindBadRequest, "invalid blob id")
	}
	data, found, err := s.store.Blob(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("read blob: %w", err)
	}
	if !found {
		return nil, fail(KindNotFound, "no such blob")
	}
	return data, nil
}

func nonNilEntries(entries []domain.Entry) []domain.Entry {
	if entries == nil {
		return []domain.Entry{}
	}
	return entries
}

func nonNilStrings(values []string) []string {
	if values == nil {
		return []string{}
	}
	return values
}

func validateSpace(space string) error {
	if space == "" {
		return fail(KindBadRequest, "space is required")
	}
	if len(space) > 200 {
		return fail(KindBadRequest, "space is too long")
	}
	if strings.TrimSpace(space) != space {
		return fail(KindBadRequest, "space must not start or end with whitespace")
	}
	for _, r := range space {
		if r < 0x20 || r == 0x7f {
			return fail(KindBadRequest, "space must not contain control characters")
		}
	}
	return nil
}

func newToken() (string, error) {
	bytes := make([]byte, 18)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return "sxs_" + base64.RawURLEncoding.EncodeToString(bytes), nil
}

func newDeviceID() (string, error) {
	bytes := make([]byte, 12)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return "dev_" + hex.EncodeToString(bytes), nil
}

func newPairingCode() (string, error) {
	letters := make([]rune, 8)
	limit := big.NewInt(int64(len(codeAlphabet)))
	for index := range letters {
		value, err := rand.Int(rand.Reader, limit)
		if err != nil {
			return "", err
		}
		letters[index] = codeAlphabet[value.Int64()]
	}
	return string(letters[:4]) + "-" + string(letters[4:]), nil
}
