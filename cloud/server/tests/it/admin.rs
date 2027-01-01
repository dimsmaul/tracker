use axum::http::{Method, StatusCode, header};
use cloud::secret::sha256_hex;
use serde_json::{Value, json};

use crate::{ACCOUNT, PASSWORD, Reply, event, setup, setup_behind_proxy, setup_web, tool_event};

const GETS: [&str; 10] = [
    "/api/options",
    "/api/reports/accounts",
    "/api/reports/daily",
    "/api/reports/sessions",
    "/api/reports/export.csv?kind=accounts",
    "/api/session-detail?key=1&tool=codex&session=s",
    "/api/accounts",
    "/api/people",
    "/api/keys",
    "/api/audit",
];

const WRITES: [(Method, &str); 9] = [
    (Method::POST, "/api/logout"),
    (Method::POST, "/api/accounts"),
    (Method::POST, "/api/accounts/1/active"),
    (Method::DELETE, "/api/accounts/1"),
    (Method::POST, "/api/teams"),
    (Method::POST, "/api/teams/1"),
    (Method::POST, "/api/users"),
    (Method::POST, "/api/users/1"),
    (Method::POST, "/api/keys"),
];

const REVOKE: (Method, &str) = (Method::POST, "/api/keys/1/revoke");

fn writes() -> impl Iterator<Item = (Method, &'static str)> {
    WRITES.into_iter().chain([REVOKE])
}

fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    assert_eq!(reply.status, status, "{}", reply.body);
    assert_eq!(reply.json(), json!({ "error": code }));
}

#[tokio::test]
async fn api_needs_a_session() {
    let t = setup().await;
    for path in GETS {
        let reply = t.get(path, "").await;
        assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
        assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
        let stale = t.get(path, "sid=abc").await;
        assert_error(&stale, StatusCode::UNAUTHORIZED, "unauthenticated");
    }
    for (method, path) in writes() {
        let reply = t.api(method, path, "", Some("abc"), None).await;
        assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
    }
}

#[tokio::test]
async fn writes_without_the_csrf_token_are_refused() {
    let t = setup().await;
    let account = t.account().await;
    t.key("A").await;
    let s = t.login().await;
    let body = json!({
        "tool": "codex", "account": "a@b.example", "active": false, "confirm": ACCOUNT,
        "name": "x", "team_id": null, "user_id": 1
    });
    for (method, path) in writes() {
        let path = path.replace("accounts/1", &format!("accounts/{account}"));
        for csrf in [None, Some("abc"), Some("")] {
            let reply = t
                .api(method.clone(), &path, &s.cookie, csrf, Some(body.clone()))
                .await;
            assert_error(&reply, StatusCode::FORBIDDEN, "bad_csrf");
        }
    }
    assert_eq!(t.count("accounts WHERE active").await, 1);
    assert_eq!(t.count("teams").await, 0);
    assert_eq!(t.count("users").await, 1);
    assert_eq!(t.count("keys WHERE revoked_at IS NULL").await, 1);
    assert_eq!(t.count("admin_session").await, 1);
    let login = json!({ "username": "admin", "password": PASSWORD });
    for (cookie, csrf) in [
        ("lc=abc", None),
        ("lc=abc", Some("abd")),
        ("", Some("abc")),
        ("lc=", Some("")),
    ] {
        let reply = t
            .api(
                Method::POST,
                "/api/login",
                cookie,
                csrf,
                Some(login.clone()),
            )
            .await;
        assert_error(&reply, StatusCode::FORBIDDEN, "bad_csrf");
    }
    assert_eq!(t.count("admin_session").await, 1);
}

