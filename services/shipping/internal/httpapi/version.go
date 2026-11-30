package httpapi

import "net/http"

// ServiceName is the name GET /version reports.
const ServiceName = "shipping"

// Version is the build's version, set at link time:
//
//	go build -ldflags "-X shipping/internal/httpapi.Version=1.2.3" ./cmd/server
//
// SPIKE: `mise run build` does not inject it yet, so a local build reports "dev".
var Version = "dev"

// VersionInfo is the body of GET /version.
type VersionInfo struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

func version() handlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) error {
		writeJSON(w, http.StatusOK, VersionInfo{Name: ServiceName, Version: Version})
		return nil
	}
}
