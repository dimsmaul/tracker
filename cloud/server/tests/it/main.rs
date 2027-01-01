mod admin;
mod api;

use axum::Router;
use std::net::SocketAddr;
use std::path::PathBuf;

use axum::body::{Body, to_bytes};
use axum::extract::ConnectInfo;
use axum::http::{HeaderMap, Method, Request, StatusCode, header};
use cloud::secret::{hash_password, sha256_hex, token};
use cloud::{App, db, router};
use serde_json::{Value, json};
use sqlx::PgPool;
use sqlx::postgres::PgConnectOptions;
use tower::ServiceExt;

const ACCOUNT: &str = "ai@kantor.example";
const PASSWORD: &str = "kata-sandi-tes";

struct Test {
    db: PgPool,
    router: Router,
}

struct Reply {
    status: StatusCode,
    headers: HeaderMap,
    body: String,
}

struct Session {
    cookie: String,
    csrf: String,
}

impl Reply {
    fn json(&self) -> Value {
        serde_json::from_str(&self.body).expect("json")
    }
}

fn scratch() -> PathBuf {
    PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(&token()[..16])
}

async fn setup() -> Test {
    build(false, scratch()).await
}

async fn setup_behind_proxy() -> Test {
    build(true, scratch()).await
}

async fn setup_web() -> Test {
    let dir = scratch();
    std::fs::create_dir_all(dir.join("assets")).expect("web dir");
    std::fs::write(dir.join("index.html"), "<!doctype html>app").expect("index");
    std::fs::write(dir.join("assets/app-1.js"), "1").expect("asset");
    build(false, dir).await
}

async fn build(trust_proxy: bool, web_dir: PathBuf) -> Test {
    let url = std::env::var("DATABASE_URL_TEST").expect("DATABASE_URL_TEST");
    let options: PgConnectOptions = url.parse().expect("database url");
    let root = PgPool::connect_with(options.clone()).await.expect("connect");
    let schema = format!("t_{}", &token()[..16]);
    sqlx::query(&format!("CREATE SCHEMA {schema}"))
        .execute(&root)
        .await
        .expect("create schema");
    let pool = db::connect(options.options([("search_path", schema.as_str())]))
        .await
        .expect("schema");
    let hash = hash_password(PASSWORD).expect("hash");
    let mut app = App::new(pool.clone(), "admin", &hash, true);
    app.trust_proxy = trust_proxy;
    app.web_dir = web_dir.into();
    let router = router(app);
    Test { db: pool, router }
}

impl Test {
    async fn send(&self, request: Request<Body>) -> Reply {
        let response = self.router.clone().oneshot(request).await.expect("response");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = to_bytes(response.into_body(), usize::MAX)
            .await
            .expect("body");
        Reply {
            status,
            headers,
            body: String::from_utf8_lossy(&bytes).into_owned(),
        }
    }

    async fn key(&self, user: &str) -> String {
        let key = format!("aut_{}", token());
        sqlx::query(
            "WITH u AS (INSERT INTO users (name) VALUES ($1) RETURNING id)
             INSERT INTO keys (user_id, name, hash) SELECT id, $1, $2 FROM u",
        )
        .bind(user)
        .bind(sha256_hex(key.as_bytes()))
        .execute(&self.db)
        .await
        .expect("key");
        key
    }

    async fn account(&self) -> i64 {
        self.register("claude_code", ACCOUNT).await
    }

    async fn register(&self, tool: &str, account: &str) -> i64 {
        sqlx::query_scalar(
            "INSERT INTO accounts (tool, account, registered_at)
             VALUES ($1, $2, '2026-01-01T00:00:00Z') RETURNING id",
        )
        .bind(tool)
        .bind(account)
        .fetch_one(&self.db)
        .await
        .expect("account")
    }

    async fn post_events(&self, key: &str, body: String) -> Reply {
        let request = Request::post("/v1/events")
            .header(header::AUTHORIZATION, format!("Bearer {key}"))
            .body(Body::from(body))
            .expect("request");
        self.send(request).await
    }