#[tokio::test]
async fn session_login_and_logout() {
    let t = setup().await;
    let before = t.get("/api/session", "").await;
    assert_eq!(before.status, StatusCode::OK);
    let set = before.headers[header::SET_COOKIE].to_str().expect("cookie");
    for part in ["lc=", "HttpOnly", "SameSite=Strict", "Secure"] {
        assert!(set.contains(part), "{set}");
    }
    let lc = set.split(';').next().expect("pair").to_owned();
    let token = before.json()["csrf"].as_str().expect("csrf").to_owned();
    assert_eq!(before.json()["admin"], Value::Null);
    assert_eq!(lc, format!("lc={token}"));
    let wrong = json!({ "username": "admin", "password": "salah" });
    let reply = t
        .api(Method::POST, "/api/login", &lc, Some(&token), Some(wrong))
        .await;
    assert_error(&reply, StatusCode::UNAUTHORIZED, "wrong_login");
    let s = t.login().await;
    let after = t.get("/api/session", &s.cookie).await;
    assert_eq!(after.json(), json!({ "admin": "admin", "csrf": s.csrf }));
    assert_ne!(s.csrf, token);
    let out = t
        .api(Method::POST, "/api/logout", &s.cookie, Some(&s.csrf), None)
        .await;
    assert_eq!(out.status, StatusCode::NO_CONTENT);
    let cleared = out.headers[header::SET_COOKIE].to_str().expect("cookie");
    assert!(cleared.starts_with("sid=;") && cleared.contains("Max-Age=0"));
    let reply = t.get("/api/accounts", &s.cookie).await;
    assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
    assert_eq!(t.count("audit WHERE action = 'login_gagal'").await, 1);
    assert_eq!(t.count("audit WHERE action = 'login'").await, 1);
}

#[tokio::test]
async fn credential_like_accounts_are_refused() {
    let t = setup().await;
    let s = t.login().await;
    for account in [
        "sk-abc",
        "ghp_abc",
        "gho_abc",
        "github_pat_abc",
        "eyJabc",
        "aut_abc",
        "a b",
    ] {
        let body = json!({ "tool": "codex", "account": account });
        let reply = t.post(&s, "/api/accounts", body).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "bad_request");
    }
    assert_eq!(t.count("accounts").await, 0);
    let body = json!({ "tool": "codex", "account": "Dimas" });
    let reply = t.post(&s, "/api/accounts", body.clone()).await;
    assert_eq!(reply.status, StatusCode::CREATED);
    assert_eq!(t.count("accounts WHERE account = 'dimas'").await, 1);
    let again = t.post(&s, "/api/accounts", body).await;
    assert_error(&again, StatusCode::CONFLICT, "conflict");
    assert_eq!(t.count("audit WHERE action = 'akun_daftar'").await, 1);
}

#[tokio::test]
async fn deleting_an_account_removes_everything() {
    let t = setup().await;
    let id = t.account().await;
    let key = t.key("A").await;
    t.statuses(&key, &[event("s", "r", "p")]).await;
    let s = t.login().await;
    let path = format!("/api/accounts/{id}");
    let reply = t.delete(&s, &path, json!({ "confirm": "salah" })).await;
    assert_error(&reply, StatusCode::BAD_REQUEST, "confirm_mismatch");
    for table in ["accounts", "request", "content"] {
        assert_eq!(t.count(table).await, 1);
    }
    assert_eq!(t.count("audit WHERE action = 'akun_hapus'").await, 0);
    let reply = t.delete(&s, &path, json!({ "confirm": ACCOUNT })).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    for table in ["accounts", "request", "content", "activity"] {
        assert_eq!(t.count(table).await, 0);
    }
    assert_eq!(t.count("audit WHERE action = 'akun_hapus'").await, 1);
    let gone = t.delete(&s, &path, json!({ "confirm": ACCOUNT })).await;
    assert_error(&gone, StatusCode::NOT_FOUND, "not_found");
}

#[tokio::test]
async fn deleting_one_pair_keeps_the_other() {
    let t = setup().await;
    let codex = t.register("codex", ACCOUNT).await;
    t.account().await;
    let key = t.key("A").await;
    let events = [event("s", "r", "p"), tool_event("codex", "s", "r", "p")];
    assert_eq!(t.statuses(&key, &events).await, ["accepted", "accepted"]);
    let s = t.login().await;
    let path = format!("/api/accounts/{codex}");
    let reply = t.delete(&s, &path, json!({ "confirm": ACCOUNT })).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    for table in ["accounts", "request"] {
        let kept = format!("{table} WHERE tool = 'claude_code'");
        assert_eq!(t.count(table).await, 1);
        assert_eq!(t.count(&kept).await, 1);
    }
    assert_eq!(t.count("content").await, 1);
}

