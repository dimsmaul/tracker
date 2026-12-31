pub mod accounts;
pub mod api;
pub mod audit;
pub mod csv;
pub mod db;
pub mod detail;
pub mod error;
pub mod event;
pub mod filter;
pub mod keys;
pub mod login;
pub mod people;
pub mod reports;
pub mod secret;
pub mod store;
pub mod web;

use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Instant;

use axum::Router;
use axum::middleware;
use axum::routing::{any, delete, get, post};
use sqlx::PgPool;
use tower_http::services::{ServeDir, ServeFile};

use crate::error::Fail;

#[derive(Clone)]
pub struct App {
    pub db: PgPool,
    pub admin_user: Arc<str>,
    pub password_hash: Arc<str>,
    pub secure: bool,
    pub trust_proxy: bool,
    pub web_dir: Arc<Path>,
    pub attempts: Arc<Mutex<Vec<(IpAddr, Instant)>>>,
}

impl App {
    pub fn new(db: PgPool, admin_user: &str, password_hash: &str, secure: bool) -> Self {
        App {
            db,
            admin_user: admin_user.into(),
            password_hash: password_hash.into(),
            secure,
            trust_proxy: false,
            web_dir: PathBuf::from("web/dist").into(),
            attempts: Arc::default(),
        }
    }
}

pub fn router(app: App) -> Router {
    let files = ServeDir::new(&app.web_dir)
        .fallback(ServeFile::new(app.web_dir.join("index.html")));
    let unknown = || any(|| async { Fail::NotFound });
    Router::new()
        .route("/v1/config", get(api::config))
        .route("/v1/events", post(api::events))
        .route("/api/session", get(login::show))
        .route("/api/login", post(login::submit))
        .route("/api/logout", post(login::logout))
        .route("/api/options", get(filter::options))
        .route("/api/reports/accounts", get(reports::accounts))
        .route("/api/reports/daily", get(reports::daily))
        .route("/api/reports/sessions", get(reports::sessions))
        .route("/api/reports/export.csv", get(csv::export))
        .route("/api/session-detail", get(detail::show))
        .route("/api/accounts", get(accounts::list).post(accounts::add))
        .route("/api/accounts/{id}", delete(accounts::delete))
        .route("/api/accounts/{id}/active", post(accounts::set_status))
        .route("/api/people", get(people::list))
        .route("/api/teams", post(people::add_team))
        .route("/api/teams/{id}", post(people::save_team))
        .route("/api/users", post(people::add_user))
        .route("/api/users/{id}", post(people::save_user))
        .route("/api/keys", get(keys::list).post(keys::create))
        .route("/api/keys/{id}/revoke", post(keys::revoke))
        .route("/api/audit", get(audit::list))
        .route("/api", unknown())
        .route("/api/", unknown())
        .route("/api/{*rest}", unknown())
        .route("/v1", unknown())
        .route("/v1/", unknown())
        .route("/v1/{*rest}", unknown())
        .fallback_service(files)
        .layer(middleware::from_fn(web::headers))
        .with_state(app)
}
