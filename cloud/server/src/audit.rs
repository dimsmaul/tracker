use axum::Json;
use axum::extract::State;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgExecutor;

use crate::App;
use crate::error::Api;
use crate::web::{Admin, Rows, time};

#[derive(Serialize, sqlx::FromRow)]
pub struct Entry {
    #[serde(serialize_with = "time")]
    at: DateTime<Utc>,
    admin: String,
    action: String,
    target: String,
}

pub async fn record(
    db: impl PgExecutor<'_>,
    admin: &str,
    action: &str,
    target: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO audit (admin, action, target) VALUES ($1, $2, $3)")
        .bind(admin)
        .bind(action)
        .bind(target)
        .execute(db)
        .await?;
    Ok(())
}

pub async fn list(_: Admin, State(app): State<App>) -> Api<Json<Rows<Entry>>> {
    let rows =
        sqlx::query_as("SELECT at, admin, action, target FROM audit ORDER BY id DESC LIMIT 500")
            .fetch_all(&app.db)
            .await?;
    Ok(Json(Rows { rows }))
}
