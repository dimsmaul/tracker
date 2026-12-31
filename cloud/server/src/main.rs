use std::env;
use std::error::Error;
use std::io;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;

use cloud::{App, db, router, secret};
use sqlx::postgres::PgConnectOptions;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    if env::args().nth(1).as_deref() == Some("hash-password") {
        let mut password = String::new();
        io::stdin().read_line(&mut password)?;
        let password = password.trim_end_matches(['\r', '\n']);
        if password.is_empty() {
            return Err("empty password".into());
        }
        println!(
            "{}",
            secret::hash_password(password).ok_or("hashing failed")?
        );
        return Ok(());
    }
    let required = |name: &str| env::var(name).map_err(|_| format!("{name} is not set"));
    let options: PgConnectOptions = required("DATABASE_URL")?.parse()?;
    let pool = db::connect(options).await?;
    let mut app = App::new(
        pool.clone(),
        &required("ADMIN_USER")?,
        &required("ADMIN_PASSWORD_HASH")?,
        env::var("COOKIE_INSECURE").as_deref() != Ok("1"),
    );
    app.trust_proxy = env::var("TRUST_PROXY").as_deref() == Ok("1");
    if let Some(dir) = env::var_os("WEB_DIR") {
        app.web_dir = PathBuf::from(dir).into();
    }
    tokio::spawn(async move {
        let mut hourly = tokio::time::interval(Duration::from_secs(3600));
        loop {
            hourly.tick().await;
            if db::expire(&pool).await.is_err() {
                eprintln!("content expiry failed");
            }
        }
    });
    let address = env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_owned());
    let listener = tokio::net::TcpListener::bind(&address).await?;
    eprintln!("listening on {address}");
    let service = router(app).into_make_service_with_connect_info::<SocketAddr>();
    axum::serve(listener, service).await?;
    Ok(())
}
