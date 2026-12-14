package domain_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
)

type vector struct {
	Name      string      `json:"name"`
	Tree      domain.Tree `json:"tree"`
	Canonical string      `json:"canonical"`
	Revision  string      `json:"revision"`
}

func TestCanonicalRevisionsMatchTheClient(t *testing.T) {
	t.Parallel()
	body, err := os.ReadFile(filepath.Join("testdata", "conformance.json"))
	if err != nil {
		t.Fatalf("read conformance vectors: %v", err)
	}
	var vectors []vector
	if err := json.Unmarshal(body, &vectors); err != nil {
		t.Fatalf("decode conformance vectors: %v", err)
	}
	if len(vectors) == 0 {
		t.Fatal("no conformance vectors")
	}
	for _, test := range vectors {
		t.Run(test.Name, func(t *testing.T) {
			canonical, err := domain.Canonicalize(test.Tree)
			if err != nil {
				t.Fatalf("canonicalize: %v", err)
			}
			if got, want := string(domain.CanonicalJSON(canonical)), test.Canonical; got != want {
				t.Fatalf("canonical JSON:\n got %q\nwant %q", got, want)
			}
			if got, want := domain.Revision(canonical), test.Revision; got != want {
				t.Fatalf("revision: got %s want %s", got, want)
			}
		})
	}
}

func TestEmptyTreeRevision(t *testing.T) {
	t.Parallel()
	tree, err := domain.Canonicalize(domain.EmptyTree())
	if err != nil {
		t.Fatal(err)
	}
	if got, want := domain.Revision(tree), domain.EmptyRevision(); got != want {
		t.Fatalf("empty revision: got %s want %s", got, want)
	}
}

func TestCanonicalizeRejectsUnsafeTrees(t *testing.T) {
	t.Parallel()
	blob := "sha256:" + strings.Repeat("a", 64)
	tests := []struct {
		name string
		tree domain.Tree
		want string
	}{
		{"absolute path", domain.Tree{Entries: []domain.Entry{{Path: "/etc/passwd", Blob: blob}}}, "relative"},
		{"backslash", domain.Tree{Entries: []domain.Entry{{Path: `a\b`, Blob: blob}}}, "forward slashes"},
		{"dot segment", domain.Tree{Entries: []domain.Entry{{Path: "a/../b", Blob: blob}}}, ".. segment"},
		{"empty segment", domain.Tree{Entries: []domain.Entry{{Path: "a//b", Blob: blob}}}, "empty"},
		{"duplicate path", domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob}, {Path: "a", Blob: blob}}}, "twice"},
		{"bad blob", domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: "sha256:xyz"}}}, "64 hex"},
		{"uppercase blob", domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: "sha256:" + strings.Repeat("A", 64)}}}, "lowercase"},
		{"negative size", domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob, Size: -1}}}, "bad size"},
		{"bad mode", domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob, Mode: "100600"}}}, "mode"},
		{"entry and tombstone", domain.Tree{Entries: []domain.Entry{{Path: "a", Blob: blob}}, Tombstones: []string{"a"}}, "both"},
		{"blank tombstone", domain.Tree{Tombstones: []string{""}}, "non-empty"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			_, err := domain.Canonicalize(test.tree)
			if err == nil {
				t.Fatal("expected a validation error")
			}
			if !strings.Contains(err.Error(), test.want) {
				t.Fatalf("error %q does not mention %q", err, test.want)
			}
		})
	}
}

func TestCanonicalizeNormalizes(t *testing.T) {
	t.Parallel()
	blob := "sha256:" + strings.Repeat("b", 64)
	tree, err := domain.Canonicalize(domain.Tree{
		Entries: []domain.Entry{
			{Path: "b", Blob: blob, Size: 2},
			{Path: "a", Blob: blob, Size: 1, Mode: domain.ExecMode},
		},
		Tombstones: []string{"z", "z", "a-tombstone"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := tree.Entries[0]; got.Path != "a" || got.Mode != domain.ExecMode {
		t.Fatalf("entry normalization: %+v", got)
	}
	if got := tree.Entries[1]; got.Mode != domain.FileMode {
		t.Fatalf("default mode: %+v", got)
	}
	if strings.Join(tree.Tombstones, ",") != "a-tombstone,z" {
		t.Fatalf("tombstones: %v", tree.Tombstones)
	}
}
