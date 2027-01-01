use std::collections::HashMap;

use axum::Json;
use axum::extract::{Query, State};
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::Value;

use crate::App;
use crate::audit;
use crate::error::{Api, Fail};
use crate::web::{Admin, time};

#[derive(Serialize, sqlx::FromRow)]
pub struct Request {
    #[serde(serialize_with = "time")]
    occurred_at: DateTime<Utc>,
    account: String,
    #[serde(rename = "user")]
    user_name: String,
    tool_version: Option<String>,
    request_id: String,
    prompt_id: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    status: Option<String>,
    error: Option<String>,
    attempt: Option<i64>,
    tokens_input: Option<i64>,
    tokens_output: Option<i64>,
    tokens_cache_read: Option<i64>,
    tokens_cache_write: Option<i64>,
    tokens_reasoning: Option<i64>,
    cost_usd_estimate: Option<f64>,
    duration_ms: Option<i64>,
    ttft_ms: Option<i64>,
    reasoning_effort: Option<String>,
    service_tier: Option<String>,
    project: Option<String>,
    path: Option<String>,
    repo: Option<String>,
    branch: Option<String>,
    prompt: Option<String>,
    response: Option<String>,
    #[serde(skip)]
    tools_text: Option<String>,
    #[sqlx(skip)]
    tools: Option<Value>,
}

#[derive(Serialize, sqlx::FromRow)]
pub struct Activity {
    #[serde(serialize_with = "time")]
    occurred_at: DateTime<Utc>,
    account: String,
    metric: String,
    value: f64,
}

#[derive(Serialize)]
pub struct Detail {
    tool: String,
    session_id: String,
    requests: Vec<Request>,
    activity: Vec<Activity>,
}

const REQUESTS: &str = "SELECT r.occurred_at, r.account, u.name AS user_name, r.tool_version,
    r.request_id, r.prompt_id, r.provider, r.model, r.status, r.error, r.attempt, r.tokens_input,
    r.tokens_output, r.tokens_cache_read, r.tokens_cache_write, r.tokens_reasoning,
    r.cost_usd_estimate, r.duration_ms, r.ttft_ms, r.reasoning_effort, r.service_tier,
    r.project_name AS project, r.project_path AS path, r.project_repo AS repo,
    r.project_branch AS branch, c.prompt, c.response, c.tools AS tools_text
    FROM request r
    JOIN keys k ON k.id = r.key_id JOIN users u ON u.id = k.user_id
    LEFT JOIN content c ON c.event_id = r.id
    WHERE r.key_id = $1 AND r.tool = $2 AND r.session_id = $3
    ORDER BY r.occurred_at";

const ACTIVITY: &str = "SELECT occurred_at, account, metric, value
    FROM activity WHERE key_id = $1 AND tool = $2 AND session_id = $3
    ORDER BY occurred_at";

pub async fn show(
    admin: Admin,
    State(app): State<App>,
    Query(query): Query<HashMap<String, String>>,
) -> Api<Json<Detail>> {
    let get = |name: &str| query.get(name).map_or("", String::as_str);
    let key: i64 = get("key").parse().map_err(|_| Fail::BadRequest)?;
    let (tool, session) = (get("tool"), get("session"));
    if tool.contains('\0') || session.contains('\0') {
        return Err(Fail::BadRequest);
    }
    let mut requests: Vec<Request> = sqlx::query_as(REQUESTS)
        .bind(key)
        .bind(tool)
        .bind(session)
        .fetch_all(&app.db)
        .await?;
    let activity: Vec<Activity> = sqlx::query_as(ACTIVITY)
        .bind(key)
        .bind(tool)
        .bind(session)
        .fetch_all(&app.db)
        .await?;
    if requests.is_empty() && activity.is_empty() {
        return Err(Fail::NotFound);
    }
    for request in &mut requests {
        request.tools = request
            .tools_text
            .take()
            .map(|text| serde_json::from_str(&text).unwrap_or(Value::String(text)));
    }
    let has_content = requests
        .iter()
        .any(|r| r.prompt.is_some() || r.response.is_some() || r.tools.is_some());
    if has_content {
        let target = format!("key {key} {tool} sesi {session}");
        audit::record(&app.db, &admin.name, "lihat_chat", &target).await?;
    }
    Ok(Json(Detail {
        tool: tool.to_owned(),
        session_id: session.to_owned(),
        requests,
        activity,
    }))
}
