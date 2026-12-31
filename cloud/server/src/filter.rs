use std::collections::HashMap;

use axum::Json;
use axum::extract::State;
use chrono::{Datelike, NaiveDate};
use serde::Serialize;
use sqlx::PgPool;
use sqlx::postgres::PgRow;

use crate::App;
use crate::error::{Api, Fail};
use crate::event::{TOOLS, tool_name};
use crate::people::{Named, teams};
use crate::web::Admin;

const NAMES: [&str; 7] = ["from", "to", "team", "user", "account", "tool", "project"];

const FILTERED: &str = "WITH f AS (
    SELECT e.*, k.user_id, u.name AS user_name
    FROM event e JOIN keys k ON k.id = e.key_id JOIN users u ON u.id = k.user_id
    WHERE ($1 = '' OR (e.occurred_at AT TIME ZONE 'Asia/Jakarta')::date >= NULLIF($1, '')::date)
      AND ($2 = '' OR (e.occurred_at AT TIME ZONE 'Asia/Jakarta')::date <= NULLIF($2, '')::date)
      AND ($3 = '' OR u.team_id = NULLIF($3, '')::bigint)
      AND ($4 = '' OR u.id = NULLIF($4, '')::bigint)
      AND ($5 = '' OR e.account = $5)
      AND ($6 = '' OR e.tool = $6)
      AND ($7 = '' OR e.project_name = $7 OR (e.kind = 'activity' AND EXISTS (
          SELECT 1 FROM request p WHERE p.key_id = e.key_id AND p.tool = e.tool
          AND p.session_id = e.session_id AND p.project_name = $7)))
) ";

pub struct Filter {
    values: [String; 7],
}

impl Filter {
    pub fn new(query: &HashMap<String, String>) -> Api<Self> {
        let mut values: [String; 7] = Default::default();
        for (slot, name) in values.iter_mut().zip(NAMES) {
            let value = query.get(name).map_or("", |v| v.trim());
            let valid = value.is_empty()
                || match name {
                    "from" | "to" => {
                        value.len() == 10
                            && NaiveDate::parse_from_str(value, "%Y-%m-%d")
                                .is_ok_and(|d| d.year() > 0)
                    }
                    "team" | "user" => value.parse::<i64>().is_ok(),
                    "tool" => tool_name(value).is_some(),
                    _ => !value.contains('\0'),
                };
            if !valid {
                return Err(Fail::BadRequest);
            }
            *slot = value.to_owned();
        }
        Ok(Filter { values })
    }

    pub async fn fetch<T>(&self, db: &PgPool, select: &str) -> Result<Vec<T>, sqlx::Error>
    where
        T: for<'r> sqlx::FromRow<'r, PgRow> + Send + Unpin,
    {
        let sql = format!("{FILTERED}{select}");
        let mut query = sqlx::query_as(&sql);
        for value in &self.values {
            query = query.bind(value);
        }
        query.fetch_all(db).await
    }
}

#[derive(Serialize)]
pub struct Tool {
    id: &'static str,
    name: &'static str,
    supported: bool,
}

#[derive(Serialize)]
pub struct Options {
    tools: Vec<Tool>,
    teams: Vec<Named>,
    users: Vec<Named>,
    accounts: Vec<String>,
    projects: Vec<String>,
}

pub async fn options(_: Admin, State(app): State<App>) -> Api<Json<Options>> {
    let tools = TOOLS
        .iter()
        .map(|&(id, name, supported)| Tool {
            id,
            name,
            supported,
        })
        .collect();
    let users = sqlx::query_as("SELECT id, name FROM users ORDER BY name, id")
        .fetch_all(&app.db)
        .await?;
    let accounts = sqlx::query_scalar("SELECT DISTINCT account FROM accounts ORDER BY 1")
        .fetch_all(&app.db)
        .await?;
    let projects = sqlx::query_scalar(
        "SELECT DISTINCT project_name FROM request WHERE project_name IS NOT NULL ORDER BY 1",
    )
    .fetch_all(&app.db)
    .await?;
    Ok(Json(Options {
        tools,
        teams: teams(&app.db).await?,
        users,
        accounts,
        projects,
    }))
}
