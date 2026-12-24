package com.rai.readerflow.service;

import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.repository.AuthProtectionRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class AuthRateLimiter {
    private final AuthProtectionRepository attempts;

    public AuthRateLimiter(AuthProtectionRepository attempts) {
        this.attempts = attempts;
    }

    public void login(String address, String email) {
        requireAttempt("login-address", address, 50);
        requireAttempt("login-email", UserService.normalizeEmail(email), 8);
    }

    public void register(String address, String email) {
        requireAttempt("register-address", address, 10);
        requireAttempt("register-email", UserService.normalizeEmail(email), 3);
    }

    public void verify(String address) {
        requireAttempt("verify-address", address, 20);
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 3_600_000)
    public void removeExpired() {
        attempts.removeExpired();
    }

    private void requireAttempt(String scope, String subject, int limit) {
        if (!attempts.recordAttempt(scope, subject, limit)) throw ApiException.tooManyAttempts();
    }
}
