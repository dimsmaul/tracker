use axum::Json;
use axum::body::{Body, to_bytes};
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode, header};
use chrono::{DateTime, SecondsFormat, Utc};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::App;
use crate::error::{Error, Res};
use crate::event::Event;
use crate::secret::sha256_hex;
use crate::store::{self, Status};

const BODY_LIMIT: usize = 4 * 1024 * 1024;

#[derive(Deserialize)]
struct Batch {
    events: Vec<Value>,
}

async fn authenticate(app: &App, headers: &HeaderMap) -> Res<(i64, String, String)> {
    let key = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(Error(StatusCode::UNAUTHORIZED))?;
    sqlx::query_as(
        "SELECT k.id, k.name, u.name FROM keys k JOIN users u ON u.id = k.user_id
         WHERE k.hash = $1 AND k.revoked_at IS NULL",
    )
    .bind(sha256_hex(key.as_bytes()))
    .fetch_optional(&app.db)
    .await?
    .ok_or(Error(StatusCode::UNAUTHORIZED))
}

pub async fn config(State(app): State<App>, headers: HeaderMap) -> Res<Json<Value>> {
    let (_, key_name, user) = authenticate(&app, &headers).await?;
    let accounts: Vec<(String, String, DateTime<Utc>)> = sqlx::query_as(
        "SELECT tool, account, registered_at FROM accounts WHERE active ORDER BY tool, account",
    )
    .fetch_all(&app.db)
    .await?;
    let accounts: Vec<Value> = accounts
        .into_iter()
        .map(|(tool, account, at)| {
            let at = at.to_rfc3339_opts(SecondsFormat::AutoSi, true);
            json!({ "tool": tool, "account": account, "registered_at": at })
        })
        .collect();
    Ok(Json(
        json!({ "user": user, "key_name": key_name, "accounts": accounts }),
    ))
}

pub async fn events(
    State(app): State<App>,
    headers: HeaderMap,
    body: Body,
) -> Res<Json<Value>> {
    let (key_id, _, _) = authenticate(&app, &headers).await?;
    let bytes = to_bytes(body, BODY_LIMIT)
        .await
        .map_err(|_| Error(StatusCode::PAYLOAD_TOO_LARGE))?;
    let batch: Batch =
        serde_json::from_slice(&bytes).map_err(|_| Error(StatusCode::BAD_REQUEST))?;
    if batch.events.is_empty() || batch.events.len() > 100 {
        return Err(Error(StatusCode::BAD_REQUEST));
    }
    let mut results = Vec::with_capacity(batch.events.len());
    for value in batch.events {
        let id = value
            .get("id")
            .and_then(Value::as_str)
            .filter(|id| id.len() == 64 && id.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')))
            .unwrap_or_default()
            .to_owned();
        let status = match serde_json::from_value::<Event>(value) {
            Ok(event) => store::save(&app.db, key_id, &event).await?,
            Err(_) => Status::Rejected,
        };
        results.push(json!({ "id": id, "status": status.as_str() }));
    }
    Ok(Json(json!({ "results": results })))
}
