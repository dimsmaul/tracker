use std::collections::HashMap;

use axum::extract::{Query, State};
use axum::http::header;
use axum::response::{IntoResponse, Response};

use crate::App;
use crate::error::{Api, Fail};
use crate::filter::Filter;
use crate::reports::{Account, Daily, Report, Session};
use crate::web::Admin;

const UNKNOWN: &str = "not available";

fn cell(value: &str) -> String {
    let guard = if value.starts_with(['=', '+', '-', '@', '\t', '\r']) {
        "'"
    } else {
        ""
    };
    format!("\"{guard}{}\"", value.replace('"', "\"\""))
}

fn line<'a>(cells: impl Iterator<Item = &'a str>) -> String {
    cells.map(cell).collect::<Vec<_>>().join(",") + "\r\n"
}

async fn render<T: Report>(app: &App, filter: &Filter) -> Api<String> {
    let rows: Vec<T> = filter.fetch(&app.db, T::SQL).await?;
    let mut out = line(T::HEADERS.iter().copied());
    for row in &rows {
        out += &line(row.cells().iter().map(|c| c.as_deref().unwrap_or(UNKNOWN)));
    }
    Ok(out)
}

pub async fn export(
    _: Admin,
    State(app): State<App>,
    Query(query): Query<HashMap<String, String>>,
) -> Api<Response> {
    let filter = Filter::new(&query)?;
    let body = match query.get("kind").map(String::as_str) {
        Some("accounts") => render::<Account>(&app, &filter).await?,
        Some("daily") => render::<Daily>(&app, &filter).await?,
        Some("sessions") => render::<Session>(&app, &filter).await?,
        _ => return Err(Fail::BadRequest),
    };
    Ok((
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8"),
            (
                header::CONTENT_DISPOSITION,
                "attachment; filename=\"report.csv\"",
            ),
        ],
        body,
    )
        .into_response())
}
