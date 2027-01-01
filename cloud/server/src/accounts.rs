use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::App;
use crate::audit;
use crate::error::{Api, Fail};
use crate::event::{Quota, normalize_account, supported, valid_account};
use crate::web::{Admin, Rows, maybe_time, time};

#[derive(Serialize, sqlx::FromRow)]
pub struct Account {
    id: i64,
    tool: String,
    account: String,
    active: bool,
    #[serde(serialize_with = "time")]
    registered_at: DateTime<Utc>,
    #[serde(serialize_with = "maybe_time")]
    quota_at: Option<DateTime<Utc>>,
    #[serde(skip)]
    quota_text: Option<String>,
    #[sqlx(skip)]
    quota: Option<Vec<Quota>>,
}

#[derive(Deserialize)]
pub struct New {
    tool: String,
    account: String,
}

#[derive(Deserialize)]
pub struct Status {
    active: bool,
}

#[derive(Deserialize)]
pub struct Confirm {
    confirm: String,
}

pub async fn list(_: Admin, State(app): State<App>) -> Api<Json<Rows<Account>>> {
    let mut rows: Vec<Account> = sqlx::query_as(
        "SELECT a.id, a.tool, a.account, a.active, a.registered_at, q.occurred_at AS quota_at,
            q.windows AS quota_text
         FROM accounts a LEFT JOIN quota q USING (tool, account) ORDER BY account",
    )
    .fetch_all(&app.db)
    .await?;
    for row in &mut rows {
        row.quota = row
            .quota_text
            .take()
            .and_then(|text| serde_json::from_str(&text).ok());
    }
    Ok(Json(Rows { rows }))
}

pub async fn add(
    admin: Admin,
    State(app): State<App>,
    body: Result<Json<New>, JsonRejection>,
) -> Api<StatusCode> {
    let Json(new) = body?;
    let tool = new.tool.trim();
    let account = normalize_account(&new.account);
    if !supported(tool) || !valid_account(&account) {
        return Err(Fail::BadRequest);
    }
    let mut tx = app.db.begin().await?;
    let done = sqlx::query(
        "INSERT INTO accounts (tool, account) VALUES ($1, $2) ON CONFLICT (tool, account) DO NOTHING",
    )
    .bind(tool)
    .bind(&account)
    .execute(&mut *tx)
    .await?;
    if done.rows_affected() == 0 {
        return Err(Fail::Conflict);
    }
    let target = format!("{tool} {account}");
    audit::record(&mut *tx, &admin.name, "akun_daftar", &target).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

pub async fn set_status(
    admin: Admin,
    State(app): State<App>,
    id: Result<Path<i64>, PathRejection>,
    body: Result<Json<Status>, JsonRejection>,
) -> Api<StatusCode> {
    let Path(id) = id?;
    let Json(Status { active }) = body?;
    let mut tx = app.db.begin().await?;
    let changed: Option<(String, String)> = sqlx::query_as(
        "UPDATE accounts SET active = $2,
            registered_at = CASE WHEN $2 THEN now() ELSE registered_at END
         WHERE id = $1 AND active <> $2 RETURNING tool, account",
    )
    .bind(id)
    .bind(active)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some((tool, account)) = changed {
        let action = if active {
            "akun_aktifkan"
        } else {
            "akun_nonaktifkan"
        };
        let target = format!("{tool} {account}");
        audit::record(&mut *tx, &admin.name, action, &target).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(
    admin: Admin,
    State(app): State<App>,
    id: Result<Path<i64>, PathRejection>,
    body: Result<Json<Confirm>, JsonRejection>,
) -> Api<StatusCode> {
    let Path(id) = id?;
    let Json(Confirm { confirm }) = body?;
    let mut tx = app.db.begin().await?;
    let (tool, account): (String, String) =
        sqlx::query_as("SELECT tool, account FROM accounts WHERE id = $1 FOR UPDATE")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or(Fail::NotFound)?;
    if normalize_account(&confirm) != account {
        return Err(Fail::ConfirmMismatch);
    }
    for sql in [
        "DELETE FROM request WHERE tool = $1 AND account = $2",
        "DELETE FROM activity WHERE tool = $1 AND account = $2",
        "DELETE FROM accounts WHERE tool = $1 AND account = $2",
    ] {
        sqlx::query(sql)
            .bind(&tool)
            .bind(&account)
            .execute(&mut *tx)
            .await?;
    }
    let target = format!("{tool} {account}");
    audit::record(&mut *tx, &admin.name, "akun_hapus", &target).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
