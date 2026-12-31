use axum::extract::{FromRequestParts, Request};
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::Response;
use chrono::{DateTime, Utc};
use serde::{Serialize, Serializer};

use crate::App;
use crate::error::Fail;
use crate::secret::sha256_hex;

const POLICY: &str = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; \
     frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

pub struct Admin {
    pub name: String,
    pub csrf: String,
    pub token_hash: String,
}

pub fn cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|part| part.trim().split_once('='))
        .find(|(n, _)| *n == name)
        .map(|(_, v)| v.to_owned())
}

pub fn check_csrf(headers: &HeaderMap, expected: &str) -> Result<(), Fail> {
    let sent = headers.get("x-csrf-token").and_then(|v| v.to_str().ok());
    if expected.is_empty() || sent != Some(expected) {
        return Err(Fail::BadCsrf);
    }
    Ok(())
}

pub async fn session(app: &App, headers: &HeaderMap) -> Result<Option<Admin>, Fail> {
    let Some(token) = cookie(headers, "sid") else {
        return Ok(None);
    };
    let token_hash = sha256_hex(token.as_bytes());
    let csrf: Option<String> = sqlx::query_scalar(
        "SELECT csrf FROM admin_session WHERE token_hash = $1 AND expires_at > now()",
    )
    .bind(&token_hash)
    .fetch_optional(&app.db)
    .await?;
    Ok(csrf.map(|csrf| Admin {
        name: app.admin_user.to_string(),
        csrf,
        token_hash,
    }))
}

impl FromRequestParts<App> for Admin {
    type Rejection = Fail;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self, Fail> {
        let admin = session(app, &parts.headers)
            .await?
            .ok_or(Fail::Unauthenticated)?;
        if !matches!(parts.method, Method::GET | Method::HEAD) {
            check_csrf(&parts.headers, &admin.csrf)?;
        }
        Ok(admin)
    }
}

pub fn under(path: &str, root: &str) -> bool {
    path.strip_prefix(root)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

pub async fn headers(request: Request, next: Next) -> Response {
    let path = request.uri().path().to_owned();
    let mut response = next.run(request).await;
    if under(&path, "/v1") {
        return response;
    }
    let status = response.status();
    let html = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.starts_with("text/html"));
    let cache = if under(&path, "/api") || html {
        Some("no-store")
    } else if path.starts_with("/assets/")
        && (status.is_success() || status == StatusCode::NOT_MODIFIED)
    {
        Some("public, max-age=31536000, immutable")
    } else {
        None
    };
    let headers = response.headers_mut();
    if let Some(cache) = cache {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    }
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(POLICY),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    response
}

#[derive(Serialize)]
pub struct Rows<T> {
    pub rows: Vec<T>,
}

pub fn time<S: Serializer>(value: &DateTime<Utc>, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.collect_str(&value.format("%Y-%m-%dT%H:%M:%S%.3fZ"))
}

pub fn maybe_time<S: Serializer>(
    value: &Option<DateTime<Utc>>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    match value {
        Some(value) => time(value, serializer),
        None => serializer.serialize_none(),
    }
}
