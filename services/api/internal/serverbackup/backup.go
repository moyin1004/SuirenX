// Package serverbackup creates and verifies encrypted backups of a SuirenX
// server deployment. A backup is a WinZip AES-256 zip containing a consistent
// SQLite snapshot, the deployment environment file, deployment files and a
// manifest with SHA-256 digests for every entry.
package serverbackup

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	_ "github.com/mattn/go-sqlite3"
	zip "github.com/yeka/zip"

	"github.com/moyin1004/suirenx"
)

const (
	// FormatVersion identifies the manifest schema stored in a backup archive.
	FormatVersion = "suirenx.backup/v1"
	// ManifestName is the archive entry containing the backup manifest.
	ManifestName = "manifest.json"
	// DatabaseEntry is the archive entry containing the SQLite snapshot.
	DatabaseEntry = "database/suirenx.db"
	// EnvironmentEntry is the archive entry containing the deployment env file.
	EnvironmentEntry = "config/suirenx.env"
	// MinPasswordBytes is the minimum UTF-8 password length accepted for a new backup.
	MinPasswordBytes = 10

	maxManifestBytes = 16 << 20
)

// Manifest file roles.
const (
	RoleDatabase    = "database"
	RoleEnvironment = "environment"
	RoleDeployment  = "deployment"
)

// Manifest describes the contents of one backup archive. It is stored inside
// the encrypted archive; paths and source paths are not exposed by the zip
// central directory except for the entry names themselves.
type Manifest struct {
	Format         string       `json:"format"`
	CreatedAt      string       `json:"created_at"`
	Hostname       string       `json:"hostname,omitempty"`
	ProductVersion string       `json:"product_version,omitempty"`
	Database       DatabaseInfo `json:"database"`
	Files          []FileEntry  `json:"files"`
}

// DatabaseInfo records the checks performed on the SQLite snapshot.
type DatabaseInfo struct {
	Path       string   `json:"path"`
	Integrity  string   `json:"integrity"`
	Migrations []string `json:"migrations"`
}

// FileEntry describes one payload file in the archive.
type FileEntry struct {
	Path       string `json:"path"`
	Role       string `json:"role"`
	SourcePath string `json:"source_path,omitempty"`
	Size       int64  `json:"size"`
	SHA256     string `json:"sha256"`
	ModifiedAt string `json:"modified_at,omitempty"`
}

// CreateOptions controls one backup run.
type CreateOptions struct {
	DatabasePath    string
	EnvironmentFile string
	Includes        []string
	OutputPath      string
	Password        string
	// Now, Hostname and ProductVersion are optional test hooks. Empty values
	// use the current time, local hostname and the embedded product version.
	Now            time.Time
	Hostname       string
	ProductVersion string
}

// CreateResult summarizes a completed backup.
type CreateResult struct {
	OutputPath string
	SizeBytes  int64
	Manifest   Manifest
}

type sourceEntry struct {
	archivePath string
	role        string
	sourcePath  string
	readPath    string
	size        int64
	modTime     time.Time
}

