// Package domain holds the config-sync protocol values and the one canonical
// serialization both the JavaScript client and this server hash.
package domain

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

const (
	// Protocol is the wire protocol this server speaks.
	Protocol = 2

	FileMode = "100644"
	ExecMode = "100755"

	// MaxEntries bounds one tree so a single request cannot grow without bound.
	MaxEntries = 20000
	// MaxPathBytes bounds one relative path. The protocol only requires a
	// relative POSIX path; this keeps revisions and backups reasonable.
	MaxPathBytes = 4096
	// MaxSafeSize is the largest integer JavaScript represents exactly. Larger
	// sizes would make the client and server disagree about a revision.
	MaxSafeSize = 1<<53 - 1
)

var (
	emptyRevision = "sha256:" + hex.EncodeToString(sha256Sum([]byte(`{"entries":[],"tombstones":[]}`)))
)

// Entry is one file in a tree. Mode is normalized to FileMode when omitted.
type Entry struct {
	Path string `json:"path"`
	Blob string `json:"blob"`
	Size int64  `json:"size"`
	Mode string `json:"mode,omitempty"`
}

// Tree is the complete managed state of a space.
type Tree struct {
	Entries    []Entry  `json:"entries"`
	Tombstones []string `json:"tombstones"`
}

// EmptyTree returns the tree every new space starts from.
func EmptyTree() Tree {
	return Tree{Entries: []Entry{}, Tombstones: []string{}}
}

// EmptyRevision names the empty tree.
func EmptyRevision() string { return emptyRevision }

// ValidationError explains why a tree, path or blob id cannot be stored.
type ValidationError struct{ Message string }

func (e *ValidationError) Error() string { return e.Message }

func invalid(format string, args ...any) error {
	return &ValidationError{Message: fmt.Sprintf(format, args...)}
}

