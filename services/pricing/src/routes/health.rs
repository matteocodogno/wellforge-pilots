use axum::{Json, extract::State, http::StatusCode};
use serde::Serialize;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;

#[derive(Debug, Serialize, ToSchema, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Healthy,
    Unhealthy,
}

#[derive(Debug, Serialize, ToSchema, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ServiceStatus {
    Up,
    Down,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Services {
    pub database: ServiceStatus,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Health {
    pub status: Status,
    pub services: Services,
}

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(health))
}

/// Liveness plus a database round-trip. 503 when the database does not answer, so an
/// orchestrator stops routing traffic here.
#[utoipa::path(
    get,
    path = "",
    tag = "health",
    responses(
        (status = 200, description = "Service is healthy", body = Health),
        (status = 503, description = "Service is unhealthy", body = Health),
    )
)]
async fn health(State(state): State<AppState>) -> (StatusCode, Json<Health>) {
    let database = match sqlx::query("SELECT 1").execute(&state.db).await {
        Ok(_) => ServiceStatus::Up,
        Err(error) => {
            tracing::warn!(%error, "database health check failed");
            ServiceStatus::Down
        }
    };
    let (code, status) = match database {
        ServiceStatus::Up => (StatusCode::OK, Status::Healthy),
        ServiceStatus::Down => (StatusCode::SERVICE_UNAVAILABLE, Status::Unhealthy),
    };
    (
        code,
        Json(Health {
            status,
            services: Services { database },
        }),
    )
}