// Create writes one encrypted backup to opts.OutputPath. It snapshots SQLite
// with VACUUM INTO so committed WAL content is included, verifies the written
// archive by decrypting it, and only then publishes the output file. It never
// overwrites an existing output path.
func Create(ctx context.Context, opts CreateOptions) (CreateResult, error) {
	var result CreateResult
	if opts.OutputPath == "" {
		return result, errors.New("an output path is required")
	}
	if strings.TrimSpace(opts.DatabasePath) == "" {
		return result, errors.New("a database path is required")
	}
	if len([]byte(opts.Password)) < MinPasswordBytes {
		return result, fmt.Errorf("backup password must be at least %d bytes", MinPasswordBytes)
	}
	if _, err := os.Lstat(opts.OutputPath); err == nil {
		return result, fmt.Errorf("output path already exists: %s", opts.OutputPath)
	} else if !errors.Is(err, os.ErrNotExist) {
		return result, fmt.Errorf("inspect output path: %w", err)
	}
	outDir := filepath.Dir(opts.OutputPath)
	if st, err := os.Stat(outDir); err != nil {
		return result, fmt.Errorf("inspect output directory: %w", err)
	} else if !st.IsDir() {
		return result, fmt.Errorf("output directory is not a directory: %s", outDir)
	}
	dbInfo, err := os.Stat(opts.DatabasePath)
	if err != nil {
		return result, fmt.Errorf("inspect database: %w", err)
	}
	if !dbInfo.Mode().IsRegular() {
		return result, fmt.Errorf("database path is not a regular file: %s", opts.DatabasePath)
	}

	inputs, err := collectInputs(opts)
	if err != nil {
		return result, err
	}

	tmpDir, err := os.MkdirTemp(outDir, ".suirenx-backup-")
	if err != nil {
		return result, fmt.Errorf("create backup temporary directory: %w", err)
	}
	defer os.RemoveAll(tmpDir)

	snapshotPath := filepath.Join(tmpDir, "suirenx.db")
	if err := snapshotDatabase(ctx, opts.DatabasePath, snapshotPath); err != nil {
		return result, err
	}
	if err := os.Chmod(snapshotPath, 0o600); err != nil {
		return result, fmt.Errorf("protect snapshot file: %w", err)
	}
	info, err := os.Stat(snapshotPath)
	if err != nil {
		return result, fmt.Errorf("inspect snapshot: %w", err)
	}
	database, err := inspectSnapshot(ctx, snapshotPath)
	if err != nil {
		return result, err
	}

	now := opts.Now
	if now.IsZero() {
		now = time.Now()
	}
	now = now.UTC()
	hostname := opts.Hostname
	if hostname == "" {
		hostname, _ = os.Hostname()
	}
	productVersion := opts.ProductVersion
	if productVersion == "" {
		productVersion = suirenx.ProductVersion()
	}

	entries := make([]sourceEntry, 0, len(inputs)+1)
	entries = append(entries, sourceEntry{
		archivePath: DatabaseEntry,
		role:        RoleDatabase,
		sourcePath:  opts.DatabasePath,
		readPath:    snapshotPath,
		size:        info.Size(),
		modTime:     now,
	})
	entries = append(entries, inputs...)

	archivePath := filepath.Join(tmpDir, "backup.zip")
	if _, err := writeArchive(archivePath, opts.Password, entries, database, now, hostname, productVersion); err != nil {
		return result, err
	}
	verified, err := Verify(archivePath, opts.Password)
	if err != nil {
		return result, fmt.Errorf("verify written backup: %w", err)
	}
	if err := os.Link(archivePath, opts.OutputPath); err != nil {
		return result, fmt.Errorf("publish backup %s: %w", opts.OutputPath, err)
	}
	if err := os.Chmod(opts.OutputPath, 0o600); err != nil {
		_ = os.Remove(opts.OutputPath)
		return result, fmt.Errorf("protect backup file: %w", err)
	}
	outInfo, err := os.Stat(opts.OutputPath)
	if err != nil {
		_ = os.Remove(opts.OutputPath)
		return result, fmt.Errorf("inspect written backup: %w", err)
	}
	return CreateResult{OutputPath: opts.OutputPath, SizeBytes: outInfo.Size(), Manifest: verified}, nil
}