#[tokio::test]
async fn deactivation_keeps_data() {
    let t = setup().await;
    let id = t.account().await;
    let key = t.key("A").await;
    t.statuses(&key, &[event("s", "r", "p")]).await;
    let s = t.login().await;
    let path = format!("/api/accounts/{id}/active");
    let reply = t.post(&s, &path, json!({ "active": false })).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(t.count("request").await, 1);
    assert_eq!(
        t.statuses(&key, &[event("s", "r2", "p")]).await,
        ["rejected"]
    );
    let list = t.get("/api/accounts", &s.cookie).await.json();
    assert_eq!(
        list,
        json!({ "rows": [{
            "id": id, "tool": "claude_code", "account": ACCOUNT, "active": false,
            "registered_at": "2026-01-01T00:00:00.000Z", "quota": null, "quota_at": null
        }] })
    );
    let reply = t.post(&s, &path, json!({ "active": true })).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    for action in ["akun_nonaktifkan", "akun_aktifkan"] {
        let entry = format!("audit WHERE action = '{action}'");
        assert_eq!(t.count(&entry).await, 1);
    }
}

#[tokio::test]
async fn people_and_keys_are_managed_and_audited() {
    let t = setup().await;
    let s = t.login().await;
    for name in ["Engineering", "Ops"] {
        let reply = t.post(&s, "/api/teams", json!({ "name": name })).await;
        assert_eq!(reply.status, StatusCode::CREATED);
    }
    let duplicate = t.post(&s, "/api/teams", json!({ "name": "Ops" })).await;
    assert_error(&duplicate, StatusCode::CONFLICT, "conflict");
    let empty = t.post(&s, "/api/teams", json!({ "name": "  " })).await;
    assert_error(&empty, StatusCode::BAD_REQUEST, "bad_request");
    let people = t.get("/api/people", &s.cookie).await.json();
    let team = people["teams"][0]["id"].as_i64().expect("team");
    let other = format!("/api/teams/{}", people["teams"][1]["id"]);
    let clash = t.post(&s, &other, json!({ "name": "Engineering" })).await;
    assert_error(&clash, StatusCode::CONFLICT, "conflict");
    let renamed = t.post(&s, &other, json!({ "name": "Operasi" })).await;
    assert_eq!(renamed.status, StatusCode::NO_CONTENT);
    let body = json!({ "name": "Dimas", "team_id": team });
    let reply = t.post(&s, "/api/users", body).await;
    assert_eq!(reply.status, StatusCode::CREATED);
    let people = t.get("/api/people", &s.cookie).await.json();
    let user = people["users"][0]["id"].as_i64().expect("user");
    assert_eq!(people["users"][0]["team_id"], team);
    let body = json!({ "name": "Dimas M", "team_id": null });
    let reply = t.post(&s, &format!("/api/users/{user}"), body).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    let body = json!({ "user_id": user, "name": "laptop" });
    let created = t.post(&s, "/api/keys", body).await;
    assert_eq!(created.status, StatusCode::CREATED);
    let secret = created.json()["key"].as_str().expect("key").to_owned();
    assert!(secret.starts_with("aut_"));
    let stored = format!("keys WHERE hash = '{}'", sha256_hex(secret.as_bytes()));
    assert_eq!(t.count(&stored).await, 1);
    let body = json!({ "user_id": user + 100, "name": "laptop" });
    let missing = t.post(&s, "/api/keys", body).await;
    assert_error(&missing, StatusCode::NOT_FOUND, "not_found");
    let list = t.get("/api/keys", &s.cookie).await;
    assert!(!list.body.contains(&secret));
    let row = list.json()["rows"][0].clone();
    assert_eq!(row["user"], "Dimas M");
    assert_eq!(row["revoked_at"], Value::Null);
    assert_eq!(row["last_data_at"], Value::Null);
    let revoke = format!("/api/keys/{}/revoke", row["id"]);
    for _ in 0..2 {
        let reply = t
            .api(Method::POST, &revoke, &s.cookie, Some(&s.csrf), None)
            .await;
        assert_eq!(reply.status, StatusCode::NO_CONTENT);
    }
    let audit = t.get("/api/audit", &s.cookie).await.json();
    let actions: Vec<&str> = audit["rows"]
        .as_array()
        .expect("rows")
        .iter()
        .map(|r| r["action"].as_str().expect("action"))
        .collect();
    assert_eq!(
        actions,
        [
            "key_cabut",
            "key_buat",
            "user_ubah",
            "user_tambah",
            "tim_ubah",
            "tim_tambah",
            "tim_tambah",
            "login"
        ]
    );
    assert_eq!(audit["rows"][0]["admin"], "admin");
    assert!(audit["rows"][0]["at"].as_str().expect("at").ends_with('Z'));
}

