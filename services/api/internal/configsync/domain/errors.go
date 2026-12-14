package domain

import "errors"

// ErrNotFound is returned when a space, revision, blob, device or pairing code
// does not exist (or a revoked device no longer does).
var ErrNotFound = errors.New("not found")

// StaleError reports a commit whose base is no longer the space head.
type StaleError struct{ Head string }

func (e *StaleError) Error() string { return "commit base is stale; head is " + e.Head }

// MissingBlobError reports an entry whose blob the server does not hold.
type MissingBlobError struct{ Blob string }

func (e *MissingBlobError) Error() string { return "missing blob " + e.Blob }

// BlobSizeError reports a stored blob whose length disagrees with the entry.
type BlobSizeError struct {
	Blob     string
	Expected int64
	Actual   int64
}

func (e *BlobSizeError) Error() string {
	return "blob size mismatch for " + e.Blob
}