// collectInputs turns --env-file and every --include value into archive
// entries. Symlinks are resolved when reading; archive paths follow the path
// the operator named so a restore recreates the same layout under files/.
func collectInputs(opts CreateOptions) ([]sourceEntry, error) {
	databaseAbs, err := filepath.Abs(opts.DatabasePath)
	if err != nil {
		return nil, fmt.Errorf("resolve database path: %w", err)
	}
	databaseReal, err := filepath.EvalSymlinks(databaseAbs)
	if err != nil {
		return nil, fmt.Errorf("resolve database path: %w", err)
	}

	var entries []sourceEntry
	seenArchive := make(map[string]bool)
	seenSource := make(map[string]bool)

	add := func(archivePath, role, sourcePath, readPath string, info fs.FileInfo) error {
		if !validArchivePath(archivePath) {
			return fmt.Errorf("unsafe archive path %q", archivePath)
		}
		if seenArchive[archivePath] {
			return fmt.Errorf("duplicate archive entry %q", archivePath)
		}
		if readPath == databaseReal {
			return fmt.Errorf("include %q is the live database; pass it with --db only so it is snapshotted", sourcePath)
		}
		if seenSource[readPath] {
			return nil
		}
		seenArchive[archivePath] = true
		seenSource[readPath] = true
		entries = append(entries, sourceEntry{
			archivePath: archivePath,
			role:        role,
			sourcePath:  sourcePath,
			readPath:    readPath,
			size:        info.Size(),
			modTime:     info.ModTime(),
		})
		return nil
	}

	if opts.EnvironmentFile != "" {
		abs, err := filepath.Abs(opts.EnvironmentFile)
		if err != nil {
			return nil, fmt.Errorf("resolve environment file: %w", err)
		}
		resolved, err := filepath.EvalSymlinks(abs)
		if err != nil {
			return nil, fmt.Errorf("resolve environment file: %w", err)
		}
		info, err := os.Stat(resolved)
		if err != nil {
			return nil, fmt.Errorf("inspect environment file: %w", err)
		}
		if !info.Mode().IsRegular() {
			return nil, fmt.Errorf("environment file is not a regular file: %s", opts.EnvironmentFile)
		}
		if err := add(EnvironmentEntry, RoleEnvironment, abs, resolved, info); err != nil {
			return nil, err
		}
	}

	addInclude := func(raw string) error {
		abs, err := filepath.Abs(raw)
		if err != nil {
			return fmt.Errorf("resolve include %q: %w", raw, err)
		}
		resolved, err := filepath.EvalSymlinks(abs)
		if err != nil {
			return fmt.Errorf("resolve include %q: %w", raw, err)
		}
		info, err := os.Stat(resolved)
		if err != nil {
			return fmt.Errorf("inspect include %q: %w", raw, err)
		}
		if info.Mode().IsRegular() {
			archivePath, err := archivePathFor(abs)
			if err != nil {
				return err
			}
			return add(archivePath, RoleDeployment, abs, resolved, info)
		}
		if !info.IsDir() {
			return fmt.Errorf("include %q is not a regular file or directory", raw)
		}
		return filepath.WalkDir(resolved, func(walkPath string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if d.IsDir() {
				return nil
			}
			rel, err := filepath.Rel(resolved, walkPath)
			if err != nil {
				return err
			}
			logical := filepath.Join(abs, rel)
			readPath := walkPath
			var entryInfo fs.FileInfo
			if d.Type()&os.ModeSymlink != 0 {
				target, err := filepath.EvalSymlinks(walkPath)
				if err != nil {
					return fmt.Errorf("resolve symbolic link %q: %w", logical, err)
				}
				st, err := os.Stat(target)
				if err != nil {
					return fmt.Errorf("inspect symbolic link %q: %w", logical, err)
				}
				if !st.Mode().IsRegular() {
					return fmt.Errorf("include directory %q contains a symbolic link to a non-regular file: %s", raw, logical)
				}
				readPath = target
				entryInfo = st
			} else if d.Type().IsRegular() {
				entryInfo, err = d.Info()
				if err != nil {
					return err
				}
			} else {
				// Sockets, devices and other non-regular entries are not backup data.
				return nil
			}
			archivePath, err := archivePathFor(logical)
			if err != nil {
				return err
			}
			return add(archivePath, RoleDeployment, logical, readPath, entryInfo)
		})
	}
	for _, raw := range opts.Includes {
		if err := addInclude(raw); err != nil {
			return nil, err
		}
	}
	return entries, nil
}

// archivePathFor maps an absolute source path to a slash-separated archive
// path below files/. The separator between the logical location and the
// archive root keeps source paths reconstructable and avoids zip-slip.
func archivePathFor(abs string) (string, error) {
	cleaned := filepath.ToSlash(filepath.Clean(abs))
	cleaned = strings.TrimLeft(cleaned, "/")
	if cleaned == "" {
		return "", errors.New("cannot derive an archive path from the filesystem root")
	}
	archivePath := path.Join("files", cleaned)
	if !validArchivePath(archivePath) {
		return "", fmt.Errorf("unsupported source path %q", abs)
	}
	return archivePath, nil
}