#[tokio::test]
async fn chat_view_is_audited_and_returned_as_json() {
    let t = setup().await;
    t.account().await;
    let key = t.key("A").await;
    t.statuses(&key, &[event("s", "r", "<script>")]).await;
    let s = t.login().await;
    let key_id: i64 = sqlx::query_scalar("SELECT id FROM keys")
        .fetch_one(&t.db)
        .await
        .expect("key id");
    let path = format!("/api/session-detail?key={key_id}&tool=claude_code&session=s");
    let reply = t.get(&path, &s.cookie).await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.headers[header::CONTENT_TYPE], "application/json");
    assert_eq!(reply.headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
    let request = reply.json()["requests"][0].clone();
    assert_eq!(request["prompt"], "halo-rahasia");
    assert_eq!(request["prompt_id"], "prompt-1");
    assert_eq!(request["project"], "<script>");
    assert_eq!(request["tools"], Value::Null);
    assert_eq!(request["occurred_at"], "2026-12-31T07:02:00.000Z");
    assert_eq!(t.count("audit WHERE action = 'lihat_chat'").await, 1);
    sqlx::query("UPDATE content SET tools = '[{\"name\":\"Read\",\"input\":{\"a\":1}}]'")
        .execute(&t.db)
        .await
        .expect("tools");
    let request = t.get(&path, &s.cookie).await.json()["requests"][0].clone();
    assert_eq!(request["tools"][0]["input"], json!({ "a": 1 }));
    sqlx::query("DELETE FROM content")
        .execute(&t.db)
        .await
        .expect("drop content");
    let request = t.get(&path, &s.cookie).await.json()["requests"][0].clone();
    assert_eq!(request["prompt"], Value::Null);
    assert_eq!(t.count("audit WHERE action = 'lihat_chat'").await, 2);
    let empty = format!("/api/session-detail?key={key_id}&tool=claude_code&session=x");
    let reply = t.get(&empty, &s.cookie).await;
    assert_error(&reply, StatusCode::NOT_FOUND, "not_found");
    let reply = t.get("/api/session-detail?key=x", &s.cookie).await;
    assert_error(&reply, StatusCode::BAD_REQUEST, "bad_request");
}

