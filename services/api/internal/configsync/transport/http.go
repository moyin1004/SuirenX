// Package transport exposes the config-sync protocol over Hertz. The package
// owns HTTP details only; every rule lives in the service.
package transport

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"strconv"
	"strings"
	"time"

	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/cloudwego/hertz/pkg/protocol/consts"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/service"
)

const (
	maxCommitBody = 48 << 20
	defaultBlob   = 16 << 20
	pairRetry     = time.Minute
)

// Handler owns one config-sync service instance.
type Handler struct {
	service      *service.Service
	maxBlobBytes int64
}

// Register adds the v2 endpoints to an existing Hertz server.
func Register(h *server.Hertz, svc *service.Service, maxBlobBytes int64) {
	if maxBlobBytes <= 0 {
		maxBlobBytes = defaultBlob
	}
	handler := &Handler{service: svc, maxBlobBytes: maxBlobBytes}
	h.GET("/v2/whoami", handler.whoami)
	h.POST("/v2/spaces", handler.createSpace)
	h.GET("/v2/space", handler.getSpace)
	h.POST("/v2/commit", handler.commit)
	h.GET("/v2/blobs/:hex", handler.getBlob)
	h.PUT("/v2/blobs/:hex", handler.putBlob)
	h.POST("/v2/pairing-codes", handler.issuePairingCode)
	h.POST("/v2/pair", handler.pair)
	h.DELETE("/v2/devices/:id", handler.deleteDevice)
}