func validArchivePath(name string) bool {
	if name == "" || strings.ContainsRune(name, 0) || strings.Contains(name, "\\") {
		return false
	}
	if strings.HasPrefix(name, "/") || path.Clean(name) != name {
		return false
	}
	if name == "." || name == ".." {
		return false
	}
	for _, part := range strings.Split(name, "/") {
		if part == "" || part == "." || part == ".." {
			return false
		}
	}
	return true
}

func snapshotDatabase(ctx context.Context, sourcePath, destinationPath string) error {
	abs, err := filepath.Abs(sourcePath)
	if err != nil {
		return fmt.Errorf("resolve database path: %w", err)
	}
	u := url.URL{Scheme: "file", Path: abs}
	q := u.Query()
	q.Set("_busy_timeout", "5000")
	u.RawQuery = q.Encode()
	db, err := sql.Open("sqlite3", u.String())
	if err != nil {
		return fmt.Errorf("open sqlite database: %w", err)
	}
	defer db.Close()
	if _, err := db.ExecContext(ctx, "VACUUM INTO ?", destinationPath); err != nil {
		return fmt.Errorf("snapshot sqlite database: %w", err)
	}
	return nil
}

func inspectSnapshot(ctx context.Context, snapshotPath string) (DatabaseInfo, error) {
	abs, err := filepath.Abs(snapshotPath)
	if err != nil {
		return DatabaseInfo{}, fmt.Errorf("resolve snapshot path: %w", err)
	}
	u := url.URL{Scheme: "file", Path: abs}
	q := u.Query()
	q.Set("mode", "ro")
	q.Set("_busy_timeout", "5000")
	u.RawQuery = q.Encode()
	db, err := sql.Open("sqlite3", u.String())
	if err != nil {
		return DatabaseInfo{}, fmt.Errorf("open snapshot: %w", err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)

	rows, err := db.QueryContext(ctx, "PRAGMA integrity_check")
	if err != nil {
		return DatabaseInfo{}, fmt.Errorf("check snapshot integrity: %w", err)
	}
	var results []string
	for rows.Next() {
		var line string
		if err := rows.Scan(&line); err != nil {
			rows.Close()
			return DatabaseInfo{}, fmt.Errorf("read snapshot integrity result: %w", err)
		}
		results = append(results, line)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return DatabaseInfo{}, fmt.Errorf("read snapshot integrity result: %w", err)
	}
	rows.Close()
	if len(results) != 1 || results[0] != "ok" {
		return DatabaseInfo{}, fmt.Errorf("snapshot integrity check failed: %s", strings.Join(results, "; "))
	}

	var tableCount int
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'").Scan(&tableCount); err != nil {
		return DatabaseInfo{}, fmt.Errorf("check schema migrations table: %w", err)
	}
	if tableCount != 1 {
		return DatabaseInfo{}, errors.New("snapshot is not a SuirenX database: schema_migrations table is missing")
	}
	rows, err = db.QueryContext(ctx, "SELECT name FROM schema_migrations ORDER BY version")
	if err != nil {
		return DatabaseInfo{}, fmt.Errorf("read schema migrations: %w", err)
	}
	migrations := make([]string, 0)
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			rows.Close()
			return DatabaseInfo{}, fmt.Errorf("read schema migration name: %w", err)
		}
		migrations = append(migrations, name)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return DatabaseInfo{}, fmt.Errorf("read schema migrations: %w", err)
	}
	rows.Close()
	return DatabaseInfo{Path: DatabaseEntry, Integrity: "ok", Migrations: migrations}, nil
}

