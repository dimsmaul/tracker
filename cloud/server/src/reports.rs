use std::collections::HashMap;

use axum::Json;
use axum::extract::{Query, State};
use chrono::{DateTime, FixedOffset, NaiveDate, Utc};
use serde::{Serialize, Serializer};
use sqlx::postgres::PgRow;

use crate::App;
use crate::error::Api;
use crate::event::tool_name;
use crate::filter::Filter;
use crate::web::{Admin, Rows, time};

pub trait Report: Serialize + for<'r> sqlx::FromRow<'r, PgRow> + Send + Unpin {
    const SQL: &'static str;
    const HEADERS: &'static [&'static str];
    fn cells(&self) -> Vec<Option<String>>;
}

fn number(value: Option<i64>) -> Option<String> {
    value.map(|v| v.to_string())
}

fn cost(value: Option<f64>) -> Option<String> {
    value.map(|v| format!("{v:.4}"))
}

fn list(values: &[String]) -> Option<String> {
    (!values.is_empty()).then(|| values.join(", "))
}

fn name(tool: &str) -> String {
    tool_name(tool).unwrap_or(tool).to_owned()
}

fn wib(value: DateTime<Utc>) -> Option<String> {
    let zone = FixedOffset::east_opt(7 * 3600)?;
    Some(
        value
            .with_timezone(&zone)
            .format("%Y-%m-%d %H:%M WIB")
            .to_string(),
    )
}

fn date<S: Serializer>(value: &NaiveDate, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.collect_str(value)
}

#[derive(Serialize, sqlx::FromRow)]
pub struct Account {
    tool: String,
    account: String,
    user_id: i64,
    #[serde(rename = "user")]
    user_name: String,
    requests: i64,
    tokens_input: Option<i64>,
    tokens_output: Option<i64>,
    tokens_cache_read: Option<i64>,
    tokens_cache_write: Option<i64>,
    tokens_reasoning: Option<i64>,
    cost_usd_estimate: Option<f64>,
}

impl Report for Account {
    const SQL: &'static str = "SELECT tool, account, user_id, user_name,
        count(*) FILTER (WHERE kind = 'request') AS requests,
        sum(tokens_input)::bigint AS tokens_input,
        sum(tokens_output)::bigint AS tokens_output,
        sum(tokens_cache_read)::bigint AS tokens_cache_read,
        sum(tokens_cache_write)::bigint AS tokens_cache_write,
        sum(tokens_reasoning)::bigint AS tokens_reasoning,
        sum(cost_usd_estimate) AS cost_usd_estimate
        FROM f GROUP BY tool, account, user_id, user_name ORDER BY tool, account, user_name";

    const HEADERS: &'static [&'static str] = &[
        "Tool",
        "Account",
        "User",
        "Requests",
        "Input tokens",
        "Output tokens",
        "Cache read tokens",
        "Cache write tokens",
        "Reasoning tokens",
        "Estimated cost (USD)",
    ];

    fn cells(&self) -> Vec<Option<String>> {
        vec![
            Some(name(&self.tool)),
            Some(self.account.clone()),
            Some(self.user_name.clone()),
            Some(self.requests.to_string()),
            number(self.tokens_input),
            number(self.tokens_output),
            number(self.tokens_cache_read),
            number(self.tokens_cache_write),
            number(self.tokens_reasoning),
            cost(self.cost_usd_estimate),
        ]
    }
}

#[derive(Serialize, sqlx::FromRow)]
pub struct Daily {
    #[serde(serialize_with = "date")]
    day: NaiveDate,
    user_id: i64,
    #[serde(rename = "user")]
    user_name: String,
    active_seconds: Option<i64>,
    sessions: i64,
    tokens_input: Option<i64>,
    tokens_output: Option<i64>,
    tokens_cache_read: Option<i64>,
    tokens_cache_write: Option<i64>,
    tokens_reasoning: Option<i64>,
    lines_added: Option<i64>,
    lines_removed: Option<i64>,
    commits: Option<i64>,
    pull_requests: Option<i64>,
    projects: Vec<String>,
    cost_usd_estimate: Option<f64>,
}

impl Report for Daily {
    const SQL: &'static str = "SELECT
        (occurred_at AT TIME ZONE 'Asia/Jakarta')::date AS day, user_id, user_name,
        floor(sum(value) FILTER (WHERE metric = 'active_seconds'))::bigint AS active_seconds,
        count(DISTINCT (key_id, tool, session_id)) AS sessions,
        sum(tokens_input)::bigint AS tokens_input,
        sum(tokens_output)::bigint AS tokens_output,
        sum(tokens_cache_read)::bigint AS tokens_cache_read,
        sum(tokens_cache_write)::bigint AS tokens_cache_write,
        sum(tokens_reasoning)::bigint AS tokens_reasoning,
        (sum(value) FILTER (WHERE metric = 'lines_added'))::bigint AS lines_added,
        (sum(value) FILTER (WHERE metric = 'lines_removed'))::bigint AS lines_removed,
        (sum(value) FILTER (WHERE metric = 'commits'))::bigint AS commits,
        (sum(value) FILTER (WHERE metric = 'pull_requests'))::bigint AS pull_requests,
        COALESCE(array_agg(DISTINCT project_name) FILTER (WHERE project_name IS NOT NULL), '{}')
            AS projects,
        sum(cost_usd_estimate) AS cost_usd_estimate
        FROM f GROUP BY 1, user_id, user_name ORDER BY day DESC, user_name";

