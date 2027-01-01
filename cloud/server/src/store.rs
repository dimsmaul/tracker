use chrono::{DateTime, Utc};
use sqlx::{PgPool, Postgres, Transaction};

use crate::event::{Event, Quota, clean, normalize_account, parse_time};

pub enum Status {
    Accepted,
    Duplicate,
    Rejected,
}

impl Status {
    pub fn as_str(&self) -> &'static str {
        match self {
            Status::Accepted => "accepted",
            Status::Duplicate => "duplicate",
            Status::Rejected => "rejected",
        }
    }
}

pub async fn save(db: &PgPool, key_id: i64, event: &Event) -> Result<Status, sqlx::Error> {
    let Some(occurred_at) = parse_time(&event.occurred_at) else {
        return Ok(Status::Rejected);
    };
    if !event.is_valid() {
        return Ok(Status::Rejected);
    }
    let account = normalize_account(&event.account);
    let mut tx = db.begin().await?;
    let registered: Option<(DateTime<Utc>,)> = sqlx::query_as(
        "SELECT registered_at FROM accounts WHERE tool = $1 AND account = $2 AND active FOR SHARE",
    )
    .bind(&event.tool)
    .bind(&account)
    .fetch_optional(&mut *tx)
    .await?;
    if registered.is_none_or(|(since,)| occurred_at < since) {
        return Ok(Status::Rejected);
    }
    if let Some(windows) = &event.quota {
        let saved = save_quota(&mut tx, &account, occurred_at, event, windows).await?;
        tx.commit().await?;
        return Ok(if saved { Status::Accepted } else { Status::Duplicate });
    }
    let (inserted, owner_sql) = if event.request.is_some() {
        (
            insert_request(&mut tx, key_id, &account, occurred_at, event).await?,
            "SELECT key_id FROM request WHERE id = $1",
        )
    } else {
        (
            insert_activity(&mut tx, key_id, &account, occurred_at, event).await?,
            "SELECT key_id FROM activity WHERE id = $1",
        )
    };
    let status = if inserted {
        Status::Accepted
    } else {
        let owner: i64 = sqlx::query_scalar(owner_sql)
            .bind(&event.id)
            .fetch_one(&mut *tx)
            .await?;
        if owner != key_id {
            return Ok(Status::Rejected);
        }
        Status::Duplicate
    };
    sqlx::query("UPDATE keys SET last_data_at = now() WHERE id = $1")
        .bind(key_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(status)
}

async fn save_quota(
    tx: &mut Transaction<'_, Postgres>,
    account: &str,
    occurred_at: DateTime<Utc>,
    event: &Event,
    windows: &[Quota],
) -> Result<bool, sqlx::Error> {
    let windows = serde_json::to_string(windows).map_err(|e| sqlx::Error::Encode(e.into()))?;
    let done = sqlx::query(
        "INSERT INTO quota (tool, account, occurred_at, windows) VALUES ($1, $2, $3, $4)
         ON CONFLICT (tool, account) DO UPDATE
            SET occurred_at = excluded.occurred_at, windows = excluded.windows
            WHERE quota.occurred_at < excluded.occurred_at",
    )
    .bind(&event.tool)
    .bind(account)
    .bind(occurred_at)
    .bind(windows)
    .execute(&mut **tx)
    .await?;
    Ok(done.rows_affected() == 1)
}

async fn insert_request(
    tx: &mut Transaction<'_, Postgres>,
    key_id: i64,
    account: &str,
    occurred_at: DateTime<Utc>,
    event: &Event,
) -> Result<bool, sqlx::Error> {
    let Some(r) = &event.request else {
        return Ok(false);
    };
    let project = event.project.as_ref();
    let done = sqlx::query(
        "INSERT INTO request (id, key_id, account, tool, tool_version, session_id, occurred_at,
            request_id, provider, model, tokens_input, tokens_output, tokens_cache_read,
            tokens_cache_write, tokens_reasoning, cost_usd_estimate, duration_ms, ttft_ms,
            status, error, attempt, reasoning_effort, service_tier,
            project_name, project_path, project_repo, project_branch, prompt_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
            $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28)
         ON CONFLICT (id) DO NOTHING",
    )
    .bind(&event.id)
    .bind(key_id)
    .bind(account)
    .bind(&event.tool)
    .bind(clean(&event.tool_version))
    .bind(event.session_id.replace('\0', ""))
    .bind(occurred_at)
    .bind(r.request_id.replace('\0', ""))
    .bind(clean(&r.provider))
    .bind(clean(&r.model))
    .bind(r.tokens_input)
    .bind(r.tokens_output)
    .bind(r.tokens_cache_read)
    .bind(r.tokens_cache_write)
    .bind(r.tokens_reasoning)
    .bind(r.cost_usd_estimate)
    .bind(r.duration_ms)
    .bind(r.ttft_ms)
    .bind(clean(&r.status))
    .bind(clean(&r.error))
    .bind(r.attempt)
    .bind(clean(&r.reasoning_effort))
    .bind(clean(&r.service_tier))
    .bind(project.and_then(|p| clean(&p.name)))
    .bind(project.and_then(|p| clean(&p.path)))
    .bind(project.and_then(|p| clean(&p.repo)))
    .bind(project.and_then(|p| clean(&p.branch)))
    .bind(clean(&r.prompt_id))
    .execute(&mut **tx)
    .await?;
    if done.rows_affected() == 0 {
        return Ok(false);
    }
    if let Some(content) = &event.content {
        let tools = content
            .tools
            .as_ref()
            .filter(|t| !t.is_empty())
            .and_then(|t| serde_json::to_string_pretty(t).ok());
        sqlx::query(
            "INSERT INTO content (event_id, occurred_at, prompt, response, tools)
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(&event.id)
        .bind(occurred_at)
        .bind(clean(&content.prompt))
        .bind(clean(&content.response))
        .bind(tools)
        .execute(&mut **tx)
        .await?;
    }
    Ok(true)
}

async fn insert_activity(
    tx: &mut Transaction<'_, Postgres>,
    key_id: i64,
    account: &str,
    occurred_at: DateTime<Utc>,
    event: &Event,
) -> Result<bool, sqlx::Error> {
    let Some(a) = &event.activity else {
        return Ok(false);
    };
    let Some(window_start) = parse_time(&a.window_start) else {
        return Ok(false);
    };
    let done = sqlx::query(
        "INSERT INTO activity (id, key_id, account, tool, tool_version, session_id, occurred_at,
            metric, value, window_start)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING",
    )
    .bind(&event.id)
    .bind(key_id)
    .bind(account)
    .bind(&event.tool)
    .bind(clean(&event.tool_version))
    .bind(event.session_id.replace('\0', ""))
    .bind(occurred_at)
    .bind(&a.metric)
    .bind(a.value)
    .bind(window_start)
    .execute(&mut **tx)
    .await?;
    Ok(done.rows_affected() == 1)
}