func writeArchive(archivePath, password string, entries []sourceEntry, database DatabaseInfo, createdAt time.Time, hostname, productVersion string) (Manifest, error) {
	file, err := os.OpenFile(archivePath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return Manifest{}, fmt.Errorf("create archive: %w", err)
	}
	defer file.Close()
	zw := zip.NewWriter(file)
	manifest := Manifest{
		Format:         FormatVersion,
		CreatedAt:      createdAt.UTC().Format(time.RFC3339),
		Hostname:       hostname,
		ProductVersion: productVersion,
		Database:       database,
		Files:          make([]FileEntry, 0, len(entries)),
	}
	for _, entry := range entries {
		info, err := addEncryptedFile(zw, entry, password)
		if err != nil {
			return Manifest{}, err
		}
		manifest.Files = append(manifest.Files, info)
	}
	raw, err := json.MarshalIndent(&manifest, "", "  ")
	if err != nil {
		return Manifest{}, fmt.Errorf("encode manifest: %w", err)
	}
	raw = append(raw, '\n')
	if err := addEncryptedBytes(zw, ManifestName, password, createdAt, raw); err != nil {
		return Manifest{}, err
	}
	if err := zw.Close(); err != nil {
		return Manifest{}, fmt.Errorf("finish archive: %w", err)
	}
	if err := file.Sync(); err != nil {
		return Manifest{}, fmt.Errorf("sync archive: %w", err)
	}
	if err := file.Close(); err != nil {
		return Manifest{}, fmt.Errorf("close archive: %w", err)
	}
	return manifest, nil
}

func addEncryptedFile(zw *zip.Writer, entry sourceEntry, password string) (FileEntry, error) {
	in, err := os.Open(entry.readPath)
	if err != nil {
		return FileEntry{}, fmt.Errorf("open %s: %w", entry.sourcePath, err)
	}
	defer in.Close()
	w, err := createEncryptedWriter(zw, entry.archivePath, password, entry.modTime)
	if err != nil {
		return FileEntry{}, err
	}
	h := sha256.New()
	n, err := io.Copy(io.MultiWriter(w, h), in)
	if err != nil {
		return FileEntry{}, fmt.Errorf("write %s to archive: %w", entry.archivePath, err)
	}
	if n != entry.size {
		return FileEntry{}, fmt.Errorf("file %s changed while being backed up (read %d bytes, expected %d)", entry.sourcePath, n, entry.size)
	}
	result := FileEntry{
		Path:       entry.archivePath,
		Role:       entry.role,
		SourcePath: entry.sourcePath,
		Size:       n,
		SHA256:     hex.EncodeToString(h.Sum(nil)),
	}
	if !entry.modTime.IsZero() {
		result.ModifiedAt = entry.modTime.UTC().Format(time.RFC3339)
	}
	return result, nil
}

func addEncryptedBytes(zw *zip.Writer, name, password string, modTime time.Time, data []byte) error {
	w, err := createEncryptedWriter(zw, name, password, modTime)
	if err != nil {
		return err
	}
	if _, err := w.Write(data); err != nil {
		return fmt.Errorf("write zip entry %q: %w", name, err)
	}
	return nil
}

func createEncryptedWriter(zw *zip.Writer, name, password string, modTime time.Time) (io.Writer, error) {
	fh := &zip.FileHeader{Name: name, Method: zip.Deflate}
	fh.SetMode(0o600)
	if !modTime.IsZero() {
		fh.SetModTime(modTime)
	}
	fh.SetPassword(password)
	fh.SetEncryptionMethod(zip.AES256Encryption)
	w, err := zw.CreateHeader(fh)
	if err != nil {
		return nil, fmt.Errorf("add zip entry %q: %w", name, err)
	}
	return w, nil
}

