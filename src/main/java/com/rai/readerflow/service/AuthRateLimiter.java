package com.rai.readerflow.service;

import com.rai.readerflow.repository.AuthProtectionRepository;
import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class AuthRateLimiter {
    private final AuthProtectionRepository attempts;

    public AuthRateLimiter(AuthProtectionRepository attempts) {
        this.attempts = attempts;
    }

    public Filter loginFilter(String path) {
        return (request, response, chain) -> {
            HttpServletRequest http = (HttpServletRequest) request;
            if (path.equals(http.getRequestURI()) && !attempts.recordAttempt("login-address", http.getRemoteAddr(), 50)) {
                HttpServletResponse redirect = (HttpServletResponse) response;
                redirect.setStatus(HttpServletResponse.SC_FOUND);
                redirect.setHeader("Location", "/?login=limited");
                return;
            }
            chain.doFilter(request, response);
        };
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 3_600_000)
    public void removeExpired() {
        attempts.removeExpired();
    }
}