#[tokio::test]
async fn reports_keep_null_apart_from_zero() {
    let t = setup().await;
    t.account().await;
    let key = t.key("A").await;
    let at = "2026-12-31T07:03:00.000Z";
    let id = sha256_hex(
        format!("claude_code\n{ACCOUNT}\ns\ncommits\n{at}\n{at}").as_bytes(),
    );
    let activity = json!({
        "id": id, "kind": "activity", "tool": "claude_code", "account": ACCOUNT,
        "session_id": "s", "occurred_at": at,
        "activity": { "metric": "commits", "value": 0, "window_start": at }
    });
    let events = [event("s", "r", "p"), activity];
    assert_eq!(t.statuses(&key, &events).await, ["accepted", "accepted"]);
    let s = t.login().await;
    for kind in ["accounts", "daily"] {
        let path = format!("/api/reports/{kind}");
        let row = t.get(&path, &s.cookie).await.json()["rows"][0].clone();
        assert_eq!(row["tokens_cache_read"], json!(0), "{kind}");
        assert_eq!(row["tokens_reasoning"], Value::Null, "{kind}");
        assert_eq!(row["tokens_input"], json!(1200), "{kind}");
    }
    let daily = t.get("/api/reports/daily", &s.cookie).await.json()["rows"][0].clone();
    assert_eq!(daily["day"], "2026-12-31");
    assert_eq!(daily["commits"], json!(0));
    assert_eq!(daily["lines_added"], Value::Null);
    assert_eq!(daily["active_seconds"], Value::Null);
    assert_eq!(daily["projects"], json!(["p"]));
    let session = t.get("/api/reports/sessions", &s.cookie).await.json()["rows"][0].clone();
    assert_eq!(session["models"], json!(["m"]));
    assert_eq!(session["requests"], json!(1));
    assert_eq!(session["last_active_at"], at);
    for kind in ["accounts", "daily", "sessions"] {
        let path = format!("/api/reports/export.csv?kind={kind}");
        let reply = t.get(&path, &s.cookie).await;
        assert_eq!(reply.status, StatusCode::OK);
        assert!(reply.body.contains("\"0.0123\""), "{kind}");
    }
    let csv = t
        .get("/api/reports/export.csv?kind=sessions", &s.cookie)
        .await;
    assert!(csv.body.contains("\"2026-12-31 14:02 WIB\""));
}

#[tokio::test]
async fn invalid_filters_are_refused() {
    let t = setup().await;
    let s = t.login().await;
    for kind in [
        "accounts?",
        "daily?",
        "sessions?",
        "export.csv?kind=daily&",
    ] {
        for filter in [
            "from=abc",
            "to=2026-13-01",
            "from=-001-01-01",
            "team=x",
            "user=1.5",
            "tool=nope",
            "account=%00",
            "project=%00",
        ] {
            let path = format!("/api/reports/{kind}{filter}");
            let reply = t.get(&path, &s.cookie).await;
            assert_error(&reply, StatusCode::BAD_REQUEST, "bad_request");
        }
        let all = "from=2026-01-01&to=2026-12-31&team=1&user=1&account=a&tool=codex&project=p";
        for filter in [all, "from=&to=&team=&user=&account=&tool=&project="] {
            let path = format!("/api/reports/{kind}{filter}");
            assert_eq!(t.get(&path, &s.cookie).await.status, StatusCode::OK);
        }
    }
    for path in [
        "/api/reports/export.csv",
        "/api/reports/export.csv?kind=nope",
    ] {
        let reply = t.get(path, &s.cookie).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "bad_request");
    }
}

#[tokio::test]
async fn csv_neutralises_formulas() {
    let t = setup().await;
    t.account().await;
    let key = t.key("=1+1").await;
    t.statuses(&key, &[event("s", "r", "p")]).await;
    let s = t.login().await;
    let reply = t
        .get("/api/reports/export.csv?kind=accounts", &s.cookie)
        .await;
    assert_eq!(reply.status, StatusCode::OK);
    assert!(reply.body.contains("\"'=1+1\""));
    assert_eq!(
        reply.headers[header::CONTENT_DISPOSITION],
        "attachment; filename=\"report.csv\""
    );
}

#[tokio::test]
async fn unsupported_tools_are_refused() {
    let t = setup().await;
    let s = t.login().await;
    for tool in ["copilot", "antigravity", "opencode", "kimi", "zai"] {
        let body = json!({ "tool": tool, "account": ACCOUNT });
        let reply = t.post(&s, "/api/accounts", body).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "bad_request");
    }
    assert_eq!(t.count("accounts").await, 0);
    let options = t.get("/api/options", &s.cookie).await.json();
    let tools = options["tools"].as_array().expect("tools");
    assert_eq!(tools.iter().filter(|t| t["supported"] == false).count(), 5);
    t.register("kimi", ACCOUNT).await;
    let key = t.key("A").await;
    let events = [tool_event("kimi", "s", "r", "p")];
    assert_eq!(t.statuses(&key, &events).await, ["rejected"]);
    assert_eq!(t.count("request").await, 0);
}

