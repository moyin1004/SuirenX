package serverbackup

import (
	stdzip "archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

const testPassword = "correct-horse-battery-staple-2026"

type fixture struct {
	dir        string
	dbPath     string
	envPath    string
	includeDir string
	extraFile  string
	includes   []string
	contents   map[string][]byte
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	dir := t.TempDir()
	f := &fixture{dir: dir, contents: make(map[string][]byte)}
	f.dbPath = filepath.Join(dir, "suirenx.db")

	db, err := sql.Open("sqlite3", f.dbPath)
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = db.Close() })
	statements := []string{
		"PRAGMA journal_mode=WAL",
		"PRAGMA wal_autocheckpoint=0",
		"CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)",
		"INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (1, '001_init.sql', 'aaa', '2026-01-01T00:00:00Z')",
		"INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (4, '004_config_sync.sql', 'bbb', '2026-01-01T00:00:00Z')",
		"CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL)",
		"INSERT INTO notes (body) VALUES ('from-wal-one'), ('from-wal-two')",
	}
	for _, statement := range statements {
		if _, err := db.Exec(statement); err != nil {
			t.Fatalf("exec %q: %v", statement, err)
		}
	}
	if info, err := os.Stat(f.dbPath + "-wal"); err != nil || info.Size() == 0 {
		t.Fatalf("expected committed data to still be in the WAL: %v", err)
	}

	f.envPath = filepath.Join(dir, "suirenx.env")
	f.contents[f.envPath] = []byte("SUIRENX_JWT_SECRET=test-secret\nCONFIG_SYNC_ADMIN_TOKEN=test-admin-token\n")
	if err := os.WriteFile(f.envPath, f.contents[f.envPath], 0o600); err != nil {
		t.Fatal(err)
	}
	f.includeDir = filepath.Join(dir, "deploy")
	if err := os.MkdirAll(filepath.Join(f.includeDir, "tls"), 0o700); err != nil {
		t.Fatal(err)
	}
	nginxPath := filepath.Join(f.includeDir, "nginx.conf")
	f.contents[nginxPath] = []byte("server { listen 443 ssl; }\n")
	if err := os.WriteFile(nginxPath, f.contents[nginxPath], 0o600); err != nil {
		t.Fatal(err)
	}
	keyPath := filepath.Join(f.includeDir, "tls", "server.key")
	f.contents[keyPath] = []byte("not-a-real-key\n")
	if err := os.WriteFile(keyPath, f.contents[keyPath], 0o600); err != nil {
		t.Fatal(err)
	}
	unicodePath := filepath.Join(f.includeDir, "配置 文件.txt")
	f.contents[unicodePath] = []byte("中文配置\n")
	if err := os.WriteFile(unicodePath, f.contents[unicodePath], 0o600); err != nil {
		t.Fatal(err)
	}
	f.extraFile = filepath.Join(dir, "suirenx-api")
	f.contents[f.extraFile] = []byte("binary placeholder\n")
	if err := os.WriteFile(f.extraFile, f.contents[f.extraFile], 0o600); err != nil {
		t.Fatal(err)
	}
	f.includes = []string{f.includeDir, f.extraFile}
	return f
}

