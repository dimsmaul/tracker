CREATE TABLE IF NOT EXISTS teams (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    team_id BIGINT REFERENCES teams (id)
);

CREATE TABLE IF NOT EXISTS keys (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id),
    name TEXT NOT NULL,
    hash TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ,
    last_data_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS accounts (
    id BIGSERIAL PRIMARY KEY,
    tool TEXT NOT NULL,
    account TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tool, account)
);

CREATE TABLE IF NOT EXISTS request (
    id TEXT PRIMARY KEY,
    key_id BIGINT NOT NULL REFERENCES keys (id),
    account TEXT NOT NULL,
    tool TEXT NOT NULL,
    tool_version TEXT,
    session_id TEXT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    request_id TEXT NOT NULL,
    provider TEXT,
    model TEXT,
    tokens_input BIGINT,
    tokens_output BIGINT,
    tokens_cache_read BIGINT,
    tokens_cache_write BIGINT,
    tokens_reasoning BIGINT,
    cost_usd_estimate DOUBLE PRECISION,
    duration_ms BIGINT,
    ttft_ms BIGINT,
    status TEXT,
    error TEXT,
    attempt BIGINT,
    reasoning_effort TEXT,
    service_tier TEXT,
    project_name TEXT,
    project_path TEXT,
    project_repo TEXT,
    project_branch TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (tool, account) REFERENCES accounts (tool, account)
);

ALTER TABLE request ADD COLUMN IF NOT EXISTS prompt_id TEXT;

CREATE TABLE IF NOT EXISTS quota (
    tool TEXT NOT NULL,
    account TEXT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    windows TEXT NOT NULL,
    PRIMARY KEY (tool, account),
    FOREIGN KEY (tool, account) REFERENCES accounts (tool, account) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS request_session ON request (key_id, tool, session_id);
CREATE INDEX IF NOT EXISTS request_time ON request (occurred_at);

CREATE TABLE IF NOT EXISTS activity (
    id TEXT PRIMARY KEY,
    key_id BIGINT NOT NULL REFERENCES keys (id),
    account TEXT NOT NULL,
    tool TEXT NOT NULL,
    tool_version TEXT,
    session_id TEXT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    metric TEXT NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (tool, account) REFERENCES accounts (tool, account)
);

CREATE INDEX IF NOT EXISTS activity_time ON activity (occurred_at);

CREATE TABLE IF NOT EXISTS content (
    event_id TEXT PRIMARY KEY REFERENCES request (id) ON DELETE CASCADE,
    occurred_at TIMESTAMPTZ NOT NULL,
    prompt TEXT,
    response TEXT,
    tools TEXT
);

CREATE TABLE IF NOT EXISTS admin_session (
    token_hash TEXT PRIMARY KEY,
    csrf TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS audit (
    id BIGSERIAL PRIMARY KEY,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    admin TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL
);

CREATE OR REPLACE VIEW event AS
SELECT 'request' AS kind, key_id, account, tool, session_id, occurred_at, project_name, model,
       tokens_input, tokens_output, tokens_cache_read, tokens_cache_write, tokens_reasoning,
       cost_usd_estimate, NULL::TEXT AS metric, NULL::DOUBLE PRECISION AS value
FROM request
UNION ALL
SELECT 'activity', key_id, account, tool, session_id, occurred_at, NULL, NULL,
       NULL, NULL, NULL, NULL, NULL,
       NULL, metric, value
FROM activity;
