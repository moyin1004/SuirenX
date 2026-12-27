package http

import (
	"context"
	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/cloudwego/hertz/pkg/protocol/consts"
	handlers "github.com/moyin1004/suirenx/services/api/biz/handler/v1"
	"github.com/moyin1004/suirenx/services/api/biz/router"
	"github.com/moyin1004/suirenx/services/api/internal/auth"
	configsyncrepository "github.com/moyin1004/suirenx/services/api/internal/configsync/repository"
	configsyncservice "github.com/moyin1004/suirenx/services/api/internal/configsync/service"
	configsynctransport "github.com/moyin1004/suirenx/services/api/internal/configsync/transport"
	"github.com/moyin1004/suirenx/services/api/internal/domain"
	"github.com/moyin1004/suirenx/services/api/internal/repository"
	"github.com/moyin1004/suirenx/services/api/internal/service"
	"github.com/moyin1004/suirenx/services/api/internal/transport/http/webui"
	"gorm.io/gorm"
	"log/slog"
	"os"
	"time"
)

const (
	httpReadTimeout          = 10 * time.Second
	httpWriteTimeout         = 30 * time.Second
	httpIdleTimeout          = 60 * time.Second
	configSyncBlobGCInterval = 24 * time.Hour
	// Configuration bodies are capped at domain.MaxConfigContentBytes (10 MiB).
	// JSON can encode one byte as six bytes (for example NUL as \u0000).
	// Allow that worst-case expansion plus 2 MiB for the envelope. The decoded
	// content is still limited by the service. This wire cap applies globally,
	// including to requests buffered before authentication.
	httpMaxRequestBodySize = 6*int(domain.MaxConfigContentBytes) + (2 << 20)
)

type Server struct {
	h                 *server.Hertz
	configSyncEnabled bool
}

type ServerOption func(*Server, *server.Hertz)

func WithM5(db *gorm.DB, jwtSecret string) ServerOption {
	return func(s *Server, h *server.Hertz) {
		authService, err := auth.NewService(repository.NewGormAuthRepository(db), []byte(jwtSecret))
		if err != nil {
			panic(err)
		}
		adminUsername, adminPassword := os.Getenv("SUIRENX_ADMIN_USERNAME"), os.Getenv("SUIRENX_ADMIN_PASSWORD")
		var adminBootstrapErr error
		if adminUsername == "" || adminPassword == "" {
			adminBootstrapErr = auth.ErrAdminBootstrap
		} else if err := authService.BootstrapSuperadmin(adminUsername, adminPassword); err != nil {
			adminBootstrapErr = err
		}
		assetRepository := repository.NewGormAssetRepository(db)
		syncService := service.NewSyncService(assetRepository)
		configRepository := repository.NewGormAuthRepository(db)
		h.Use(handlers.WithSyncActions(&m5Handlers{auth: authService, sync: syncService, assets: service.NewAssetService(assetRepository), expiry: service.NewExpiryService(assetRepository), admin: service.NewAdminService(configRepository), config: service.NewConfigService(configRepository), adminBootstrapErr: adminBootstrapErr}))
		h.Use(withM5Auth(authService))
		_ = s
	}
}

// WithConfigSync mounts the generic config-sync protocol and its superadmin
// console. The admin token is configured out of band; without this option the
// endpoints are not registered at all.
func WithConfigSync(db *gorm.DB, adminToken string) ServerOption {
	return func(s *Server, h *server.Hertz) {
		s.configSyncEnabled = true
		sqlDB, err := db.DB()
		if err != nil {
			panic(err)
		}
		configService, err := configsyncservice.New(configsyncrepository.NewSQLite(sqlDB), adminToken)
		if err != nil {
			panic(err)
		}
		go runConfigSyncBlobGC(context.Background(), configService)
		configsynctransport.Register(h, configService, 0)
		admin := &configSyncAdmin{
			service: configService,
			audit:   service.NewAdminService(repository.NewGormAuthRepository(db)),
		}
		admin.register(h)
	}
}

// runConfigSyncBlobGC collects expired unreferenced blobs once at startup and
// then daily. Writes also collect transactionally, so this loop only bounds
// retention for deployments that stay idle for more than a month.
func runConfigSyncBlobGC(ctx context.Context, svc *configsyncservice.Service) {
	collect := func() {
		if err := svc.CollectBlobGarbage(ctx); err != nil {
			slog.Error("config-sync blob garbage collection failed", "error", err)
		}
	}
	collect()
	ticker := time.NewTicker(configSyncBlobGCInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			collect()
		}
	}
}

func NewServer(address string, assets *service.AssetService, options ...ServerOption) *Server {
	h := server.Default(
		server.WithHostPorts(address),
		server.WithReadTimeout(httpReadTimeout),
		server.WithWriteTimeout(httpWriteTimeout),
		server.WithIdleTimeout(httpIdleTimeout),
		server.WithMaxRequestBodySize(httpMaxRequestBodySize),
	)
	_ = assets // Kept in constructor for internal service-test compatibility.
	s := &Server{h: h}
	h.Use(withRequestContext())
	for _, option := range options {
		option(s, h)
	}
	h.GET("/api/v1/admin/config-sync/capabilities", func(_ context.Context, c *app.RequestContext) {
		if _, err := superadminActor(c); err != nil {
			writeM5Error(c, err)
			return
		}
		c.JSON(consts.StatusOK, map[string]any{"enabled": s.configSyncEnabled})
	})
	h.GET("/healthz", func(_ context.Context, c *app.RequestContext) {
		c.JSON(consts.StatusOK, map[string]any{"status": "ok", "asset_sale_price": true})
	})
	router.GeneratedRegister(h)
	webui.Register(h)
	return s
}

func (s *Server) Run() { s.h.Spin() }