// Verify opens the archive, decrypts every entry, and checks its manifest
// SHA-256 and size. It returns the manifest only when all entries verify.
func Verify(archivePath, password string) (Manifest, error) {
	zr, err := zip.OpenReader(archivePath)
	if err != nil {
		return Manifest{}, fmt.Errorf("open backup zip: %w", err)
	}
	defer zr.Close()
	if len(zr.File) == 0 {
		return Manifest{}, errors.New("backup zip is empty")
	}

	seen := make(map[string]bool, len(zr.File))
	var manifest Manifest
	manifestFound := false
	for _, f := range zr.File {
		if !validArchivePath(f.Name) {
			return Manifest{}, fmt.Errorf("backup zip contains unsafe path %q", f.Name)
		}
		if seen[f.Name] {
			return Manifest{}, fmt.Errorf("backup zip contains duplicate entry %q", f.Name)
		}
		seen[f.Name] = true
		if f.Name != ManifestName {
			continue
		}
		data, err := readEncryptedEntry(f, password, maxManifestBytes)
		if err != nil {
			return Manifest{}, err
		}
		if err := json.Unmarshal(data, &manifest); err != nil {
			return Manifest{}, fmt.Errorf("decode manifest: %w", err)
		}
		manifestFound = true
	}
	if !manifestFound {
		return Manifest{}, fmt.Errorf("backup zip has no %s", ManifestName)
	}
	if manifest.Format != FormatVersion {
		return Manifest{}, fmt.Errorf("unsupported backup format %q", manifest.Format)
	}
	if manifest.Database.Path != DatabaseEntry || manifest.Database.Integrity != "ok" {
		return Manifest{}, errors.New("backup manifest does not describe a verified database snapshot")
	}

	expected := make(map[string]FileEntry, len(manifest.Files))
	for _, entry := range manifest.Files {
		if !validArchivePath(entry.Path) || entry.Path == ManifestName {
			return Manifest{}, fmt.Errorf("backup manifest has invalid entry path %q", entry.Path)
		}
		if _, ok := expected[entry.Path]; ok {
			return Manifest{}, fmt.Errorf("backup manifest repeats entry %q", entry.Path)
		}
		expected[entry.Path] = entry
	}
	if _, ok := expected[DatabaseEntry]; !ok {
		return Manifest{}, errors.New("backup manifest has no database snapshot")
	}

	verified := make(map[string]bool, len(expected))
	for _, f := range zr.File {
		if f.Name == ManifestName {
			continue
		}
		entry, ok := expected[f.Name]
		if !ok {
			return Manifest{}, fmt.Errorf("backup zip contains an entry missing from the manifest: %s", f.Name)
		}
		size, sum, err := hashEncryptedEntry(f, password)
		if err != nil {
			return Manifest{}, err
		}
		if size != entry.Size {
			return Manifest{}, fmt.Errorf("entry %s has size %d, manifest says %d", f.Name, size, entry.Size)
		}
		if !strings.EqualFold(sum, entry.SHA256) {
			return Manifest{}, fmt.Errorf("entry %s failed SHA-256 verification", f.Name)
		}
		verified[f.Name] = true
	}
	for name := range expected {
		if !verified[name] {
			return Manifest{}, fmt.Errorf("backup zip is missing manifest entry %s", name)
		}
	}
	return manifest, nil
}

func requireAES256(f *zip.File) error {
	if !f.IsEncrypted() {
		return fmt.Errorf("zip entry %q is not encrypted", f.Name)
	}
	if !isAES256(f) {
		return fmt.Errorf("zip entry %q is not encrypted with AES-256", f.Name)
	}
	return nil
}

func isAES256(f *zip.File) bool {
	extra := f.Extra
	for len(extra) >= 4 {
		id := binary.LittleEndian.Uint16(extra[0:2])
		size := int(binary.LittleEndian.Uint16(extra[2:4]))
		if size > len(extra)-4 {
			return false
		}
		block := extra[4 : 4+size]
		if id == 0x9901 {
			// WinZip AES extra field: version, vendor "AE", strength (3 = AES-256), method.
			return len(block) >= 7 && block[2] == 'A' && block[3] == 'E' && block[4] == 3
		}
		extra = extra[4+size:]
	}
	return false
}

func readEncryptedEntry(f *zip.File, password string, limit int64) ([]byte, error) {
	if err := requireAES256(f); err != nil {
		return nil, err
	}
	f.SetPassword(password)
	rc, err := f.Open()
	if err != nil {
		return nil, fmt.Errorf("open encrypted entry %q (wrong password or corrupt archive): %w", f.Name, err)
	}
	data, readErr := io.ReadAll(io.LimitReader(rc, limit+1))
	closeErr := rc.Close()
	if readErr != nil {
		return nil, fmt.Errorf("decrypt entry %q (wrong password or corrupt archive): %w", f.Name, readErr)
	}
	if closeErr != nil {
		return nil, fmt.Errorf("finish entry %q: %w", f.Name, closeErr)
	}
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("entry %q exceeds the supported size", f.Name)
	}
	return data, nil
}

