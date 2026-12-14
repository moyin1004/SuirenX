package service_test

import (
	"context"
	"encoding/base64"
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/repository"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/service"
	"github.com/moyin1004/suirenx/services/api/internal/database"
)

const adminToken = "admin-token-0123456789"

func newService(t *testing.T, options ...service.Option) *service.Service {
	t.Helper()
	gormDB, err := database.Open(filepath.Join(t.TempDir(), "config-sync.db"))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := gormDB.DB()
	if err != nil {
		t.Fatalf("get sql database: %v", err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	svc, err := service.New(repository.NewSQLite(sqlDB), adminToken, options...)
	if err != nil {
		t.Fatalf("new service: %v", err)
	}
	return svc
}

func createSpace(t *testing.T, svc *service.Service, space string) service.Grant {
	t.Helper()
	grant, err := svc.CreateSpace(context.Background(), adminToken, space)
	if err != nil {
		t.Fatalf("create space %q: %v", space, err)
	}
	return grant
}

func wantKind(t *testing.T, err error, kind service.Kind) *service.Error {
	t.Helper()
	if err == nil {
		t.Fatalf("expected %s error, got nil", kind)
	}
	var protocolError *service.Error
	if !errors.As(err, &protocolError) {
		t.Fatalf("expected protocol error, got %T: %v", err, err)
	}
	if protocolError.Kind != kind {
		t.Fatalf("expected %s, got %s: %v", kind, protocolError.Kind, protocolError)
	}
	return protocolError
}

func TestSpaceCreationNeedsTheAdminToken(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()

	_, err := svc.CreateSpace(ctx, "wrong-admin-token-123", "dsh/desktop")
	wantKind(t, err, service.KindUnauthorized)

	grant := createSpace(t, svc, "dsh/desktop")
	if grant.Space != "dsh/desktop" || grant.Token == "" || grant.DeviceID == "" {
		t.Fatalf("unexpected grant: %+v", grant)
	}
	if len(grant.Scopes) != 2 {
		t.Fatalf("unexpected scopes: %v", grant.Scopes)
	}

	identity, err := svc.WhoAmI(ctx, grant.Token)
	if err != nil {
		t.Fatal(err)
	}
	if identity.Space != "dsh/desktop" || identity.Admin {
		t.Fatalf("unexpected identity: %+v", identity)
	}

	_, err = svc.CreateSpace(ctx, adminToken, "dsh/desktop")
	wantKind(t, err, service.KindConflict)

	_, err = svc.CreateSpace(ctx, grant.Token, "dsh/other")
	wantKind(t, err, service.KindForbidden)

	_, err = svc.CreateSpace(ctx, adminToken, "")
	wantKind(t, err, service.KindBadRequest)
}

func TestWhoAmIRejectsUnknownAndRevokedTokens(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	_, err := svc.WhoAmI(ctx, "")
	wantKind(t, err, service.KindUnauthorized)
	_, err = svc.WhoAmI(ctx, "sxs_unknown")
	wantKind(t, err, service.KindUnauthorized)

	grant := createSpace(t, svc, "dsh/desktop")
	if err := svc.RevokeDevice(ctx, grant.Token, grant.DeviceID); err != nil {
		t.Fatal(err)
	}
	_, err = svc.WhoAmI(ctx, grant.Token)
	wantKind(t, err, service.KindUnauthorized)
}

func TestCommitAndReadBack(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	grant := createSpace(t, svc, "dsh/desktop")

	revision, tree, err := svc.GetTree(ctx, grant.Token, "dsh/desktop", "")
	if err != nil {
		t.Fatal(err)
	}
	if revision != domain.EmptyRevision() || len(tree.Entries) != 0 {
		t.Fatalf("new space is not empty: %s %+v", revision, tree)
	}

	data := []byte("hello")
	tree = domain.Tree{Entries: []domain.Entry{{
		Path: "a.txt",
		Blob: domain.BlobID(data),
		Size: int64(len(data)),
	}}}
	inline := map[string]string{domain.BlobID(data): base64.StdEncoding.EncodeToString(data)}
	next, err := svc.Commit(ctx, grant.Token, "dsh/desktop", service.CommitRequest{
		Base:   revision,
		Tree:   tree,
		Inline: inline,
		Device: "test",
	})
	if err != nil {
		t.Fatalf("commit: %v", err)
	}
	if next == revision {
		t.Fatal("commit did not advance the revision")
	}

	gotRevision, gotTree, err := svc.GetTree(ctx, grant.Token, "dsh/desktop", next)
	if err != nil {
		t.Fatal(err)
	}
	if gotRevision != next || len(gotTree.Entries) != 1 || gotTree.Entries[0].Path != "a.txt" {
		t.Fatalf("read back: %s %+v", gotRevision, gotTree)
	}

	again, err := svc.Commit(ctx, grant.Token, "dsh/desktop", service.CommitRequest{Base: next, Tree: tree})
	if err != nil {
		t.Fatalf("idempotent commit: %v", err)
	}
	if again != next {
		t.Fatalf("idempotent commit changed revision: %s -> %s", next, again)
	}

	_, err = svc.Commit(ctx, grant.Token, "dsh/desktop", service.CommitRequest{Base: revision, Tree: tree})
	conflict := wantKind(t, err, service.KindConflict)
	if conflict.HeadRevision != next || conflict.Head == nil || len(conflict.Head.Entries) != 1 {
		t.Fatalf("conflict did not carry the head: %+v", conflict)
	}
}

func TestCommitRefusesUnsafeTrees(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	grant := createSpace(t, svc, "dsh/desktop")
	revision, _, err := svc.GetTree(ctx, grant.Token, "dsh/desktop", "")
	if err != nil {
		t.Fatal(err)
	}

	data := []byte("hello")
	blob := domain.BlobID(data)
	inline := map[string]string{blob: base64.StdEncoding.EncodeToString(data)}

	tests := []struct {
		name    string
		request service.CommitRequest
	}{
		{"absolute path", service.CommitRequest{Base: revision, Tree: domain.Tree{Entries: []domain.Entry{{Path: "/etc/passwd", Blob: blob, Size: 5}}}}},
		{"missing base", service.CommitRequest{Tree: domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob, Size: 5}}}}},
		{"missing blob", service.CommitRequest{Base: revision, Tree: domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: "sha256:" + strings.Repeat("0", 64), Size: 5}}}}},
		{"size mismatch", service.CommitRequest{Base: revision, Tree: domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob, Size: 6}}}, Inline: inline}},
		{"inline hash mismatch", service.CommitRequest{Base: revision, Tree: domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob, Size: 5}}}, Inline: map[string]string{blob: base64.StdEncoding.EncodeToString([]byte("other"))}}},
		{"invalid inline id", service.CommitRequest{Base: revision, Tree: domain.Tree{}, Inline: map[string]string{"nope": "aGVsbG8="}}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			_, err := svc.Commit(ctx, grant.Token, "dsh/desktop", test.request)
			wantKind(t, err, service.KindBadRequest)
		})
	}

	other := createSpace(t, svc, "dsh/other")
	_, err = svc.Commit(ctx, other.Token, "dsh/desktop", service.CommitRequest{Base: revision, Tree: domain.Tree{}})
	wantKind(t, err, service.KindForbidden)
}