// CheckPath reports why path cannot be a managed relative POSIX path.
func CheckPath(path string) error {
	if path == "" {
		return invalid("a path must be a non-empty string")
	}
	if len(path) > MaxPathBytes {
		return invalid("a path is longer than %d bytes", MaxPathBytes)
	}
	if !utf8.ValidString(path) {
		return invalid("a path must be valid UTF-8")
	}
	if strings.IndexByte(path, 0) >= 0 {
		return invalid("a path must not contain NUL")
	}
	if strings.HasPrefix(path, "/") {
		return invalid("a path must be relative: %s", path)
	}
	if strings.Contains(path, `\`) {
		return invalid("a path must use forward slashes: %s", path)
	}
	for _, part := range strings.Split(path, "/") {
		if part == "" || part == "." || part == ".." {
			return invalid("a path has an empty, . or .. segment: %s", path)
		}
	}
	return nil
}

// CheckBlobID reports why id is not a canonical sha256 blob id.
func CheckBlobID(id string) error {
	if !strings.HasPrefix(id, "sha256:") {
		return invalid("a blob id must start with sha256: %s", id)
	}
	hexPart := strings.TrimPrefix(id, "sha256:")
	if len(hexPart) != 64 {
		return invalid("a blob id must carry 64 hex digits: %s", id)
	}
	for _, r := range hexPart {
		if (r < '0' || r > '9') && (r < 'a' || r > 'f') {
			return invalid("a blob id must be lowercase hex: %s", id)
		}
	}
	return nil
}

// Canonicalize validates tree and returns the normalized form used for storage,
// responses and revision calculation: entries sorted by path, mode filled in,
// tombstones deduplicated and sorted, both slices non-nil.
func Canonicalize(tree Tree) (Tree, error) {
	if len(tree.Entries) > MaxEntries {
		return Tree{}, invalid("a tree may hold at most %d entries", MaxEntries)
	}
	entries := make([]Entry, 0, len(tree.Entries))
	seen := make(map[string]struct{}, len(tree.Entries))
	for _, entry := range tree.Entries {
		if err := CheckPath(entry.Path); err != nil {
			return Tree{}, err
		}
		if _, duplicate := seen[entry.Path]; duplicate {
			return Tree{}, invalid("a tree lists the path twice: %s", entry.Path)
		}
		seen[entry.Path] = struct{}{}
		if err := CheckBlobID(entry.Blob); err != nil {
			return Tree{}, err
		}
		if entry.Size < 0 || entry.Size > MaxSafeSize {
			return Tree{}, invalid("bad size for %s", entry.Path)
		}
		switch entry.Mode {
		case "":
			entry.Mode = FileMode
		case FileMode, ExecMode:
		default:
			return Tree{}, invalid("a mode must be %s or %s: %s", FileMode, ExecMode, entry.Path)
		}
		entries = append(entries, entry)
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Path < entries[j].Path })

	tombstoneSeen := make(map[string]struct{}, len(tree.Tombstones))
	tombstones := make([]string, 0, len(tree.Tombstones))
	for _, path := range tree.Tombstones {
		if err := CheckPath(path); err != nil {
			return Tree{}, err
		}
		if _, duplicate := tombstoneSeen[path]; duplicate {
			continue
		}
		tombstoneSeen[path] = struct{}{}
		if _, conflict := seen[path]; conflict {
			return Tree{}, invalid("a path cannot be both an entry and a tombstone: %s", path)
		}
		tombstones = append(tombstones, path)
	}
	sort.Strings(tombstones)
	return Tree{Entries: entries, Tombstones: tombstones}, nil
}

// CanonicalJSON is the exact byte sequence a revision names. It mirrors
// JavaScript's JSON.stringify over canonicalized entries, including its string
// escaping, rather than encoding/json's HTML and U+2028 escaping.
func CanonicalJSON(tree Tree) []byte {
	var buffer bytes.Buffer
	buffer.WriteString(`{"entries":[`)
	for index, entry := range tree.Entries {
		if index > 0 {
			buffer.WriteByte(',')
		}
		buffer.WriteString(`{"path":`)
		appendJSONString(&buffer, entry.Path)
		buffer.WriteString(`,"blob":`)
		appendJSONString(&buffer, entry.Blob)
		buffer.WriteString(`,"size":`)
		buffer.WriteString(strconv.FormatInt(entry.Size, 10))
		buffer.WriteString(`,"mode":`)
		appendJSONString(&buffer, entry.Mode)
		buffer.WriteByte('}')
	}
	buffer.WriteString(`],"tombstones":[`)
	for index, tombstone := range tree.Tombstones {
		if index > 0 {
			buffer.WriteByte(',')
		}
		appendJSONString(&buffer, tombstone)
	}
	buffer.WriteString(`]}`)
	return buffer.Bytes()
}

// appendJSONString writes s exactly as JavaScript's JSON.stringify writes it:
// short escapes for the named controls, \u00xx for other controls, and raw
// UTF-8 for everything else. Canonicalize rejects invalid UTF-8 first.
func appendJSONString(buffer *bytes.Buffer, value string) {
	const digits = "0123456789abcdef"
	buffer.WriteByte('"')
	for _, r := range value {
		switch r {
		case '"':
			buffer.WriteString(`\"`)
		case '\\':
			buffer.WriteString(`\\`)
		case '\b':
			buffer.WriteString(`\b`)
		case '\f':
			buffer.WriteString(`\f`)
		case '\n':
			buffer.WriteString(`\n`)
		case '\r':
			buffer.WriteString(`\r`)
		case '\t':
			buffer.WriteString(`\t`)
		default:
			if r < 0x20 {
				buffer.WriteString(`\u00`)
				buffer.WriteByte(digits[(r>>4)&0xf])
				buffer.WriteByte(digits[r&0xf])
			} else {
				buffer.WriteRune(r)
			}
		}
	}
	buffer.WriteByte('"')
}

// Revision is the content address of a canonical tree.
func Revision(tree Tree) string {
	return "sha256:" + hex.EncodeToString(sha256Sum(CanonicalJSON(tree)))
}

// BlobID is the content address of one blob.
func BlobID(data []byte) string {
	return "sha256:" + hex.EncodeToString(sha256Sum(data))
}

func sha256Sum(data []byte) []byte {
	sum := sha256.Sum256(data)
	return sum[:]
}
