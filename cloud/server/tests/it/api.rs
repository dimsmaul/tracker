use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use cloud::db;
use cloud::secret::sha256_hex;
use serde_json::{Value, json};

use crate::{ACCOUNT, event, setup, tool_event};

#[tokio::test]
async fn an_account_is_registered_for_one_tool_only() {
    let t = setup().await;
    t.register("codex", ACCOUNT).await;
    let key = t.key("A").await;
    let events = [event("s", "r", "p"), tool_event("codex", "s", "r", "p")];
    assert_eq!(t.statuses(&key, &events).await, ["rejected", "accepted"]);
}

#[tokio::test]
async fn config_lists_active_pairs() {
    let t = setup().await;
    t.register("codex", ACCOUNT).await;
    t.register("claude_code", "dev@kantor.example").await;
    let off = t.register("kimi", "off").await;
    sqlx::query("UPDATE accounts SET active = FALSE WHERE id = $1")
        .bind(off)
        .execute(&t.db)
        .await
        .expect("deactivate");
    let key = t.key("Rafi").await;
    let request = Request::get("/v1/config")
        .header(header::AUTHORIZATION, format!("Bearer {key}"))
        .body(Body::empty())
        .expect("request");
    let reply = t.send(request).await;
    assert_eq!(reply.status, StatusCode::OK);
    let value: Value = serde_json::from_str(&reply.body).expect("json");
    assert_eq!(
        value,
        json!({
            "user": "Rafi",
            "key_name": "Rafi",
            "accounts": [
                { "tool": "claude_code", "account": "dev@kantor.example", "registered_at": "2026-01-01T00:00:00Z" },
                { "tool": "codex", "account": ACCOUNT, "registered_at": "2026-01-01T00:00:00Z" }
            ]
        })
    );
}

#[tokio::test]
async fn two_keys_on_one_account_are_separate() {
    let t = setup().await;
    t.account().await;
    let (dimas, rafi) = (t.key("Dimas").await, t.key("Rafi").await);
    assert_eq!(t.statuses(&dimas, &[event("s1", "r1", "p")]).await, ["accepted"]);
    assert_eq!(t.statuses(&rafi, &[event("s2", "r2", "p")]).await, ["accepted"]);
    let session = t.login().await;
    let report = t.get("/api/reports/accounts", &session.cookie).await;
    assert_eq!(report.status, StatusCode::OK);
    let users: Vec<Value> = report.json()["rows"]
        .as_array()
        .expect("rows")
        .iter()
        .map(|r| r["user"].clone())
        .collect();
    assert_eq!(users, ["Dimas", "Rafi"]);
    let daily = t
        .get("/api/reports/daily?project=p", &session.cookie)
        .await;
    assert_eq!(daily.status, StatusCode::OK);
    assert_eq!(daily.json()["rows"][0]["lines_added"], Value::Null);
}

#[tokio::test]
async fn duplicate_counts_only_for_the_same_key() {
    let t = setup().await;
    t.account().await;
    let (a, b) = (t.key("A").await, t.key("B").await);
    let e = event("s", "r", "p");
    assert_eq!(t.statuses(&a, &[e.clone()]).await, ["accepted"]);
    assert_eq!(t.statuses(&a, &[e.clone()]).await, ["duplicate"]);
    assert_eq!(t.statuses(&b, &[e]).await, ["rejected"]);
    assert_eq!(t.count("request").await, 1);
}

#[tokio::test]
async fn bad_events_do_not_fail_the_others() {
    let t = setup().await;
    t.account().await;
    let key = t.key("A").await;
    let mut unregistered = event("s", "r1", "p");
    unregistered["account"] = json!("pribadi@example.com");
    let mut early = event("s", "r2", "p");
    early["occurred_at"] = json!("2025-12-31T00:00:00Z");
    let mut forged = event("s", "r3", "p");
    forged["id"] = json!("0".repeat(64));
    let events = [
        unregistered,
        early,
        forged,
        json!({ "id": 5 }),
        event("s", "r4", "p"),
    ];
    assert_eq!(
        t.statuses(&key, &events).await,
        ["rejected", "rejected", "rejected", "rejected", "accepted"]
    );
    assert_eq!(t.count("request").await, 1);
    assert_eq!(t.count("content").await, 1);
}

fn quota(account: &str, at: &str, used: f64) -> Value {
    let id = sha256_hex(format!("claude_code\n{account}\nquota\n{at}").as_bytes());
    json!({
        "id": id, "kind": "quota", "tool": "claude_code", "tool_version": null,
        "account": account, "session_id": "quota", "occurred_at": at,
        "request": null, "project": null, "content": null, "activity": null,
        "quota": [{ "window": "five_hour", "used_percent": used, "resets_at": "2026-12-31T12:00:00.000Z" }]
    })
}

#[tokio::test]
async fn the_newest_account_quota_is_kept() {
    let t = setup().await;
    let id = t.account().await;
    let key = t.key("A").await;
    let events = [
        quota(ACCOUNT, "2026-12-31T07:00:00.000Z", 20.5),
        quota(ACCOUNT, "2026-12-31T08:00:00.000Z", 40.0),
        quota(ACCOUNT, "2026-12-31T07:30:00.000Z", 30.0),
        quota(ACCOUNT, "2026-12-31T09:00:00.000Z", -1.0),
        quota("pribadi@example.com", "2026-12-31T09:00:00.000Z", 1.0),
    ];
    assert_eq!(
        t.statuses(&key, &events).await,
        ["accepted", "accepted", "duplicate", "rejected", "rejected"]
    );
    let s = t.login().await;
    let row = t.get("/api/accounts", &s.cookie).await.json()["rows"][0].clone();
    assert_eq!(row["quota_at"], "2026-12-31T08:00:00.000Z");
    assert_eq!(row["quota"][0]["used_percent"], 40.0);
    assert_eq!(row["quota"][0]["window"], "five_hour");
    let path = format!("/api/accounts/{id}");
    let reply = t.delete(&s, &path, json!({ "confirm": ACCOUNT })).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(t.count("quota").await, 0);
}

#[tokio::test]
async fn revoked_key_is_unauthorized() {
    let t = setup().await;
    let key = t.key("A").await;
    sqlx::query("UPDATE keys SET revoked_at = now()")
        .execute(&t.db)
        .await
        .expect("revoke");
    let reply = t.post_events(&key, "{}".to_owned()).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    let config = t.get("/v1/config", "").await;
    assert_eq!(config.status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn malformed_body_is_not_echoed() {
    let t = setup().await;
    let key = t.key("A").await;
    let reply = t
        .post_events(&key, "{\"events\": \"isi-rahasia\"}".to_owned())
        .await;
    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert!(reply.body.is_empty());
    let large = t.post_events(&key, "x".repeat(4 * 1024 * 1024 + 1)).await;
    assert_eq!(large.status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn content_expires_and_numbers_stay() {
    let t = setup().await;
    t.account().await;
    let key = t.key("A").await;
    t.statuses(&key, &[event("s", "r", "p")]).await;
    sqlx::query("UPDATE content SET occurred_at = now() - interval '8 days'")
        .execute(&t.db)
        .await
        .expect("age");
    db::expire(&t.db).await.expect("expire");
    assert_eq!(t.count("content").await, 0);
    assert_eq!(t.count("request").await, 1);
}