func TestBlobsAreContentAddressed(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	grant := createSpace(t, svc, "dsh/desktop")
	data := []byte("blob body")
	id := domain.BlobID(data)

	if err := svc.PutBlob(ctx, grant.Token, id, data); err != nil {
		t.Fatalf("put blob: %v", err)
	}
	got, err := svc.GetBlob(ctx, grant.Token, id)
	if err != nil || string(got) != string(data) {
		t.Fatalf("get blob: %q %v", got, err)
	}
	err = svc.PutBlob(ctx, grant.Token, id, []byte("tampered"))
	wantKind(t, err, service.KindBadRequest)
	_, err = svc.GetBlob(ctx, grant.Token, "sha256:"+strings.Repeat("0", 64))
	wantKind(t, err, service.KindNotFound)
	err = svc.PutBlob(ctx, "sxs_unknown", id, data)
	wantKind(t, err, service.KindUnauthorized)
}

func TestPairingCodeIsSingleUse(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	owner := createSpace(t, svc, "dsh/desktop")

	code, expires, err := svc.IssuePairingCode(ctx, owner.Token, "dsh/desktop", 0)
	if err != nil {
		t.Fatalf("issue code: %v", err)
	}
	if len(code) != 9 || code[4] != '-' || time.Until(expires) <= 0 {
		t.Fatalf("unexpected code: %q %s", code, expires)
	}
	pair, err := svc.Pair(ctx, strings.ToLower(code), "laptop", "127.0.0.1")
	if err != nil {
		t.Fatalf("pair: %v", err)
	}
	if pair.Space != "dsh/desktop" || pair.Token == "" || pair.DeviceID == "" {
		t.Fatalf("unexpected pair grant: %+v", pair)
	}
	identity, err := svc.WhoAmI(ctx, pair.Token)
	if err != nil || identity.Space != "dsh/desktop" {
		t.Fatalf("paired token: %+v %v", identity, err)
	}
	_, err = svc.Pair(ctx, code, "again", "127.0.0.1")
	wantKind(t, err, service.KindGone)

	_, _, err = svc.IssuePairingCode(ctx, pair.Token, "dsh/other", 0)
	wantKind(t, err, service.KindForbidden)
}

func TestPairingCodeExpires(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 12, 13, 12, 0, 0, 0, time.UTC)
	svc := newService(t, service.WithClock(func() time.Time { return now }))
	ctx := context.Background()
	owner := createSpace(t, svc, "dsh/desktop")
	code, _, err := svc.IssuePairingCode(ctx, owner.Token, "dsh/desktop", 60)
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(61 * time.Second)
	_, err = svc.Pair(ctx, code, "laptop", "127.0.0.1")
	wantKind(t, err, service.KindGone)
}

