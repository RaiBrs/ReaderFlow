package com.rai.readerflow.repository;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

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

    public void removeExpired() {
        jdbc.sql("DELETE FROM auth_attempts WHERE window_expires_at <= CURRENT_TIMESTAMP").update();
    }
}
