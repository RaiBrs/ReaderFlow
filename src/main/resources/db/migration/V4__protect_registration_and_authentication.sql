CREATE TABLE email_verifications (
    token_hash VARCHAR(64) PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX email_verifications_expiration_idx ON email_verifications (expires_at);

CREATE TABLE auth_attempts (
    scope TEXT NOT NULL,
    subject TEXT NOT NULL,
    window_expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL CHECK (attempts > 0),
    PRIMARY KEY (scope, subject)
);

CREATE INDEX auth_attempts_expiration_idx ON auth_attempts (window_expires_at);
