use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::App;
use crate::audit;
use crate::error::{Api, Fail};
use crate::people::required;
use crate::secret::{sha256_hex, token};
use crate::web::{Admin, Rows, maybe_time, time};

#[derive(Serialize, sqlx::FromRow)]
pub struct Key {
    id: i64,
    user_id: i64,
    #[serde(rename = "user")]
    user_name: String,
    name: String,
    #[serde(serialize_with = "time")]
    created_at: DateTime<Utc>,
    #[serde(serialize_with = "maybe_time")]
    revoked_at: Option<DateTime<Utc>>,
    #[serde(serialize_with = "maybe_time")]
    last_data_at: Option<DateTime<Utc>>,
}

#[derive(Deserialize)]
pub struct New {
    user_id: i64,
    name: String,
}

#[derive(Serialize)]
pub struct Created {
    key: String,
}

pub async fn list(_: Admin, State(app): State<App>) -> Api<Json<Rows<Key>>> {
    let rows = sqlx::query_as(
        "SELECT k.id, k.user_id, u.name AS user_name, k.name, k.created_at, k.revoked_at,
            k.last_data_at
         FROM keys k JOIN users u ON u.id = k.user_id ORDER BY u.name, k.id",
    )
    .fetch_all(&app.db)
    .await?;
    Ok(Json(Rows { rows }))
}

pub async fn create(
    admin: Admin,
    State(app): State<App>,
    body: Result<Json<New>, JsonRejection>,
) -> Api<(StatusCode, Json<Created>)> {
    let Json(new) = body?;
    let user_id = new.user_id;
    let name = required(&new.name)?;
    let key = format!("aut_{}", token());
    let mut tx = app.db.begin().await?;
    let done = sqlx::query(
        "INSERT INTO keys (user_id, name, hash) SELECT id, $2, $3 FROM users WHERE id = $1",
    )
    .bind(user_id)
    .bind(name)
    .bind(sha256_hex(key.as_bytes()))
    .execute(&mut *tx)
    .await?;
    if done.rows_affected() == 0 {
        return Err(Fail::NotFound);
    }
    let target = format!("user {user_id}: {name}");
    audit::record(&mut *tx, &admin.name, "key_buat", &target).await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(Created { key })))
}

pub async fn revoke(
    admin: Admin,
    State(app): State<App>,
    id: Result<Path<i64>, PathRejection>,
) -> Api<StatusCode> {
    let Path(id) = id?;
    let mut tx = app.db.begin().await?;
    let name: Option<String> = sqlx::query_scalar(
        "UPDATE keys SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING name",
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(name) = name {
        let target = format!("key {id}: {name}");
        audit::record(&mut *tx, &admin.name, "key_cabut", &target).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