    async fn statuses(&self, key: &str, events: &[Value]) -> Vec<String> {
        let reply = self
            .post_events(key, json!({ "events": events }).to_string())
            .await;
        assert_eq!(reply.status, StatusCode::OK);
        let value: Value = serde_json::from_str(&reply.body).expect("json");
        value["results"]
            .as_array()
            .expect("results")
            .iter()
            .map(|r| r["status"].as_str().expect("status").to_owned())
            .collect()
    }

    async fn count(&self, table: &str) -> i64 {
        sqlx::query_scalar(&format!("SELECT count(*) FROM {table}"))
            .fetch_one(&self.db)
            .await
            .expect("count")
    }

    async fn get(&self, path: &str, cookie: &str) -> Reply {
        let request = Request::get(path)
            .header(header::COOKIE, cookie)
            .body(Body::empty())
            .expect("request");
        self.send(request).await
    }

    async fn api(
        &self,
        method: Method,
        path: &str,
        cookie: &str,
        csrf: Option<&str>,
        body: Option<Value>,
    ) -> Reply {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::COOKIE, cookie);
        if let Some(csrf) = csrf {
            request = request.header("x-csrf-token", csrf);
        }
        let body = match body {
            Some(body) => {
                request = request.header(header::CONTENT_TYPE, "application/json");
                Body::from(body.to_string())
            }
            None => Body::empty(),
        };
        self.send(request.body(body).expect("request")).await
    }

    async fn post(&self, s: &Session, path: &str, body: Value) -> Reply {
        self.api(Method::POST, path, &s.cookie, Some(&s.csrf), Some(body))
            .await
    }

    async fn delete(&self, s: &Session, path: &str, body: Value) -> Reply {
        self.api(Method::DELETE, path, &s.cookie, Some(&s.csrf), Some(body))
            .await
    }

    async fn attempt(&self, peer: &str, forwarded: &str, password: &str) -> Reply {
        let peer: SocketAddr = format!("{peer}:1000").parse().expect("peer");
        let request = Request::post("/api/login")
            .header(header::COOKIE, "lc=abc")
            .header("x-csrf-token", "abc")
            .header(header::CONTENT_TYPE, "application/json")
            .header("x-forwarded-for", forwarded)
            .extension(ConnectInfo(peer))
            .body(Body::from(
                json!({ "username": "admin", "password": password }).to_string(),
            ))
            .expect("request");
        self.send(request).await
    }

    async fn login(&self) -> Session {
        let body = json!({ "username": "admin", "password": PASSWORD });
        let reply = self
            .api(
                Method::POST,
                "/api/login",
                "lc=abc",
                Some("abc"),
                Some(body),
            )
            .await;
        assert_eq!(reply.status, StatusCode::NO_CONTENT);
        let set = reply.headers[header::SET_COOKIE].to_str().expect("cookie");
        assert!(set.contains("HttpOnly") && set.contains("Secure"));
        let cookie = set.split(';').next().expect("pair").to_owned();
        let csrf = sqlx::query_scalar("SELECT csrf FROM admin_session")
            .fetch_one(&self.db)
            .await
            .expect("csrf");
        Session { cookie, csrf }
    }
}

fn event(session: &str, request_id: &str, project: &str) -> Value {
    tool_event("claude_code", session, request_id, project)
}

fn tool_event(tool: &str, session: &str, request_id: &str, project: &str) -> Value {
    let id = sha256_hex(format!("{tool}\n{ACCOUNT}\n{session}\n{request_id}").as_bytes());
    json!({
        "id": id,
        "kind": "request",
        "tool": tool,
        "tool_version": "2.1.162",
        "account": ACCOUNT,
        "session_id": session,
        "occurred_at": "2026-12-31T07:02:00.000Z",
        "request": {
            "request_id": request_id, "prompt_id": "prompt-1", "provider": "anthropic", "model": "m",
            "tokens_input": 1200, "tokens_output": 300, "tokens_cache_read": 0,
            "tokens_cache_write": 0, "tokens_reasoning": null, "cost_usd_estimate": 0.0123,
            "duration_ms": 2400, "ttft_ms": 600, "status": "ok", "error": null,
            "attempt": 1, "reasoning_effort": null, "service_tier": null
        },
        "project": { "name": project, "path": "/work/p", "repo": null, "branch": "main" },
        "content": { "prompt": "halo-rahasia", "response": "jawab", "tools": [] },
        "activity": null
    })
}
