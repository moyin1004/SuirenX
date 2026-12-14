package main

import (
	"log/slog"
	"os"

	"github.com/moyin1004/suirenx/services/api/internal/database"
	"github.com/moyin1004/suirenx/services/api/internal/repository"
	"github.com/moyin1004/suirenx/services/api/internal/service"
	transport "github.com/moyin1004/suirenx/services/api/internal/transport/http"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stderr, nil)))
	databasePath := envOrDefault("SUIRENX_DATABASE_PATH", "data/suirenx.db")
	address := envOrDefault("SUIRENX_HTTP_ADDRESS", ":8888")
	jwtSecret := os.Getenv("SUIRENX_JWT_SECRET")
	if len([]byte(jwtSecret)) < 32 {
		slog.Error("invalid server configuration", "setting", "SUIRENX_JWT_SECRET", "reason", "must be at least 32 bytes")
		os.Exit(1)
	}

	db, err := database.Open(databasePath)
	if err != nil {
		slog.Error("open database", "error", err)
		os.Exit(1)
	}

	repo := repository.NewGormAssetRepository(db)
	assetService := service.NewAssetService(repo)

	options := []transport.ServerOption{transport.WithM5(db, jwtSecret)}
	if configSyncToken := os.Getenv("CONFIG_SYNC_ADMIN_TOKEN"); configSyncToken != "" {
		if len(configSyncToken) < 16 {
			slog.Error("invalid server configuration", "setting", "CONFIG_SYNC_ADMIN_TOKEN", "reason", "must be at least 16 bytes")
			os.Exit(1)
		}
		options = append(options, transport.WithConfigSync(db, configSyncToken))
	} else {
		slog.Warn("config-sync endpoints disabled", "setting", "CONFIG_SYNC_ADMIN_TOKEN")
	}
	transport.NewServer(address, assetService, options...).Run()
}

func envOrDefault(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}