func hashEncryptedEntry(f *zip.File, password string) (int64, string, error) {
	if err := requireAES256(f); err != nil {
		return 0, "", err
	}
	f.SetPassword(password)
	rc, err := f.Open()
	if err != nil {
		return 0, "", fmt.Errorf("open encrypted entry %q (wrong password or corrupt archive): %w", f.Name, err)
	}
	h := sha256.New()
	n, readErr := io.Copy(h, rc)
	closeErr := rc.Close()
	if readErr != nil {
		return 0, "", fmt.Errorf("decrypt entry %q (wrong password or corrupt archive): %w", f.Name, readErr)
	}
	if closeErr != nil {
		return 0, "", fmt.Errorf("finish entry %q: %w", f.Name, closeErr)
	}
	return n, hex.EncodeToString(h.Sum(nil)), nil
}

// Extract verifies the archive and writes all entries below outDir, which
// must not exist yet. Files are created with mode 0600 and directories with
// mode 0700; nothing is written to outDir until the archive verifies.
func Extract(archivePath, outDir, password string) error {
	manifest, err := Verify(archivePath, password)
	if err != nil {
		return err
	}
	if _, err := os.Stat(outDir); err == nil {
		return fmt.Errorf("output directory already exists: %s", outDir)
	} else if !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("inspect output directory: %w", err)
	}
	parent := filepath.Dir(outDir)
	if st, err := os.Stat(parent); err != nil {
		return fmt.Errorf("inspect output parent directory: %w", err)
	} else if !st.IsDir() {
		return fmt.Errorf("output parent is not a directory: %s", parent)
	}
	tmpDir, err := os.MkdirTemp(parent, ".suirenx-restore-")
	if err != nil {
		return fmt.Errorf("create restore temporary directory: %w", err)
	}
	defer os.RemoveAll(tmpDir)

	expected := make(map[string]FileEntry, len(manifest.Files))
	for _, entry := range manifest.Files {
		expected[entry.Path] = entry
	}
	zr, err := zip.OpenReader(archivePath)
	if err != nil {
		return fmt.Errorf("open backup zip: %w", err)
	}
	defer zr.Close()
	for _, f := range zr.File {
		if !validArchivePath(f.Name) {
			return fmt.Errorf("backup zip contains unsafe path %q", f.Name)
		}
		if err := requireAES256(f); err != nil {
			return err
		}
		target := filepath.Join(tmpDir, filepath.FromSlash(f.Name))
		if err := os.MkdirAll(filepath.Dir(target), 0o700); err != nil {
			return fmt.Errorf("create restore directory for %q: %w", f.Name, err)
		}
		out, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
		if err != nil {
			return fmt.Errorf("create restored file %q: %w", f.Name, err)
		}
		f.SetPassword(password)
		rc, err := f.Open()
		if err != nil {
			out.Close()
			return fmt.Errorf("open entry %q: %w", f.Name, err)
		}
		h := sha256.New()
		n, copyErr := io.Copy(io.MultiWriter(out, h), rc)
		closeRCErr := rc.Close()
		syncErr := out.Sync()
		closeOutErr := out.Close()
		if copyErr != nil {
			return fmt.Errorf("extract entry %q: %w", f.Name, copyErr)
		}
		if closeRCErr != nil {
			return fmt.Errorf("finish entry %q: %w", f.Name, closeRCErr)
		}
		if syncErr != nil {
			return fmt.Errorf("sync restored file %q: %w", f.Name, syncErr)
		}
		if closeOutErr != nil {
			return fmt.Errorf("close restored file %q: %w", f.Name, closeOutErr)
		}
		if entry, ok := expected[f.Name]; ok {
			if n != entry.Size || !strings.EqualFold(hex.EncodeToString(h.Sum(nil)), entry.SHA256) {
				return fmt.Errorf("restored entry %q does not match the manifest", f.Name)
			}
		}
	}
	if err := os.Rename(tmpDir, outDir); err != nil {
		return fmt.Errorf("publish restored directory: %w", err)
	}
	return nil
}
