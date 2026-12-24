package com.rai.readerflow.repository;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public class AuthProtectionRepository {
    private final JdbcClient jdbc;

    public AuthProtectionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public boolean recordAttempt(String scope, String subject, int limit) {
        // The atomic update prevents concurrent requests from sharing the last available attempt.
        return jdbc.sql("""
                INSERT INTO auth_attempts (scope, subject, window_expires_at, attempts)
                VALUES (:scope, :subject, CURRENT_TIMESTAMP + INTERVAL '15 minutes', 1)
                ON CONFLICT (scope, subject) DO UPDATE
                SET attempts = CASE WHEN auth_attempts.window_expires_at <= CURRENT_TIMESTAMP
                                    THEN 1 ELSE auth_attempts.attempts + 1 END,
                    window_expires_at = CASE WHEN auth_attempts.window_expires_at <= CURRENT_TIMESTAMP
                                             THEN EXCLUDED.window_expires_at ELSE auth_attempts.window_expires_at END
                WHERE auth_attempts.window_expires_at <= CURRENT_TIMESTAMP OR auth_attempts.attempts < :limit
                """).param("scope", scope).param("subject", subject).param("limit", limit).update() == 1;
    }

    public void storeVerification(String email, String tokenHash) {
        jdbc.sql("""
                INSERT INTO email_verifications (email, token_hash, expires_at)
                VALUES (:email, :token, CURRENT_TIMESTAMP + INTERVAL '30 minutes')
                ON CONFLICT (email) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at
                """).param("email", email).param("token", tokenHash).update();
    }

    public Optional<String> consumeVerification(String tokenHash) {
        return jdbc.sql("""
                DELETE FROM email_verifications WHERE token_hash = :token AND expires_at > CURRENT_TIMESTAMP
                RETURNING email
                """).param("token", tokenHash).query(String.class).optional();
    }

    public void removeExpired() {
        jdbc.sql("DELETE FROM auth_attempts WHERE window_expires_at <= CURRENT_TIMESTAMP").update();
        jdbc.sql("DELETE FROM email_verifications WHERE expires_at <= CURRENT_TIMESTAMP").update();
    }
}
