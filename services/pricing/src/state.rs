use sqlx::PgPool;

/// Shared by every handler. Cheap to clone: the pool is an `Arc` inside.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
}
