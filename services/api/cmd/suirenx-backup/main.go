// Command suirenx-backup creates, verifies, and extracts encrypted backups of
// a SuirenX server deployment.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"strings"

	"golang.org/x/term"

	"github.com/moyin1004/suirenx/services/api/internal/serverbackup"
)

const usageText = `suirenx-backup creates, verifies, and extracts encrypted SuirenX server backups.

usage:
  suirenx-backup create --db PATH --out FILE [--env-file PATH] [--include PATH]...
  suirenx-backup verify --zip FILE
  suirenx-backup extract --zip FILE --out NEW_DIR

The archive is a WinZip AES-256 zip. Supply the password through
SUIRENX_BACKUP_PASSWORD, --password-file, piped stdin, or an interactive prompt.
`

type stringList []string

func (s *stringList) String() string { return strings.Join(*s, ", ") }

func (s *stringList) Set(value string) error {
	*s = append(*s, value)
	return nil
}

func main() {
	os.Exit(run(os.Args[1:]))
}

func run(args []string) int {
	if len(args) == 0 {
		fmt.Fprint(os.Stderr, usageText)
		return 2
	}
	switch args[0] {
	case "create":
		return runCreate(args[1:])
	case "verify":
		return runVerify(args[1:])
	case "extract":
		return runExtract(args[1:])
	case "help", "-h", "--help":
		fmt.Fprint(os.Stdout, usageText)
		return 0
	default:
		fmt.Fprintf(os.Stderr, "suirenx-backup: unknown command %q\n\n%s", args[0], usageText)
		return 2
	}
}

