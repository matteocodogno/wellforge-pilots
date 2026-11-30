package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"
)

// Health is the body of GET /health.
type Health struct {
	Status   string            `json:"status"`
	Services map[string]string `json:"services"`
}

// pingTimeout bounds the database round-trip: a health check that hangs is worse than one
// that says "down", because the orchestrator's probe times out without a reason.
const pingTimeout = 2 * time.Second

// health is liveness plus a database round-trip: 503 when the database does not answer,
// so an orchestrator stops routing traffic here.
func health(logger *slog.Logger, db Store) handlerFunc {
	return func(w http.ResponseWriter, r *http.Request) error {
		ctx, cancel := context.WithTimeout(r.Context(), pingTimeout)
		defer cancel()
		if _, err := db.Ping(ctx); err != nil {
			logger.WarnContext(r.Context(), "database health check failed", "error", err)
			writeJSON(w, http.StatusServiceUnavailable, Health{Status: "unhealthy", Services: map[string]string{"database": "down"}})
			return nil
		}
		writeJSON(w, http.StatusOK, Health{Status: "healthy", Services: map[string]string{"database": "up"}})
		return nil
	}
}