func TestPairingIsRateLimitedByPeer(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	createSpace(t, svc, "dsh/desktop")
	for attempt := 0; attempt < 30; attempt++ {
		_, err := svc.Pair(ctx, "AAAA-AA"+string(rune('A'+attempt)), "device", "192.0.2.1")
		wantKind(t, err, service.KindGone)
	}
	_, err := svc.Pair(ctx, "BBBB-BBBB", "device", "192.0.2.1")
	wantKind(t, err, service.KindRateLimited)
}

func TestDevicesCanOnlyRevokeThemselves(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	first := createSpace(t, svc, "dsh/desktop")
	second := createSpace(t, svc, "dsh/other")

	err := svc.RevokeDevice(ctx, first.Token, second.DeviceID)
	wantKind(t, err, service.KindForbidden)

	if err := svc.RevokeDevice(ctx, first.Token, first.DeviceID); err != nil {
		t.Fatal(err)
	}
	_, err = svc.WhoAmI(ctx, first.Token)
	wantKind(t, err, service.KindUnauthorized)

	if err := svc.RevokeDevice(ctx, adminToken, second.DeviceID); err != nil {
		t.Fatalf("admin revoke: %v", err)
	}
	_, err = svc.WhoAmI(ctx, second.Token)
	wantKind(t, err, service.KindUnauthorized)

	err = svc.RevokeDevice(ctx, adminToken, "dev_missing")
	wantKind(t, err, service.KindNotFound)
}

func TestAdminCanPurgeADevice(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	grant := createSpace(t, svc, "dsh/desktop")

	if err := svc.AdminDeleteDevice(ctx, grant.DeviceID); err != nil {
		t.Fatal(err)
	}
	_, err := svc.WhoAmI(ctx, grant.Token)
	wantKind(t, err, service.KindUnauthorized)
	err = svc.AdminDeleteDevice(ctx, grant.DeviceID)
	wantKind(t, err, service.KindNotFound)
}

func TestAdminDeletesOneFileFromTheHead(t *testing.T) {
	t.Parallel()
	svc := newService(t)
	ctx := context.Background()
	grant := createSpace(t, svc, "dsh/desktop")

	settings := []byte("default: standard\n")
	install := []byte("{}\n")
	for _, data := range [][]byte{settings, install} {
		if err := svc.PutBlob(ctx, grant.Token, domain.BlobID(data), data); err != nil {
			t.Fatalf("put seed blob: %v", err)
		}
	}
	seed := domain.Tree{Entries: []domain.Entry{
		{Path: "cordis.patch.yml", Blob: domain.BlobID(settings), Size: int64(len(settings))},
		{Path: "package.json", Blob: domain.BlobID(install), Size: int64(len(install))},
	}}
	if _, err := svc.Commit(ctx, grant.Token, "dsh/desktop", service.CommitRequest{Base: domain.EmptyRevision(), Tree: seed}); err != nil {
		t.Fatalf("seed commit: %v", err)
	}

	revision, err := svc.AdminDeleteFile(ctx, "dsh/desktop", "package.json")
	if err != nil {
		t.Fatalf("delete file: %v", err)
	}
	detail, err := svc.AdminSpaceDetail(ctx, "dsh/desktop")
	if err != nil {
		t.Fatal(err)
	}
	if detail.Space.HeadRevision != revision {
		t.Fatalf("head did not advance: got %q want %q", detail.Space.HeadRevision, revision)
	}
	if len(detail.Entries) != 1 || detail.Entries[0].Path != "cordis.patch.yml" {
		t.Fatalf("entries after delete: %+v", detail.Entries)
	}
	if len(detail.Tombstones) != 1 || detail.Tombstones[0] != "package.json" {
		t.Fatalf("tombstones after delete: %+v", detail.Tombstones)
	}
	if data, err := svc.AdminGetBlob(ctx, domain.BlobID(install)); err != nil || string(data) != string(install) {
		t.Fatalf("install blob must stay readable: %v %q", err, data)
	}

	_, err = svc.AdminDeleteFile(ctx, "dsh/desktop", "package.json")
	wantKind(t, err, service.KindNotFound)
	_, err = svc.AdminDeleteFile(ctx, "dsh/missing", "cordis.patch.yml")
	wantKind(t, err, service.KindNotFound)
	_, err = svc.AdminDeleteFile(ctx, "dsh/desktop", "../escape")
	wantKind(t, err, service.KindBadRequest)

	if _, err := svc.AdminDeleteFile(ctx, "dsh/desktop", "cordis.patch.yml"); err != nil {
		t.Fatalf("delete the last file: %v", err)
	}
	_, tree, err := svc.GetTree(ctx, adminToken, "dsh/desktop", "")
	if err != nil {
		t.Fatal(err)
	}
	if len(tree.Entries) != 0 || len(tree.Tombstones) != 2 {
		t.Fatalf("unexpected empty head: %+v", tree)
	}
}