func archivePathForTest(t *testing.T, path string) string {
	t.Helper()
	abs, err := filepath.Abs(path)
	if err != nil {
		t.Fatal(err)
	}
	return "files/" + strings.TrimLeft(filepath.ToSlash(abs), "/")
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func TestCreateVerifyExtractRoundTrip(t *testing.T) {
	f := newFixture(t)
	out := filepath.Join(f.dir, "backup.zip")
	created := time.Date(2026, 12, 17, 5, 0, 0, 0, time.UTC)
	result, err := Create(context.Background(), CreateOptions{
		DatabasePath:    f.dbPath,
		EnvironmentFile: f.envPath,
		Includes:        f.includes,
		OutputPath:      out,
		Password:        testPassword,
		Now:             created,
		Hostname:        "backup-test-host",
		ProductVersion:  "9.9.9",
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	info, err := os.Stat(out)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("backup mode = %o, want 600", info.Mode().Perm())
	}
	if result.SizeBytes != info.Size() {
		t.Fatalf("SizeBytes = %d, want %d", result.SizeBytes, info.Size())
	}
	entries, err := os.ReadDir(f.dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".suirenx-backup-") {
			t.Fatalf("temporary backup directory was not cleaned up: %s", entry.Name())
		}
	}

	m := result.Manifest
	if m.Format != FormatVersion || m.CreatedAt != "2026-12-17T05:00:00Z" || m.Hostname != "backup-test-host" || m.ProductVersion != "9.9.9" {
		t.Fatalf("unexpected manifest metadata: %+v", m)
	}
	if m.Database.Integrity != "ok" || !reflect.DeepEqual(m.Database.Migrations, []string{"001_init.sql", "004_config_sync.sql"}) {
		t.Fatalf("unexpected database manifest: %+v", m.Database)
	}

	want := map[string]string{
		DatabaseEntry:    RoleDatabase,
		EnvironmentEntry: RoleEnvironment,
		archivePathForTest(t, filepath.Join(f.includeDir, "nginx.conf")):        RoleDeployment,
		archivePathForTest(t, filepath.Join(f.includeDir, "tls", "server.key")): RoleDeployment,
		archivePathForTest(t, filepath.Join(f.includeDir, "配置 文件.txt")):         RoleDeployment,
		archivePathForTest(t, f.extraFile):                                      RoleDeployment,
	}
	if len(m.Files) != len(want) {
		t.Fatalf("manifest has %d files, want %d: %+v", len(m.Files), len(want), m.Files)
	}
	for _, entry := range m.Files {
		role, ok := want[entry.Path]
		if !ok {
			t.Fatalf("unexpected manifest path %q", entry.Path)
		}
		if entry.Role != role {
			t.Fatalf("entry %s role = %q, want %q", entry.Path, entry.Role, role)
		}
		if len(entry.SHA256) != 64 {
			t.Fatalf("entry %s has invalid sha256 %q", entry.Path, entry.SHA256)
		}
		if entry.Path != DatabaseEntry {
			sourcePath := ""
			if entry.Path == EnvironmentEntry {
				sourcePath = f.envPath
			} else {
				for candidate := range f.contents {
					if archivePathForTest(t, candidate) == entry.Path {
						sourcePath = candidate
					}
				}
			}
			if sourcePath == "" {
				t.Fatalf("no source file for %s", entry.Path)
			}
			if entry.SHA256 != sha256Hex(f.contents[sourcePath]) || entry.Size != int64(len(f.contents[sourcePath])) {
				t.Fatalf("entry %s does not match its source file", entry.Path)
			}
		}
	}
	// The database snapshot must be a copy, not the live file.
	if m.Files[0].Path != DatabaseEntry || m.Files[0].Role != RoleDatabase {
		t.Fatalf("first manifest entry = %+v, want database snapshot first", m.Files[0])
	}

	verified, err := Verify(out, testPassword)
	if err != nil {
		t.Fatalf("Verify: %v", err)
	}
	if !reflect.DeepEqual(verified, result.Manifest) {
		t.Fatalf("Verify manifest differs from created manifest\ncreated: %+v\nverified: %+v", result.Manifest, verified)
	}

	raw, err := os.ReadFile(out)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte("test-admin-token")) || bytes.Contains(raw, []byte("中文配置")) {
		t.Fatal("plaintext content is visible in the archive bytes")
	}
	standard, err := stdzip.OpenReader(out)
	if err != nil {
		t.Fatalf("the backup is not a standard zip container: %v", err)
	}
	if len(standard.File) != len(m.Files)+1 {
		t.Fatalf("zip has %d entries, want %d", len(standard.File), len(m.Files)+1)
	}
	foundManifest := false
	for _, entry := range standard.File {
		if entry.Flags&0x1 == 0 || entry.Method != 99 {
			t.Fatalf("zip entry %s is not WinZip AES encrypted (flags=%#x method=%d)", entry.Name, entry.Flags, entry.Method)
		}
		if entry.Name == ManifestName {
			foundManifest = true
		}
		if _, err := entry.Open(); err == nil {
			t.Fatalf("standard zip could open encrypted entry %s without a password", entry.Name)
		}
	}
	if !foundManifest {
		t.Fatal("manifest.json is missing from the zip")
	}
	standard.Close()

	if _, err := Verify(out, "this-is-the-wrong-password"); err == nil {
		t.Fatal("Verify accepted the wrong password")
	}

	corruptPath := filepath.Join(f.dir, "corrupt.zip")
	corrupt := append([]byte(nil), raw...)
	corruptStandard, err := stdzip.OpenReader(out)
	if err != nil {
		t.Fatal(err)
	}
	var dbOffset int64
	for _, entry := range corruptStandard.File {
		if entry.Name != DatabaseEntry {
			continue
		}
		dbOffset, err = entry.DataOffset()
		if err != nil {
			t.Fatal(err)
		}
	}
	if dbOffset == 0 || int(dbOffset)+20 >= len(corrupt) {
		t.Fatalf("cannot locate database data inside the zip (offset %d)", dbOffset)
	}
	corrupt[dbOffset+20] ^= 0xff
	if err := os.WriteFile(corruptPath, corrupt, 0o600); err != nil {
		t.Fatal(err)
	}
	corruptStandard.Close()
	if _, err := Verify(corruptPath, testPassword); err == nil {
		t.Fatal("Verify accepted a corrupted encrypted entry")
	}

	restoreDir := filepath.Join(f.dir, "restore")
	if err := Extract(out, restoreDir, testPassword); err != nil {
		t.Fatalf("Extract: %v", err)
	}
	for sourcePath, content := range f.contents {
		if sourcePath == f.envPath {
			continue
		}
		target := filepath.Join(restoreDir, filepath.FromSlash(archivePathForTest(t, sourcePath)))
		got, err := os.ReadFile(target)
		if err != nil {
			t.Fatalf("read restored %s: %v", target, err)
		}
		if !bytes.Equal(got, content) {
			t.Fatalf("restored content differs for %s", sourcePath)
		}
		st, err := os.Stat(target)
		if err != nil {
			t.Fatal(err)
		}
		if st.Mode().Perm() != 0o600 {
			t.Fatalf("restored file %s mode = %o, want 600", target, st.Mode().Perm())
		}
	}
	for _, archivePath := range []string{DatabaseEntry, EnvironmentEntry} {
		target := filepath.Join(restoreDir, filepath.FromSlash(archivePath))
		st, err := os.Stat(target)
		if err != nil {
			t.Fatalf("stat restored %s: %v", archivePath, err)
		}
		if st.Mode().Perm() != 0o600 {
			t.Fatalf("restored file %s mode = %o, want 600", archivePath, st.Mode().Perm())
		}
	}
	envRestored, err := os.ReadFile(filepath.Join(restoreDir, filepath.FromSlash(EnvironmentEntry)))
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(envRestored, f.contents[f.envPath]) {
		t.Fatal("restored environment file differs")
	}
	manifestBytes, err := os.ReadFile(filepath.Join(restoreDir, ManifestName))
	if err != nil {
		t.Fatal(err)
	}
	var restoredManifest Manifest
	if err := json.Unmarshal(manifestBytes, &restoredManifest); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(restoredManifest, result.Manifest) {
		t.Fatal("restored manifest differs")
	}

	restoredDB, err := sql.Open("sqlite3", filepath.Join(restoreDir, filepath.FromSlash(DatabaseEntry)))
	if err != nil {
		t.Fatal(err)
	}
	defer restoredDB.Close()
	var count int
	if err := restoredDB.QueryRow("SELECT count(*) FROM notes").Scan(&count); err != nil {
		t.Fatalf("query restored database: %v", err)
	}
	if count != 2 {
		t.Fatalf("restored database has %d notes, want 2 (committed WAL content must be included)", count)
	}
	var body string
	if err := restoredDB.QueryRow("SELECT body FROM notes WHERE id = 2").Scan(&body); err != nil {
		t.Fatal(err)
	}
	if body != "from-wal-two" {
		t.Fatalf("restored note body = %q", body)
	}

	if err := Extract(out, restoreDir, testPassword); err == nil {
		t.Fatal("Extract wrote into an existing directory")
	}
	if _, err := Create(context.Background(), CreateOptions{
		DatabasePath: f.dbPath,
		OutputPath:   out,
		Password:     testPassword,
	}); err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("Create with existing output: %v", err)
	}

	if _, err := Verify(out, testPassword); err != nil {
		t.Fatalf("Verify after refused overwrite: %v", err)
	}
}

