package http

import (
	"context"
	"encoding/json"
	"net/url"
	"path/filepath"
	"strings"
	"testing"

	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/cloudwego/hertz/pkg/common/ut"
	"github.com/moyin1004/suirenx/services/api/internal/auth"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
	configsyncrepository "github.com/moyin1004/suirenx/services/api/internal/configsync/repository"
	configsyncservice "github.com/moyin1004/suirenx/services/api/internal/configsync/service"
	"github.com/moyin1004/suirenx/services/api/internal/database"
)

func newConfigSyncAdminTest(t *testing.T) (*server.Hertz, *configsyncservice.Service) {
	t.Helper()
	gormDB, err := database.Open(filepath.Join(t.TempDir(), "config-sync-admin.db"))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := gormDB.DB()
	if err != nil {
		t.Fatalf("get sql database: %v", err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	svc, err := configsyncservice.New(configsyncrepository.NewSQLite(sqlDB), "admin-token-0123456789")
	if err != nil {
		t.Fatalf("new config-sync service: %v", err)
	}
	h := server.New(server.WithHostPorts("127.0.0.1:0"))
	h.Use(func(ctx context.Context, c *app.RequestContext) {
		c.Set(authOwnerIDContextKey, "admin-id")
		role := auth.RoleSuperadmin
		if string(c.GetHeader("X-Test-Role")) == "USER" {
			role = auth.RoleUser
		}
		c.Set(authRoleContextKey, role)
		c.Next(ctx)
	})
	handler := &configSyncAdmin{service: svc}
	handler.register(h)
	return h, svc
}

func adminRequest(t *testing.T, h *server.Hertz, method, path, body, role string) *ut.ResponseRecorder {
	t.Helper()
	headers := []ut.Header{{Key: "Content-Type", Value: "application/json"}}
	if role != "" {
		headers = append(headers, ut.Header{Key: "X-Test-Role", Value: role})
	}
	return ut.PerformRequest(h.Engine, method, path,
		&ut.Body{Body: strings.NewReader(body), Len: len(body)}, headers...)
}

func TestConfigSyncAdminEndpoints(t *testing.T) {
	h, svc := newConfigSyncAdminTest(t)
	if response := adminRequest(t, h, "GET", "/api/v1/admin/config-sync/spaces", "", "USER"); response.Code != 403 {
		t.Fatalf("non-admin list: %d %s", response.Code, response.Body)
	}

	response := adminRequest(t, h, "POST", "/api/v1/admin/config-sync/spaces", `{"space":"dsh/desktop"}`, "")
	if response.Code != 201 {
		t.Fatalf("create space: %d %s", response.Code, response.Body)
	}
	var created map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	detail, _ := created["space"].(map[string]any)
	summary, _ := detail["space"].(map[string]any)
	grant, _ := created["grant"].(map[string]any)
	token, _ := grant["token"].(string)
	createdDevice, _ := grant["device_id"].(string)
	if summary["space"] != "dsh/desktop" || token == "" || createdDevice == "" {
		t.Fatalf("created: %s", response.Body)
	}

	response = adminRequest(t, h, "GET", "/api/v1/admin/config-sync/spaces", "", "")
	if response.Code != 200 || !strings.Contains(response.Body.String(), "dsh/desktop") {
		t.Fatalf("list spaces: %d %s", response.Code, response.Body)
	}

	response = adminRequest(t, h, "GET", "/api/v1/admin/config-sync/space?space=dsh%2Fdesktop", "", "")
	if response.Code != 200 || !strings.Contains(response.Body.String(), `"devices"`) {
		t.Fatalf("space detail: %d %s", response.Code, response.Body)
	}

	response = adminRequest(t, h, "POST", "/api/v1/admin/config-sync/pairing-codes?space=dsh%2Fdesktop", `{}`, "")
	if response.Code != 200 || !strings.Contains(response.Body.String(), `"code"`) {
		t.Fatalf("pairing code: %d %s", response.Code, response.Body)
	}

	data := []byte("admin blob")
	blob := domain.BlobID(data)
	if err := svc.PutBlob(context.Background(), token, blob, data); err != nil {
		t.Fatalf("put blob: %v", err)
	}
	response = adminRequest(t, h, "GET", "/api/v1/admin/config-sync/blob?hash="+url.QueryEscape(blob), "", "")
	if response.Code != 200 || string(response.Body.Bytes()) != "admin blob" {
		t.Fatalf("download blob: %d %q", response.Code, response.Body.Bytes())
	}

	settings := []byte("default: standard\n")
	install := []byte("{}\n")
	for _, data := range [][]byte{settings, install} {
		if err := svc.PutBlob(context.Background(), token, domain.BlobID(data), data); err != nil {
			t.Fatalf("put seed blob: %v", err)
		}
	}
	seed := domain.Tree{Entries: []domain.Entry{
		{Path: "cordis.patch.yml", Blob: domain.BlobID(settings), Size: int64(len(settings))},
		{Path: "package.json", Blob: domain.BlobID(install), Size: int64(len(install))},
	}}
	if _, err := svc.Commit(context.Background(), token, "dsh/desktop", configsyncservice.CommitRequest{Base: domain.EmptyRevision(), Tree: seed}); err != nil {
		t.Fatalf("seed commit: %v", err)
	}

	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/file?space=dsh%2Fdesktop&path=package.json", "", "")
	if response.Code != 200 || !strings.Contains(response.Body.String(), `"revision"`) {
		t.Fatalf("delete head file: %d %s", response.Code, response.Body)
	}
	var afterDelete struct {
		Entries    []domain.Entry `json:"entries"`
		Tombstones []string       `json:"tombstones"`
	}
	response = adminRequest(t, h, "GET", "/api/v1/admin/config-sync/space?space=dsh%2Fdesktop", "", "")
	if err := json.Unmarshal(response.Body.Bytes(), &afterDelete); err != nil {
		t.Fatalf("decode space detail: %v", err)
	}
	if len(afterDelete.Entries) != 1 || afterDelete.Entries[0].Path != "cordis.patch.yml" {
		t.Fatalf("entries after delete: %+v", afterDelete.Entries)
	}
	if len(afterDelete.Tombstones) != 1 || afterDelete.Tombstones[0] != "package.json" {
		t.Fatalf("tombstones after delete: %+v", afterDelete.Tombstones)
	}
	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/file?space=dsh%2Fdesktop&path=package.json", "", "")
	if response.Code != 404 {
		t.Fatalf("delete missing head file: %d %s", response.Code, response.Body)
	}
	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/file?space=dsh%2Fdesktop&path=..%2Fescape", "", "")
	if response.Code != 400 {
		t.Fatalf("delete escaping path: %d %s", response.Code, response.Body)
	}
	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/file?space=dsh%2Fdesktop&path=cordis.patch.yml", "", "USER")
	if response.Code != 403 {
		t.Fatalf("non-admin delete file: %d %s", response.Code, response.Body)
	}

	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/devices/"+createdDevice, "", "")
	if response.Code != 204 {
		t.Fatalf("revoke device: %d %s", response.Code, response.Body)
	}
	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/devices/"+createdDevice+"?purge=true", "", "")
	if response.Code != 204 {
		t.Fatalf("delete device: %d %s", response.Code, response.Body)
	}
	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/devices/"+createdDevice+"?purge=true", "", "")
	if response.Code != 404 {
		t.Fatalf("delete missing device: %d %s", response.Code, response.Body)
	}
	response = adminRequest(t, h, "DELETE", "/api/v1/admin/config-sync/space?space=dsh%2Fdesktop", "", "")
	if response.Code != 204 {
		t.Fatalf("delete space: %d %s", response.Code, response.Body)
	}
	response = adminRequest(t, h, "GET", "/api/v1/admin/config-sync/space?space=dsh%2Fdesktop", "", "")
	if response.Code != 404 {
		t.Fatalf("deleted space: %d %s", response.Code, response.Body)
	}
}
