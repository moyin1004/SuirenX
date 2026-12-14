package transport_test

import (
	"encoding/base64"
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"

	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/cloudwego/hertz/pkg/common/ut"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/domain"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/repository"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/service"
	"github.com/moyin1004/suirenx/services/api/internal/configsync/transport"
	"github.com/moyin1004/suirenx/services/api/internal/database"
)

const adminToken = "admin-token-0123456789"

type testServer struct {
	engine *server.Hertz
}

func newTestServer(t *testing.T) *testServer {
	t.Helper()
	gormDB, err := database.Open(filepath.Join(t.TempDir(), "config-sync.db"))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := gormDB.DB()
	if err != nil {
		t.Fatalf("get sql database: %v", err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	svc, err := service.New(repository.NewSQLite(sqlDB), adminToken)
	if err != nil {
		t.Fatalf("new service: %v", err)
	}
	h := server.New(server.WithHostPorts("127.0.0.1:0"))
	transport.Register(h, svc, 0)
	return &testServer{engine: h}
}

func (s *testServer) request(t *testing.T, method, path, token, body string) *ut.ResponseRecorder {
	t.Helper()
	return ut.PerformRequest(s.engine.Engine, method, path,
		&ut.Body{Body: strings.NewReader(body), Len: len(body)},
		ut.Header{Key: "Content-Type", Value: "application/json"},
		ut.Header{Key: "Authorization", Value: "Bearer " + token},
	)
}

func decode(t *testing.T, recorder *ut.ResponseRecorder) map[string]any {
	t.Helper()
	var value map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &value); err != nil {
		t.Fatalf("decode %q: %v", recorder.Body.Bytes(), err)
	}
	return value
}

func TestProtocolEndpoints(t *testing.T) {
	api := newTestServer(t)

	var token, deviceID, revision, blob string
	data := []byte("hello")
	blob = domain.BlobID(data)
	hex := strings.TrimPrefix(blob, "sha256:")

	t.Run("space creation", func(t *testing.T) {
		response := api.request(t, "POST", "/v2/spaces", "", `{"space":"dsh/desktop"}`)
		if response.Code != 401 || response.Header().Get("WWW-Authenticate") == "" {
			t.Fatalf("missing token: %d", response.Code)
		}
		response = api.request(t, "POST", "/v2/spaces", "wrong-admin-token", `{"space":"dsh/desktop"}`)
		if response.Code != 401 {
			t.Fatalf("wrong admin token: %d", response.Code)
		}
		response = api.request(t, "POST", "/v2/spaces", adminToken, `{"space":"dsh/desktop"}`)
		if response.Code != 200 {
			t.Fatalf("create space: %d %s", response.Code, response.Body)
		}
		grant := decode(t, response)
		token, _ = grant["token"].(string)
		deviceID, _ = grant["device_id"].(string)
		if grant["space"] != "dsh/desktop" || token == "" || deviceID == "" {
			t.Fatalf("grant: %v", grant)
		}
		response = api.request(t, "POST", "/v2/spaces", adminToken, `{"space":"dsh/desktop"}`)
		if response.Code != 409 {
			t.Fatalf("duplicate space: %d", response.Code)
		}
	})

	t.Run("whoami", func(t *testing.T) {
		response := api.request(t, "GET", "/v2/whoami", token, "")
		if response.Code != 200 {
			t.Fatalf("whoami: %d %s", response.Code, response.Body)
		}
		value := decode(t, response)
		if value["space"] != "dsh/desktop" || value["device_id"] != deviceID {
			t.Fatalf("whoami body: %v", value)
		}
		response = api.request(t, "GET", "/v2/whoami", adminToken, "")
		if response.Code != 200 || decode(t, response)["space"] != nil {
			t.Fatalf("admin whoami: %d %s", response.Code, response.Body)
		}
		response = api.request(t, "GET", "/v2/whoami", "sxs_unknown", "")
		if response.Code != 401 {
			t.Fatalf("unknown token: %d", response.Code)
		}
	})

	t.Run("trees", func(t *testing.T) {
		response := api.request(t, "GET", "/v2/space?space=dsh%2Fdesktop", token, "")
		if response.Code != 200 {
			t.Fatalf("get space: %d %s", response.Code, response.Body)
		}
		value := decode(t, response)
		revision = value["revision"].(string)
		if revision != domain.EmptyRevision() {
			t.Fatalf("empty revision: %s", revision)
		}
		response = api.request(t, "GET", "/v2/space?space=dsh%2Fother", token, "")
		if response.Code != 403 {
			t.Fatalf("other space: %d", response.Code)
		}
		response = api.request(t, "GET", "/v2/space", "", "")
		if response.Code != 401 {
			t.Fatalf("missing token read: %d", response.Code)
		}
	})

	t.Run("blobs", func(t *testing.T) {
		response := api.request(t, "PUT", "/v2/blobs/"+hex, token, string(data))
		if response.Code != 204 {
			t.Fatalf("put blob: %d %s", response.Code, response.Body)
		}
		response = api.request(t, "GET", "/v2/blobs/"+hex, token, "")
		if response.Code != 200 || string(response.Body.Bytes()) != "hello" {
			t.Fatalf("get blob: %d %q", response.Code, response.Body.Bytes())
		}
		response = api.request(t, "PUT", "/v2/blobs/"+hex, token, "tampered")
		if response.Code != 400 {
			t.Fatalf("tampered blob: %d", response.Code)
		}
		response = api.request(t, "GET", "/v2/blobs/"+strings.Repeat("0", 64), token, "")
		if response.Code != 404 {
			t.Fatalf("unknown blob: %d", response.Code)
		}
	})

	t.Run("commit", func(t *testing.T) {
		body, err := json.Marshal(map[string]any{
			"protocol": domain.Protocol,
			"base":     revision,
			"entries": []map[string]any{
				{"path": "a.txt", "blob": blob, "size": len(data), "mode": "100644"},
			},
			"tombstones": []string{},
			"blobs":      map[string]string{blob: base64.StdEncoding.EncodeToString(data)},
		})
		if err != nil {
			t.Fatal(err)
		}
		response := api.request(t, "POST", "/v2/commit?space=dsh%2Fdesktop", token, string(body))
		if response.Code != 200 {
			t.Fatalf("commit: %d %s", response.Code, response.Body)
		}
		next := decode(t, response)["revision"].(string)
		if next == revision {
			t.Fatal("commit did not advance")
		}
		response = api.request(t, "GET", "/v2/space?space=dsh%2Fdesktop&revision="+next, token, "")
		if response.Code != 200 {
			t.Fatalf("read revision: %d %s", response.Code, response.Body)
		}
		if len(decode(t, response)["entries"].([]any)) != 1 {
			t.Fatalf("tree: %s", response.Body)
		}

		body, _ = json.Marshal(map[string]any{
			"protocol": domain.Protocol,
			"base":     revision,
			"entries":  []any{},
		})
		response = api.request(t, "POST", "/v2/commit?space=dsh%2Fdesktop", token, string(body))
		if response.Code != 409 || decode(t, response)["revision"] != next {
			t.Fatalf("stale commit: %d %s", response.Code, response.Body)
		}
	})

	t.Run("pairing and revocation", func(t *testing.T) {
		response := api.request(t, "POST", "/v2/pairing-codes?space=dsh%2Fdesktop", token, `{}`)
		if response.Code != 200 {
			t.Fatalf("issue code: %d %s", response.Code, response.Body)
		}
		code := decode(t, response)["code"].(string)
		response = api.request(t, "POST", "/v2/pair", "", `{"code":"`+code+`","device":"laptop"}`)
		if response.Code != 200 {
			t.Fatalf("pair: %d %s", response.Code, response.Body)
		}
		paired := decode(t, response)
		pairedToken, _ := paired["token"].(string)
		pairedDevice, _ := paired["device_id"].(string)
		response = api.request(t, "POST", "/v2/pair", "", `{"code":"`+code+`","device":"again"}`)
		if response.Code != 410 {
			t.Fatalf("reused code: %d", response.Code)
		}
		response = api.request(t, "DELETE", "/v2/devices/"+pairedDevice, pairedToken, "")
		if response.Code != 204 {
			t.Fatalf("revoke self: %d", response.Code)
		}
		response = api.request(t, "GET", "/v2/whoami", pairedToken, "")
		if response.Code != 401 {
			t.Fatalf("revoked token: %d", response.Code)
		}
	})

	t.Run("bad requests", func(t *testing.T) {
		response := api.request(t, "POST", "/v2/commit?space=dsh%2Fdesktop", token, `"not an object"`)
		if response.Code != 400 {
			t.Fatalf("malformed body: %d", response.Code)
		}
		response = api.request(t, "GET", "/v2/nope", token, "")
		if response.Code != 404 {
			t.Fatalf("unknown endpoint: %d", response.Code)
		}
		response = api.request(t, "GET", "/v2/commit", token, "")
		if response.Code != 404 && response.Code != 405 {
			t.Fatalf("wrong method: %d", response.Code)
		}
	})
}