func TestCreateRefusesTheLiveDatabaseAsAnInclude(t *testing.T) {
	f := newFixture(t)
	out := filepath.Join(f.dir, "refused.zip")
	_, err := Create(context.Background(), CreateOptions{
		DatabasePath: f.dbPath,
		Includes:     []string{f.dbPath},
		OutputPath:   out,
		Password:     testPassword,
	})
	if err == nil || !strings.Contains(err.Error(), "live database") {
		t.Fatalf("Create with live database include: %v", err)
	}
	if _, statErr := os.Stat(out); !errors.Is(statErr, os.ErrNotExist) {
		t.Fatalf("refused Create left an output file behind: %v", statErr)
	}
}

func TestCreateRejectsShortPasswordAndExistingOutput(t *testing.T) {
	f := newFixture(t)
	out := filepath.Join(f.dir, "short.zip")
	_, err := Create(context.Background(), CreateOptions{
		DatabasePath: f.dbPath,
		OutputPath:   out,
		Password:     "too-short",
	})
	if err == nil || !strings.Contains(err.Error(), "at least 10 bytes") {
		t.Fatalf("Create with short password: %v", err)
	}
	if err := os.WriteFile(out, []byte("keep me"), 0o600); err != nil {
		t.Fatal(err)
	}
	_, err = Create(context.Background(), CreateOptions{
		DatabasePath: f.dbPath,
		OutputPath:   out,
		Password:     testPassword,
	})
	if err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("Create with existing output: %v", err)
	}
	if data, readErr := os.ReadFile(out); readErr != nil || string(data) != "keep me" {
		t.Fatalf("existing output was changed: %q, %v", data, readErr)
	}
}

