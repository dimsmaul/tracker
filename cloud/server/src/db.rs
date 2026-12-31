use sqlx::PgPool;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};

pub async fn connect(options: PgConnectOptions) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await?;
    sqlx::raw_sql(include_str!("schema.sql"))
        .execute(&pool)
        .await?;
    Ok(pool)
}

pub async fn expire(db: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("DELETE FROM content WHERE occurred_at < now() - interval '7 days'")
        .execute(db)
        .await?;
    sqlx::query("DELETE FROM admin_session WHERE expires_at < now()")
        .execute(db)
        .await?;
    Ok(())
}
