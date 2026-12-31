use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::App;
use crate::audit;
use crate::error::{Api, Fail};
use crate::web::Admin;

#[derive(Serialize, sqlx::FromRow)]
pub struct Named {
    pub id: i64,
    pub name: String,
}

#[derive(Serialize, sqlx::FromRow)]
pub struct User {
    id: i64,
    name: String,
    team_id: Option<i64>,
}

#[derive(Serialize)]
pub struct People {
    teams: Vec<Named>,
    users: Vec<User>,
}

#[derive(Deserialize)]
pub struct Team {
    name: String,
}

#[derive(Deserialize)]
pub struct Member {
    name: String,
    team_id: Option<i64>,
}

pub fn required(value: &str) -> Api<&str> {
    Some(value.trim())
        .filter(|v| !v.is_empty() && v.len() <= 200 && !v.contains('\0'))
        .ok_or(Fail::BadRequest)
}

pub async fn teams(db: &PgPool) -> Result<Vec<Named>, sqlx::Error> {
    sqlx::query_as("SELECT id, name FROM teams ORDER BY name")
        .fetch_all(db)
        .await
}

pub async fn list(_: Admin, State(app): State<App>) -> Api<Json<People>> {
    let teams = teams(&app.db).await?;
    let users = sqlx::query_as("SELECT id, name, team_id FROM users ORDER BY name, id")
        .fetch_all(&app.db)
        .await?;
    Ok(Json(People { teams, users }))
}

pub async fn add_team(
    admin: Admin,
    State(app): State<App>,
    body: Result<Json<Team>, JsonRejection>,
) -> Api<StatusCode> {
    let Json(team) = body?;
    let name = required(&team.name)?;
    let mut tx = app.db.begin().await?;
    let done = sqlx::query("INSERT INTO teams (name) VALUES ($1) ON CONFLICT (name) DO NOTHING")
        .bind(name)
        .execute(&mut *tx)
        .await?;
    if done.rows_affected() == 0 {
        return Err(Fail::Conflict);
    }
    audit::record(&mut *tx, &admin.name, "tim_tambah", name).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

pub async fn save_team(
    admin: Admin,
    State(app): State<App>,
    id: Result<Path<i64>, PathRejection>,
    body: Result<Json<Team>, JsonRejection>,
) -> Api<StatusCode> {
    let Path(id) = id?;
    let Json(team) = body?;
    let name = required(&team.name)?;
    let mut tx = app.db.begin().await?;
    sqlx::query("UPDATE teams SET name = $2 WHERE id = $1")
        .bind(id)
        .bind(name)
        .execute(&mut *tx)
        .await?;
    let target = format!("tim {id}: {name}");
    audit::record(&mut *tx, &admin.name, "tim_ubah", &target).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn add_user(
    admin: Admin,
    State(app): State<App>,
    body: Result<Json<Member>, JsonRejection>,
) -> Api<StatusCode> {
    let Json(member) = body?;
    let name = required(&member.name)?;
    let mut tx = app.db.begin().await?;
    let id: i64 =
        sqlx::query_scalar("INSERT INTO users (name, team_id) VALUES ($1, $2) RETURNING id")
            .bind(name)
            .bind(member.team_id)
            .fetch_one(&mut *tx)
            .await?;
    let target = format!("user {id}: {name}");
    audit::record(&mut *tx, &admin.name, "user_tambah", &target).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

pub async fn save_user(
    admin: Admin,
    State(app): State<App>,
    id: Result<Path<i64>, PathRejection>,
    body: Result<Json<Member>, JsonRejection>,
) -> Api<StatusCode> {
    let Path(id) = id?;
    let Json(member) = body?;
    let name = required(&member.name)?;
    let mut tx = app.db.begin().await?;
    sqlx::query("UPDATE users SET name = $2, team_id = $3 WHERE id = $1")
        .bind(id)
        .bind(name)
        .bind(member.team_id)
        .execute(&mut *tx)
        .await?;
    let target = format!("user {id}: {name}");
    audit::record(&mut *tx, &admin.name, "user_ubah", &target).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