func (h *Handler) whoami(ctx context.Context, c *app.RequestContext) {
	identity, err := h.service.WhoAmI(ctx, bearer(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	var space *string
	if identity.Space != "" {
		value := identity.Space
		space = &value
	}
	c.JSON(consts.StatusOK, struct {
		Protocol int      `json:"protocol"`
		Space    *string  `json:"space"`
		Scopes   []string `json:"scopes"`
		DeviceID string   `json:"device_id"`
	}{domain.Protocol, space, nonNil(identity.Scopes), identity.DeviceID})
}

func (h *Handler) createSpace(ctx context.Context, c *app.RequestContext) {
	var body struct {
		Space string `json:"space"`
	}
	if !decodeJSON(c, &body, false) {
		return
	}
	grant, err := h.service.CreateSpace(ctx, bearer(c), body.Space)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	noStore(c)
	c.JSON(consts.StatusOK, grantResponse(grant))
}

func (h *Handler) getSpace(ctx context.Context, c *app.RequestContext) {
	revision, tree, err := h.service.GetTree(ctx, bearer(c), c.Query("space"), c.Query("revision"))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	c.JSON(consts.StatusOK, treeResponse(revision, tree))
}

type commitBody struct {
	Protocol   *int              `json:"protocol"`
	Base       string            `json:"base"`
	Entries    []domain.Entry    `json:"entries"`
	Tombstones []string          `json:"tombstones"`
	Blobs      map[string]string `json:"blobs"`
	Message    string            `json:"message"`
	Device     string            `json:"device"`
}

func (h *Handler) commit(ctx context.Context, c *app.RequestContext) {
	if len(c.Request.Body()) > maxCommitBody {
		writeError(c, consts.StatusRequestEntityTooLarge, "request body is too large")
		return
	}
	var body commitBody
	if !decodeJSON(c, &body, false) {
		return
	}
	if body.Protocol != nil && *body.Protocol != domain.Protocol {
		writeError(c, consts.StatusBadRequest, "unsupported protocol")
		return
	}
	revision, err := h.service.Commit(ctx, bearer(c), c.Query("space"), service.CommitRequest{
		Base:    body.Base,
		Tree:    domain.Tree{Entries: body.Entries, Tombstones: body.Tombstones},
		Inline:  body.Blobs,
		Message: body.Message,
		Device:  body.Device,
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	c.JSON(consts.StatusOK, map[string]any{"protocol": domain.Protocol, "revision": revision})
}

func (h *Handler) getBlob(ctx context.Context, c *app.RequestContext) {
	data, err := h.service.GetBlob(ctx, bearer(c), blobID(c.Param("hex")))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	c.Response.Header.Set("X-Content-Type-Options", "nosniff")
	c.Data(consts.StatusOK, "application/octet-stream", data)
}

func (h *Handler) putBlob(ctx context.Context, c *app.RequestContext) {
	data := c.Request.Body()
	if int64(len(data)) > h.maxBlobBytes {
		writeError(c, consts.StatusRequestEntityTooLarge, "blob is too large")
		return
	}
	if err := h.service.PutBlob(ctx, bearer(c), blobID(c.Param("hex")), data); err != nil {
		writeServiceError(c, err)
		return
	}
	c.SetStatusCode(consts.StatusNoContent)
}

func (h *Handler) issuePairingCode(ctx context.Context, c *app.RequestContext) {
	var body struct {
		TTLSeconds int `json:"ttl_seconds"`
	}
	if !decodeJSON(c, &body, true) {
		return
	}
	code, expires, err := h.service.IssuePairingCode(ctx, bearer(c), c.Query("space"), body.TTLSeconds)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	noStore(c)
	c.JSON(consts.StatusOK, map[string]any{
		"protocol":   domain.Protocol,
		"code":       code,
		"expires_at": expires.UTC().Format(time.RFC3339),
	})
}

func (h *Handler) pair(ctx context.Context, c *app.RequestContext) {
	var body struct {
		Code   string `json:"code"`
		Device string `json:"device"`
	}
	if !decodeJSON(c, &body, false) {
		return
	}
	grant, err := h.service.Pair(ctx, body.Code, body.Device, peer(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	noStore(c)
	c.JSON(consts.StatusOK, grantResponse(grant))
}

func (h *Handler) deleteDevice(ctx context.Context, c *app.RequestContext) {
	if err := h.service.RevokeDevice(ctx, bearer(c), c.Param("id")); err != nil {
		writeServiceError(c, err)
		return
	}
	c.SetStatusCode(consts.StatusNoContent)
}

type grantBody struct {
	Protocol int      `json:"protocol"`
	Space    string   `json:"space"`
	Token    string   `json:"token"`
	DeviceID string   `json:"device_id"`
	Scopes   []string `json:"scopes"`
}

func grantResponse(grant service.Grant) grantBody {
	return grantBody{
		Protocol: domain.Protocol,
		Space:    grant.Space,
		Token:    grant.Token,
		DeviceID: grant.DeviceID,
		Scopes:   nonNil(grant.Scopes),
	}
}

func treeResponse(revision string, tree domain.Tree) map[string]any {
	return map[string]any{
		"protocol":   domain.Protocol,
		"revision":   revision,
		"entries":    nonNil(tree.Entries),
		"tombstones": nonNil(tree.Tombstones),
	}
}

func nonNil[T any](values []T) []T {
	if values == nil {
		return []T{}
	}
	return values
}

func writeServiceError(c *app.RequestContext, err error) {
	var protocolError *service.Error
	if !errors.As(err, &protocolError) {
		slog.Error("config-sync request failed", "path", string(c.Path()), "error", err)
		writeError(c, consts.StatusInternalServerError, "internal server error")
		return
	}
	switch protocolError.Kind {
	case service.KindBadRequest:
		writeError(c, consts.StatusBadRequest, protocolError.Message)
	case service.KindUnauthorized:
		c.Response.Header.Set("WWW-Authenticate", `Bearer realm="config-sync"`)
		writeError(c, consts.StatusUnauthorized, protocolError.Message)
	case service.KindForbidden:
		writeError(c, consts.StatusForbidden, protocolError.Message)
	case service.KindNotFound:
		writeError(c, consts.StatusNotFound, protocolError.Message)
	case service.KindConflict:
		if protocolError.Head == nil {
			writeError(c, consts.StatusConflict, protocolError.Message)
			return
		}
		body := treeResponse(protocolError.HeadRevision, *protocolError.Head)
		body["error"] = protocolError.Message
		c.JSON(consts.StatusConflict, body)
	case service.KindGone:
		writeError(c, consts.StatusGone, protocolError.Message)
	case service.KindRateLimited:
		c.Response.Header.Set("Retry-After", strconv.Itoa(int(pairRetry.Seconds())))
		writeError(c, consts.StatusTooManyRequests, protocolError.Message)
	default:
		slog.Error("config-sync request failed", "path", string(c.Path()), "error", err)
		writeError(c, consts.StatusInternalServerError, "internal server error")
	}
}

func writeError(c *app.RequestContext, status int, message string) {
	c.JSON(status, map[string]any{"protocol": domain.Protocol, "error": message})
}

func noStore(c *app.RequestContext) {
	c.Response.Header.Set("Cache-Control", "no-store")
}

func bearer(c *app.RequestContext) string {
	scheme, value, found := strings.Cut(string(c.GetHeader("Authorization")), " ")
	if !found || !strings.EqualFold(scheme, "Bearer") {
		return ""
	}
	return strings.TrimSpace(value)
}

func blobID(id string) string {
	if strings.HasPrefix(id, "sha256:") {
		return id
	}
	return "sha256:" + id
}

func peer(c *app.RequestContext) string {
	address := c.RemoteAddr()
	if address == nil {
		return ""
	}
	host, _, err := net.SplitHostPort(address.String())
	if err != nil {
		return address.String()
	}
	return host
}

func decodeJSON(c *app.RequestContext, target any, allowEmpty bool) bool {
	body := bytes.TrimSpace(c.Request.Body())
	if len(body) == 0 {
		if allowEmpty {
			return true
		}
		writeError(c, consts.StatusBadRequest, "malformed JSON body")
		return false
	}
	if err := json.Unmarshal(body, target); err != nil {
		writeError(c, consts.StatusBadRequest, "malformed JSON body")
		return false
	}
	return true
}
