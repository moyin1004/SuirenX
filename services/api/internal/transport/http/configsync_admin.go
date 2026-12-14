package http

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/cloudwego/hertz/pkg/protocol/consts"
	configsyncservice "github.com/moyin1004/suirenx/services/api/internal/configsync/service"
	coreservice "github.com/moyin1004/suirenx/services/api/internal/service"
)

type configSyncAdmin struct {
	service *configsyncservice.Service
	audit   *coreservice.AdminService
}

func (a *configSyncAdmin) register(h *server.Hertz) {
	h.GET("/api/v1/admin/config-sync/spaces", a.listSpaces)
	h.POST("/api/v1/admin/config-sync/spaces", a.createSpace)
	h.GET("/api/v1/admin/config-sync/space", a.spaceDetail)
	h.DELETE("/api/v1/admin/config-sync/space", a.deleteSpace)
	h.DELETE("/api/v1/admin/config-sync/file", a.deleteFile)
	h.POST("/api/v1/admin/config-sync/pairing-codes", a.issuePairingCode)
	h.DELETE("/api/v1/admin/config-sync/devices/:id", a.revokeDevice)
	h.GET("/api/v1/admin/config-sync/blob", a.downloadBlob)
}

func (a *configSyncAdmin) listSpaces(ctx context.Context, c *app.RequestContext) {
	if _, err := superadminActor(c); err != nil {
		writeM5Error(c, err)
		return
	}
	spaces, err := a.service.AdminListSpaces(ctx)
	if err != nil {
		a.writeError(c, err)
		return
	}
	c.JSON(consts.StatusOK, map[string]any{"spaces": spaces})
}

func (a *configSyncAdmin) createSpace(ctx context.Context, c *app.RequestContext) {
	actor, err := superadminActor(c)
	if err != nil {
		writeM5Error(c, err)
		return
	}
	var body struct {
		Space string `json:"space"`
	}
	if err := c.BindAndValidate(&body); err != nil {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "invalid config sync space")
		return
	}
	grant, err := a.service.AdminCreateSpace(ctx, body.Space)
	if err != nil {
		a.writeError(c, err)
		return
	}
	detail, err := a.service.AdminSpaceDetail(ctx, grant.Space)
	if err != nil {
		a.writeError(c, err)
		return
	}
	a.recordAudit(actor, "config_space", grant.Space, "CONFIG_SYNC_SPACE_CREATED")
	c.JSON(consts.StatusCreated, map[string]any{
		"space": detail,
		"grant": map[string]any{
			"space":     grant.Space,
			"token":     grant.Token,
			"device_id": grant.DeviceID,
			"scopes":    grant.Scopes,
		},
	})
}

func (a *configSyncAdmin) spaceDetail(ctx context.Context, c *app.RequestContext) {
	if _, err := superadminActor(c); err != nil {
		writeM5Error(c, err)
		return
	}
	space := c.Query("space")
	if space == "" {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "space is required")
		return
	}
	detail, err := a.service.AdminSpaceDetail(ctx, space)
	if err != nil {
		a.writeError(c, err)
		return
	}
	c.JSON(consts.StatusOK, detail)
}

func (a *configSyncAdmin) deleteSpace(ctx context.Context, c *app.RequestContext) {
	actor, err := superadminActor(c)
	if err != nil {
		writeM5Error(c, err)
		return
	}
	space := c.Query("space")
	if space == "" {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "space is required")
		return
	}
	if err := a.service.AdminDeleteSpace(ctx, space); err != nil {
		a.writeError(c, err)
		return
	}
	a.recordAudit(actor, "config_space", space, "CONFIG_SYNC_SPACE_DELETED")
	c.SetStatusCode(consts.StatusNoContent)
}

func (a *configSyncAdmin) deleteFile(ctx context.Context, c *app.RequestContext) {
	actor, err := superadminActor(c)
	if err != nil {
		writeM5Error(c, err)
		return
	}
	space := c.Query("space")
	if space == "" {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "space is required")
		return
	}
	path := c.Query("path")
	if path == "" {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "path is required")
		return
	}
	revision, err := a.service.AdminDeleteFile(ctx, space, path)
	if err != nil {
		a.writeError(c, err)
		return
	}
	a.recordAudit(actor, "config_space", space, "CONFIG_SYNC_FILE_DELETED")
	c.JSON(consts.StatusOK, map[string]any{"space": space, "path": path, "revision": revision})
}