#[tokio::test]
async fn tool_ids_in_json_and_names_in_options_and_csv() {
    let t = setup().await;
    t.account().await;
    let key = t.key("A").await;
    t.statuses(&key, &[event("s", "r", "p")]).await;
    let s = t.login().await;
    let options = t.get("/api/options", &s.cookie).await.json();
    assert_eq!(
        options["tools"][0],
        json!({ "id": "claude_code", "name": "Claude Code", "supported": true })
    );
    assert_eq!(options["accounts"], json!([ACCOUNT]));
    assert_eq!(options["projects"], json!(["p"]));
    assert_eq!(options["users"][0]["name"], "A");
    for kind in ["accounts", "sessions"] {
        let path = format!("/api/reports/{kind}");
        let body = t.get(&path, &s.cookie).await.json();
        assert_eq!(body["rows"][0]["tool"], "claude_code");
        let path = format!("/api/reports/export.csv?kind={kind}");
        let csv = t.get(&path, &s.cookie).await.body;
        assert!(csv.contains("Claude Code") && !csv.contains("claude_code"));
    }
}

#[tokio::test]
async fn browser_routes_give_the_app_and_unknown_api_paths_do_not() {
    let t = setup_web().await;
    for path in ["/", "/index.html", "/laporan", "/sesi/detail?key=1", "/apix"] {
        let reply = t.get(path, "").await;
        assert_eq!(reply.status, StatusCode::OK, "{path}");
        assert_eq!(reply.body, "<!doctype html>app", "{path}");
        assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store", "{path}");
    }
    let asset = t.get("/assets/app-1.js", "").await;
    assert_eq!(asset.body, "1");
    assert_eq!(
        asset.headers[header::CACHE_CONTROL],
        "public, max-age=31536000, immutable"
    );
    for path in [
        "/api",
        "/api/",
        "/api/nope",
        "/api/accounts/1/nope",
        "/api/keys/",
        "/v1",
        "/v1/",
        "/v1/nope",
    ] {
        let reply = t.get(path, "").await;
        assert_error(&reply, StatusCode::NOT_FOUND, "not_found");
    }
}

#[tokio::test]
async fn pages_carry_the_security_headers() {
    let t = setup_web().await;
    for path in [
        "/",
        "/laporan",
        "/assets/app-1.js",
        "/api/session",
        "/api/nope",
    ] {
        let headers = t.get(path, "").await.headers;
        assert_eq!(
            headers[header::CONTENT_SECURITY_POLICY],
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; \
             frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            "{path}"
        );
        assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff", "{path}");
        assert_eq!(headers[header::REFERRER_POLICY], "no-referrer", "{path}");
    }
}

#[tokio::test]
async fn a_missing_web_dir_leaves_the_api_working() {
    let t = setup().await;
    assert_eq!(t.get("/", "").await.status, StatusCode::NOT_FOUND);
    assert_eq!(t.get("/api/session", "").await.status, StatusCode::OK);
}

#[tokio::test]
async fn login_limit_is_per_client_address() {
    let t = setup().await;
    for n in 0..10 {
        let forwarded = format!("198.51.100.{n}");
        let status = t.attempt("192.0.2.1", &forwarded, "salah").await.status;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }
    let blocked = t.attempt("192.0.2.1", "198.51.100.99", PASSWORD).await;
    assert_error(&blocked, StatusCode::TOO_MANY_REQUESTS, "too_many_attempts");
    let other = t.attempt("192.0.2.2", "", PASSWORD).await;
    assert_eq!(other.status, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn forwarded_address_is_used_only_behind_a_trusted_proxy() {
    let t = setup_behind_proxy().await;
    for _ in 0..10 {
        let reply = t
            .attempt("192.0.2.1", "203.0.113.9, 198.51.100.1", "salah")
            .await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    let blocked = t.attempt("192.0.2.1", "198.51.100.1", PASSWORD).await;
    assert_eq!(blocked.status, StatusCode::TOO_MANY_REQUESTS);
    let other = t.attempt("192.0.2.1", "198.51.100.2", PASSWORD).await;
    assert_eq!(other.status, StatusCode::NO_CONTENT);
}
