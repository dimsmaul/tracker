use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::{Duration, Instant};

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{ConnectInfo, State};
use axum::http::{Extensions, HeaderMap, StatusCode, header};
use axum::response::{AppendHeaders, IntoResponse, Response};
use serde::{Deserialize, Serialize};

use crate::App;
use crate::audit;
use crate::error::{Api, Fail};
use crate::secret::{sha256_hex, token, verify_password};
use crate::web::{Admin, check_csrf, cookie, session};

const WINDOW: Duration = Duration::from_secs(15 * 60);
const MAX_FAILURES: usize = 10;
const MAX_FAILURES_ALL: usize = 100;

#[derive(Serialize)]
struct Session {
    admin: Option<String>,
    csrf: String,
}

#[derive(Deserialize)]
pub struct Login {
    username: String,
    password: String,
}

fn client_address(app: &App, headers: &HeaderMap, extensions: &Extensions) -> IpAddr {
    let forwarded = app
        .trust_proxy
        .then(|| headers.get_all("x-forwarded-for").iter().next_back())
        .flatten()
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.rsplit(',').next())
        .and_then(|v| v.trim().parse().ok());
    forwarded.unwrap_or_else(|| {
        extensions
            .get::<ConnectInfo<SocketAddr>>()
            .map_or(IpAddr::V4(Ipv4Addr::UNSPECIFIED), |c| c.0.ip())
    })
}

fn set_cookie(app: &App, name: &str, value: &str, max_age: u32) -> String {
    let secure = if app.secure { "; Secure" } else { "" };
    format!("{name}={value}; Path=/; HttpOnly; SameSite=Strict; Max-Age={max_age}{secure}")
}

pub async fn show(State(app): State<App>, headers: HeaderMap) -> Api<Response> {
    if let Some(admin) = session(&app, &headers).await? {
        let body = Session {
            admin: Some(admin.name),
            csrf: admin.csrf,
        };
        return Ok(Json(body).into_response());
    }
    let csrf = token();
    let cookie = set_cookie(&app, "lc", &csrf, 3600);
    let body = Session { admin: None, csrf };
    Ok((AppendHeaders([(header::SET_COOKIE, cookie)]), Json(body)).into_response())
}

pub async fn submit(
    State(app): State<App>,
    headers: HeaderMap,
    extensions: Extensions,
    body: Result<Json<Login>, JsonRejection>,
) -> Api<Response> {
    check_csrf(&headers, &cookie(&headers, "lc").unwrap_or_default())?;
    let Json(Login { username, password }) = body?;
    let address = client_address(&app, &headers, &extensions);
    let blocked = {
        let mut attempts = app.attempts.lock().unwrap_or_else(|e| e.into_inner());
        attempts.retain(|(_, at)| at.elapsed() < WINDOW);
        let blocked = attempts.len() >= MAX_FAILURES_ALL
            || attempts.iter().filter(|(a, _)| *a == address).count() >= MAX_FAILURES;
        if !blocked {
            attempts.push((address, Instant::now()));
        }
        blocked
    };
    if blocked {
        return Err(Fail::TooManyAttempts);
    }
    let hash = app.password_hash.clone();
    let password_ok = tokio::task::spawn_blocking(move || verify_password(&password, &hash))
        .await
        .map_err(|_| Fail::Internal)?;
    if !password_ok || username != *app.admin_user {
        audit::record(&app.db, "-", "login_gagal", "admin").await?;
        return Err(Fail::WrongLogin);
    }
    app.attempts
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .retain(|(a, _)| *a != address);
    let session = token();
    sqlx::query(
        "INSERT INTO admin_session (token_hash, csrf, expires_at)
         VALUES ($1, $2, now() + interval '12 hours')",
    )
    .bind(sha256_hex(session.as_bytes()))
    .bind(token())
    .execute(&app.db)
    .await?;
    audit::record(&app.db, &app.admin_user, "login", "admin").await?;
    Ok((
        StatusCode::NO_CONTENT,
        AppendHeaders([(
            header::SET_COOKIE,
            set_cookie(&app, "sid", &session, 43200),
        )]),
    )
        .into_response())
}

pub async fn logout(admin: Admin, State(app): State<App>) -> Api<Response> {
    sqlx::query("DELETE FROM admin_session WHERE token_hash = $1")
        .bind(&admin.token_hash)
        .execute(&app.db)
        .await?;
    Ok((
        StatusCode::NO_CONTENT,
        AppendHeaders([(header::SET_COOKIE, set_cookie(&app, "sid", "", 0))]),
    )
        .into_response())
}