func (a *configSyncAdmin) issuePairingCode(ctx context.Context, c *app.RequestContext) {
	actor, err := superadminActor(c)
	if err != nil {
		writeM5Error(c, err)
		return
	}
	space := c.Query("space")
	if space == "" {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "space is required")
		return
	}
	var body struct {
		TTLSeconds int `json:"ttl_seconds"`
	}
	if len(bytes.TrimSpace(c.Request.Body())) > 0 {
		if err := json.Unmarshal(c.Request.Body(), &body); err != nil {
			writeAPIError(c, consts.StatusBadRequest, "invalid_request", "invalid pairing request")
			return
		}
	}
	code, expires, err := a.service.AdminIssuePairingCode(ctx, space, body.TTLSeconds)
	if err != nil {
		a.writeError(c, err)
		return
	}
	a.recordAudit(actor, "config_space", space, "CONFIG_SYNC_PAIRING_CODE_ISSUED")
	c.Response.Header.Set("Cache-Control", "no-store")
	c.JSON(consts.StatusOK, map[string]any{
		"code":       code,
		"expires_at": expires.UTC().Format(time.RFC3339),
	})
}

func (a *configSyncAdmin) revokeDevice(ctx context.Context, c *app.RequestContext) {
	actor, err := superadminActor(c)
	if err != nil {
		writeM5Error(c, err)
		return
	}
	deviceID := c.Param("id")
	if c.Query("purge") == "true" {
		if err := a.service.AdminDeleteDevice(ctx, deviceID); err != nil {
			a.writeError(c, err)
			return
		}
		a.recordAudit(actor, "config_device", deviceID, "CONFIG_SYNC_DEVICE_DELETED")
		c.SetStatusCode(consts.StatusNoContent)
		return
	}
	if err := a.service.AdminRevokeDevice(ctx, deviceID); err != nil {
		a.writeError(c, err)
		return
	}
	a.recordAudit(actor, "config_device", deviceID, "CONFIG_SYNC_DEVICE_REVOKED")
	c.SetStatusCode(consts.StatusNoContent)
}

func (a *configSyncAdmin) downloadBlob(ctx context.Context, c *app.RequestContext) {
	if _, err := superadminActor(c); err != nil {
		writeM5Error(c, err)
		return
	}
	hash := c.Query("hash")
	if hash == "" {
		writeAPIError(c, consts.StatusBadRequest, "invalid_request", "hash is required")
		return
	}
	data, err := a.service.AdminGetBlob(ctx, hash)
	if err != nil {
		a.writeError(c, err)
		return
	}
	c.Response.Header.Set("X-Content-Type-Options", "nosniff")
	c.Data(consts.StatusOK, "application/octet-stream", data)
}

func (a *configSyncAdmin) writeError(c *app.RequestContext, err error) {
	var protocolError *configsyncservice.Error
	if !errors.As(err, &protocolError) {
		slog.Error("config-sync admin request failed", "path", string(c.Path()), "error", err)
		writeAPIError(c, consts.StatusInternalServerError, "internal_server_error", "internal server error")
		return
	}
	switch protocolError.Kind {
	case configsyncservice.KindBadRequest:
		writeAPIError(c, consts.StatusBadRequest, "invalid_config_sync_request", protocolError.Message)
	case configsyncservice.KindUnauthorized:
		writeAPIError(c, consts.StatusUnauthorized, "invalid_credentials", protocolError.Message)
	case configsyncservice.KindForbidden:
		writeAPIError(c, consts.StatusForbidden, "config_sync_forbidden", protocolError.Message)
	case configsyncservice.KindNotFound:
		writeAPIError(c, consts.StatusNotFound, "not_found", protocolError.Message)
	case configsyncservice.KindConflict:
		writeAPIError(c, consts.StatusConflict, "config_sync_conflict", protocolError.Message)
	case configsyncservice.KindGone:
		writeAPIError(c, consts.StatusGone, "config_sync_gone", protocolError.Message)
	case configsyncservice.KindRateLimited:
		writeAPIError(c, consts.StatusTooManyRequests, "too_many_attempts", protocolError.Message)
	default:
		slog.Error("config-sync admin request failed", "path", string(c.Path()), "error", err)
		writeAPIError(c, consts.StatusInternalServerError, "internal_server_error", "internal server error")
	}
}

func (a *configSyncAdmin) recordAudit(actor, targetType, targetID, action string) {
	if a.audit == nil {
		return
	}
	if err := a.audit.RecordAudit(actor, targetType, targetID, action); err != nil {
		slog.Error("record config-sync audit", "action", action, "target", targetID, "error", err)
	}
}