func runCreate(args []string) int {
	fs := flag.NewFlagSet("suirenx-backup create", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	db := fs.String("db", "", "path to the live SQLite database (required)")
	envFile := fs.String("env-file", "", "deployment environment file to include (for example suirenx.env)")
	var includes stringList
	fs.Var(&includes, "include", "file or directory to include; repeatable")
	out := fs.String("out", "", "path of the new encrypted zip (required; must not exist)")
	pwFile := fs.String("password-file", "", "file containing the backup password on one line")
	fs.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: suirenx-backup create --db PATH --out FILE [--env-file PATH] [--include PATH]... [--password-file FILE]")
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if fs.NArg() != 0 {
		return usageError("unexpected arguments: %s", strings.Join(fs.Args(), " "))
	}
	if *db == "" {
		return usageError("--db is required")
	}
	if *out == "" {
		return usageError("--out is required")
	}
	password, err := loadPassword(*pwFile, true)
	if err != nil {
		return fail(err)
	}
	if len([]byte(password)) < serverbackup.MinPasswordBytes {
		return fail(fmt.Errorf("backup password must be at least %d bytes", serverbackup.MinPasswordBytes))
	}
	if *envFile == "" {
		fmt.Fprintln(os.Stderr, "warning: no --env-file given; deployment secrets are not included in this backup")
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	result, err := serverbackup.Create(ctx, serverbackup.CreateOptions{
		DatabasePath:    *db,
		EnvironmentFile: *envFile,
		Includes:        includes,
		OutputPath:      *out,
		Password:        password,
	})
	if err != nil {
		return fail(fmt.Errorf("create backup: %w", err))
	}
	fmt.Fprintf(os.Stdout, "created %s (%d bytes, %d entries)\n", result.OutputPath, result.SizeBytes, len(result.Manifest.Files))
	for _, entry := range result.Manifest.Files {
		fmt.Fprintf(os.Stdout, "  %-8s %s (%d bytes)\n", entry.Role, entry.Path, entry.Size)
	}
	return 0
}

func runVerify(args []string) int {
	fs := flag.NewFlagSet("suirenx-backup verify", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	archive := fs.String("zip", "", "encrypted backup zip to verify (required)")
	pwFile := fs.String("password-file", "", "file containing the backup password on one line")
	fs.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: suirenx-backup verify --zip FILE [--password-file FILE]")
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if fs.NArg() != 0 {
		return usageError("unexpected arguments: %s", strings.Join(fs.Args(), " "))
	}
	if *archive == "" {
		return usageError("--zip is required")
	}
	password, err := loadPassword(*pwFile, false)
	if err != nil {
		return fail(err)
	}
	manifest, err := serverbackup.Verify(*archive, password)
	if err != nil {
		return fail(fmt.Errorf("verification failed: %w", err))
	}
	fmt.Fprintf(os.Stdout, "verified %s: %s, created %s, product %s\n", *archive, manifest.Format, manifest.CreatedAt, manifest.ProductVersion)
	fmt.Fprintf(os.Stdout, "database migrations: %s\n", strings.Join(manifest.Database.Migrations, ", "))
	for _, entry := range manifest.Files {
		fmt.Fprintf(os.Stdout, "  %-12s %s (%d bytes)\n", entry.Role, entry.Path, entry.Size)
	}
	return 0
}

func runExtract(args []string) int {
	fs := flag.NewFlagSet("suirenx-backup extract", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	archive := fs.String("zip", "", "encrypted backup zip to extract (required)")
	out := fs.String("out", "", "new output directory (required; must not exist)")
	pwFile := fs.String("password-file", "", "file containing the backup password on one line")
	fs.Usage = func() {
		fmt.Fprintln(os.Stderr, "usage: suirenx-backup extract --zip FILE --out NEW_DIR [--password-file FILE]")
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if fs.NArg() != 0 {
		return usageError("unexpected arguments: %s", strings.Join(fs.Args(), " "))
	}
	if *archive == "" {
		return usageError("--zip is required")
	}
	if *out == "" {
		return usageError("--out is required")
	}
	password, err := loadPassword(*pwFile, false)
	if err != nil {
		return fail(err)
	}
	if err := serverbackup.Extract(*archive, *out, password); err != nil {
		return fail(fmt.Errorf("extract backup: %w", err))
	}
	fmt.Fprintf(os.Stdout, "extracted backup to %s\n", *out)
	fmt.Fprintln(os.Stdout, "restore database/suirenx.db to a NEW path and point SUIRENX_DATABASE_PATH at it; do not mix it with the old WAL/SHM files")
	return 0
}

func usageError(format string, args ...any) int {
	fmt.Fprintf(os.Stderr, "suirenx-backup: "+format+"\n", args...)
	return 2
}

func fail(err error) int {
	fmt.Fprintf(os.Stderr, "suirenx-backup: %v\n", err)
	return 1
}

func loadPassword(passwordFile string, confirm bool) (string, error) {
	if passwordFile != "" {
		info, err := os.Stat(passwordFile)
		if err != nil {
			return "", fmt.Errorf("inspect password file: %w", err)
		}
		if info.IsDir() {
			return "", fmt.Errorf("password file is a directory: %s", passwordFile)
		}
		if info.Mode().Perm()&0o077 != 0 {
			fmt.Fprintf(os.Stderr, "warning: password file %s is readable by other users; restrict it to mode 0600\n", passwordFile)
		}
		raw, err := os.ReadFile(passwordFile)
		if err != nil {
			return "", fmt.Errorf("read password file: %w", err)
		}
		return onePasswordLine(string(raw))
	}
	if password := os.Getenv("SUIRENX_BACKUP_PASSWORD"); password != "" {
		return password, nil
	}
	if term.IsTerminal(int(os.Stdin.Fd())) {
		fmt.Fprint(os.Stderr, "Backup password: ")
		first, err := term.ReadPassword(int(os.Stdin.Fd()))
		fmt.Fprintln(os.Stderr)
		if err != nil {
			return "", fmt.Errorf("read password from terminal: %w", err)
		}
		if confirm {
			fmt.Fprint(os.Stderr, "Confirm password: ")
			second, err := term.ReadPassword(int(os.Stdin.Fd()))
			fmt.Fprintln(os.Stderr)
			if err != nil {
				return "", fmt.Errorf("read password confirmation from terminal: %w", err)
			}
			if string(first) != string(second) {
				return "", errors.New("passwords do not match")
			}
		}
		if len(first) == 0 {
			return "", errors.New("password is empty")
		}
		return string(first), nil
	}
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 256), 1<<20)
	if !scanner.Scan() {
		if err := scanner.Err(); err != nil {
			return "", fmt.Errorf("read password from stdin: %w", err)
		}
		return "", errors.New("no password: set SUIRENX_BACKUP_PASSWORD, use --password-file, or pipe one line on stdin")
	}
	password := scanner.Text()
	if scanner.Scan() {
		return "", errors.New("password input on stdin must be exactly one line")
	}
	if err := scanner.Err(); err != nil {
		return "", fmt.Errorf("read password from stdin: %w", err)
	}
	if password == "" {
		return "", errors.New("password is empty")
	}
	return password, nil
}

func onePasswordLine(raw string) (string, error) {
	raw = strings.TrimSuffix(raw, "\n")
	raw = strings.TrimSuffix(raw, "\r")
	if strings.ContainsAny(raw, "\r\n") {
		return "", errors.New("password file must contain exactly one line")
	}
	if raw == "" {
		return "", errors.New("password is empty")
	}
	return raw, nil
}
