use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::secret::sha256_hex;

#[derive(Deserialize)]
pub struct Event {
    pub id: String,
    pub kind: String,
    pub tool: String,
    pub tool_version: Option<String>,
    pub account: String,
    pub session_id: String,
    pub occurred_at: String,
    pub request: Option<Request>,
    pub project: Option<Project>,
    pub content: Option<Content>,
    pub activity: Option<Activity>,
    pub quota: Option<Vec<Quota>>,
}

#[derive(Deserialize, Serialize)]
pub struct Quota {
    pub window: String,
    pub used_percent: f64,
    pub resets_at: Option<String>,
}

#[derive(Deserialize)]
pub struct Request {
    pub request_id: String,
    pub prompt_id: Option<String>,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub tokens_input: Option<i64>,
    pub tokens_output: Option<i64>,
    pub tokens_cache_read: Option<i64>,
    pub tokens_cache_write: Option<i64>,
    pub tokens_reasoning: Option<i64>,
    pub cost_usd_estimate: Option<f64>,
    pub duration_ms: Option<i64>,
    pub ttft_ms: Option<i64>,
    pub status: Option<String>,
    pub error: Option<String>,
    pub attempt: Option<i64>,
    pub reasoning_effort: Option<String>,
    pub service_tier: Option<String>,
}

#[derive(Deserialize)]
pub struct Project {
    pub name: Option<String>,
    pub path: Option<String>,
    pub repo: Option<String>,
    pub branch: Option<String>,
}

#[derive(Deserialize)]
pub struct Content {
    pub prompt: Option<String>,
    pub response: Option<String>,
    pub tools: Option<Vec<ToolCall>>,
}

#[derive(Deserialize, Serialize)]
pub struct ToolCall {
    pub name: Option<String>,
    pub success: Option<bool>,
    pub duration_ms: Option<i64>,
    pub input: Option<Value>,
    pub output: Option<Value>,
}

#[derive(Deserialize)]
pub struct Activity {
    pub metric: String,
    pub value: f64,
    pub window_start: String,
}

pub const TOOLS: [(&str, &str, bool); 7] = [
    ("claude_code", "Claude Code", true),
    ("codex", "Codex", true),
    ("copilot", "GitHub Copilot", false),
    ("antigravity", "Antigravity", false),
    ("opencode", "OpenCode", false),
    ("kimi", "Kimi", false),
    ("zai", "Z.ai", false),
];

pub fn tool_name(tool: &str) -> Option<&'static str> {
    TOOLS.iter().find(|t| t.0 == tool).map(|t| t.1)
}

pub fn supported(tool: &str) -> bool {
    TOOLS.iter().any(|t| t.0 == tool && t.2)
}

pub fn normalize_account(account: &str) -> String {
    account.trim().to_lowercase()
}

pub fn valid_account(account: &str) -> bool {
    (1..=254).contains(&account.chars().count())
        && !account.chars().any(|c| c.is_whitespace() || c.is_control())
        && !["sk-", "ghp_", "gho_", "github_pat_", "eyj", "aut_"]
            .iter()
            .any(|prefix| account.starts_with(prefix))
}

pub fn parse_time(value: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(value)
        .ok()
        .map(|t| t.with_timezone(&Utc))
}

pub fn clean(value: &Option<String>) -> Option<String> {
    value.as_ref().map(|v| v.replace('\0', ""))
}

impl Event {
    pub fn is_valid(&self) -> bool {
        let shape = match (self.kind.as_str(), &self.request, &self.activity, &self.quota) {
            ("request", Some(r), None, None) => {
                !r.request_id.is_empty()
                    && r.request_id.len() <= 512
                    && r.prompt_id.as_ref().is_none_or(|p| p.len() <= 512)
                    && matches!(
                        r.status.as_deref(),
                        None | Some("ok" | "error" | "cancelled")
                    )
                    && [
                        r.tokens_input,
                        r.tokens_output,
                        r.tokens_cache_read,
                        r.tokens_cache_write,
                        r.tokens_reasoning,
                        r.duration_ms,
                        r.ttft_ms,
                        r.attempt,
                    ]
                    .iter()
                    .all(|n| n.is_none_or(|n| n >= 0))
                    && r.cost_usd_estimate.is_none_or(|c| c >= 0.0)
            }
            ("quota", None, None, Some(windows)) => {
                self.project.is_none()
                    && self.content.is_none()
                    && (1..=16).contains(&windows.len())
                    && windows.iter().all(|w| {
                        (1..=64).contains(&w.window.len())
                            && (0.0..=1000.0).contains(&w.used_percent)
                            && w.resets_at.as_ref().is_none_or(|at| parse_time(at).is_some())
                    })
            }
            ("activity", None, Some(a), None) => {
                self.project.is_none()
                    && self.content.is_none()
                    && matches!(
                        a.metric.as_str(),
                        "active_seconds"
                            | "lines_added"
                            | "lines_removed"
                            | "commits"
                            | "pull_requests"
                    )
                    && (0.0..=1e12).contains(&a.value)
                    && parse_time(&a.window_start).is_some()
            }
            _ => false,
        };
        shape
            && supported(&self.tool)
            && !self.account.contains('\0')
            && !self.session_id.is_empty()
            && self.session_id.len() <= 512
            && self.expected_id().as_deref() == Some(self.id.as_str())
    }

    fn expected_id(&self) -> Option<String> {
        let last = match (&self.request, &self.activity) {
            (Some(r), None) => r.request_id.clone(),
            (None, Some(a)) => {
                format!("{}\n{}\n{}", a.metric, a.window_start, self.occurred_at)
            }
            _ if self.quota.is_some() => self.occurred_at.clone(),
            _ => return None,
        };
        let joined = format!(
            "{}\n{}\n{}\n{}",
            self.tool, self.account, self.session_id, last
        );
        Some(sha256_hex(joined.as_bytes()))
    }
}
