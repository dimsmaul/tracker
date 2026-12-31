use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

pub struct Error(pub StatusCode);

pub type Res<T> = Result<T, Error>;

fn log(error: &sqlx::Error) -> Option<String> {
    let code = error
        .as_database_error()
        .and_then(|e| e.code().map(|c| c.into_owned()));
    eprintln!("database error {}", code.as_deref().unwrap_or("-"));
    code
}

impl From<sqlx::Error> for Error {
    fn from(error: sqlx::Error) -> Self {
        log(&error);
        Error(StatusCode::INTERNAL_SERVER_ERROR)
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        self.0.into_response()
    }
}

#[derive(Debug)]
pub enum Fail {
    BadRequest,
    ConfirmMismatch,
    Unauthenticated,
    WrongLogin,
    BadCsrf,
    NotFound,
    Conflict,
    TooManyAttempts,
    Internal,
}

pub type Api<T> = Result<T, Fail>;

impl IntoResponse for Fail {
    fn into_response(self) -> Response {
        let (status, code) = match self {
            Fail::BadRequest => (StatusCode::BAD_REQUEST, "bad_request"),
            Fail::ConfirmMismatch => (StatusCode::BAD_REQUEST, "confirm_mismatch"),
            Fail::Unauthenticated => (StatusCode::UNAUTHORIZED, "unauthenticated"),
            Fail::WrongLogin => (StatusCode::UNAUTHORIZED, "wrong_login"),
            Fail::BadCsrf => (StatusCode::FORBIDDEN, "bad_csrf"),
            Fail::NotFound => (StatusCode::NOT_FOUND, "not_found"),
            Fail::Conflict => (StatusCode::CONFLICT, "conflict"),
            Fail::TooManyAttempts => (StatusCode::TOO_MANY_REQUESTS, "too_many_attempts"),
            Fail::Internal => (StatusCode::INTERNAL_SERVER_ERROR, "internal"),
        };
        (status, Json(json!({ "error": code }))).into_response()
    }
}

impl From<sqlx::Error> for Fail {
    fn from(error: sqlx::Error) -> Self {
        match log(&error).as_deref() {
            Some("23505") => Fail::Conflict,
            Some("23503") => Fail::BadRequest,
            _ => Fail::Internal,
        }
    }
}

impl From<JsonRejection> for Fail {
    fn from(_: JsonRejection) -> Self {
        Fail::BadRequest
    }
}

impl From<PathRejection> for Fail {
    fn from(_: PathRejection) -> Self {
        Fail::BadRequest
    }
}