func TestCreateAcceptsTenBytePassword(t *testing.T) {
	f := newFixture(t)
	out := filepath.Join(f.dir, "ten-byte.zip")
	password := "0123456789"
	if _, err := Create(context.Background(), CreateOptions{
		DatabasePath: f.dbPath,
		OutputPath:   out,
		Password:     password,
	}); err != nil {
		t.Fatalf("Create with a 10-byte password: %v", err)
	}
	if _, err := Verify(out, password); err != nil {
		t.Fatalf("Verify with a 10-byte password: %v", err)
	}
}

func TestValidArchivePath(t *testing.T) {
	valid := []string{ManifestName, DatabaseEntry, EnvironmentEntry, "files/etc/nginx/conf.d/suirenx.conf", "files/配置 文件.txt"}
	for _, name := range valid {
		if !validArchivePath(name) {
			t.Errorf("validArchivePath(%q) = false, want true", name)
		}
	}
	invalid := []string{"", "/etc/passwd", "../escape", "a/../b", "a//b", "./a", "a/", "a\\b", "..", ".", "a/./b"}
	for _, name := range invalid {
		if validArchivePath(name) {
			t.Errorf("validArchivePath(%q) = true, want false", name)
		}
	}
}

func TestManifestJSONRoundTrip(t *testing.T) {
	manifest := Manifest{Format: FormatVersion, CreatedAt: "2026-12-17T05:00:00Z", Files: []FileEntry{{Path: DatabaseEntry, Role: RoleDatabase, Size: 1, SHA256: sha256Hex([]byte("x"))}}}
	raw, err := json.Marshal(manifest)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), `"format":"suirenx.backup/v1"`) {
		t.Fatalf("unexpected manifest JSON: %s", raw)
	}
}