    const HEADERS: &'static [&'static str] = &[
        "Date (WIB)",
        "User",
        "Active time",
        "Sessions",
        "Input tokens",
        "Output tokens",
        "Cache read tokens",
        "Cache write tokens",
        "Reasoning tokens",
        "Lines added",
        "Lines removed",
        "Commits",
        "Pull requests",
        "Project count",
        "Projects",
        "Estimated cost (USD)",
    ];

    fn cells(&self) -> Vec<Option<String>> {
        vec![
            Some(self.day.to_string()),
            Some(self.user_name.clone()),
            self.active_seconds
                .map(|s| format!("{} h {} m", s / 3600, s % 3600 / 60)),
            Some(self.sessions.to_string()),
            number(self.tokens_input),
            number(self.tokens_output),
            number(self.tokens_cache_read),
            number(self.tokens_cache_write),
            number(self.tokens_reasoning),
            number(self.lines_added),
            number(self.lines_removed),
            number(self.commits),
            number(self.pull_requests),
            (!self.projects.is_empty()).then(|| self.projects.len().to_string()),
            list(&self.projects),
            cost(self.cost_usd_estimate),
        ]
    }
}

#[derive(Serialize, sqlx::FromRow)]
pub struct Session {
    key_id: i64,
    tool: String,
    session_id: String,
    #[serde(serialize_with = "time")]
    started_at: DateTime<Utc>,
    #[serde(serialize_with = "time")]
    last_active_at: DateTime<Utc>,
    #[serde(rename = "user")]
    user_name: String,
    account: String,
    projects: Vec<String>,
    models: Vec<String>,
    requests: i64,
    tokens_input: Option<i64>,
    tokens_output: Option<i64>,
    cost_usd_estimate: Option<f64>,
}

impl Report for Session {
    const SQL: &'static str = "SELECT key_id, tool, session_id,
        min(occurred_at) AS started_at, max(occurred_at) AS last_active_at, user_name, account,
        COALESCE(array_agg(DISTINCT project_name) FILTER (WHERE project_name IS NOT NULL), '{}')
            AS projects,
        COALESCE(array_agg(DISTINCT model) FILTER (WHERE model IS NOT NULL), '{}') AS models,
        count(*) FILTER (WHERE kind = 'request') AS requests,
        sum(tokens_input)::bigint AS tokens_input,
        sum(tokens_output)::bigint AS tokens_output,
        sum(cost_usd_estimate) AS cost_usd_estimate
        FROM f GROUP BY key_id, user_name, account, tool, session_id
        ORDER BY max(occurred_at) DESC";

    const HEADERS: &'static [&'static str] = &[
        "Started",
        "Last active",
        "User",
        "Account",
        "Tool",
        "Projects",
        "Models",
        "Requests",
        "Input tokens",
        "Output tokens",
        "Estimated cost (USD)",
    ];

    fn cells(&self) -> Vec<Option<String>> {
        vec![
            wib(self.started_at),
            wib(self.last_active_at),
            Some(self.user_name.clone()),
            Some(self.account.clone()),
            Some(name(&self.tool)),
            list(&self.projects),
            list(&self.models),
            Some(self.requests.to_string()),
            number(self.tokens_input),
            number(self.tokens_output),
            cost(self.cost_usd_estimate),
        ]
    }
}

async fn show<T: Report>(app: App, query: HashMap<String, String>) -> Api<Json<Rows<T>>> {
    let rows = Filter::new(&query)?.fetch(&app.db, T::SQL).await?;
    Ok(Json(Rows { rows }))
}

pub async fn accounts(
    _: Admin,
    State(app): State<App>,
    Query(query): Query<HashMap<String, String>>,
) -> Api<Json<Rows<Account>>> {
    show(app, query).await
}

pub async fn daily(
    _: Admin,
    State(app): State<App>,
    Query(query): Query<HashMap<String, String>>,
) -> Api<Json<Rows<Daily>>> {
    show(app, query).await
}

pub async fn sessions(
    _: Admin,
    State(app): State<App>,
    Query(query): Query<HashMap<String, String>>,
) -> Api<Json<Rows<Session>>> {
    show(app, query).await
}
