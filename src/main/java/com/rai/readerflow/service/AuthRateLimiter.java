package com.rai.readerflow.service;

import com.rai.readerflow.repository.AuthProtectionRepository;
import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Service
public class AuthRateLimiter {
    private final AuthProtectionRepository attempts;
    private final boolean proxyRequired;
    private final byte[] proxyKey;

    public AuthRateLimiter(AuthProtectionRepository attempts,
                           @Value("${readerflow.login-proxy.required:false}") boolean proxyRequired,
                           @Value("${READERFLOW_LOGIN_PROXY_KEY:}") String proxyKey) {
        this.attempts = attempts;
        this.proxyRequired = proxyRequired;
        this.proxyKey = proxyKey.getBytes(StandardCharsets.UTF_8);
    }

    public Filter loginFilter(String path) {
        return (request, response, chain) -> {
            HttpServletRequest http = (HttpServletRequest) request;
            if (!path.equals(http.getRequestURI())) {
                chain.doFilter(request, response);
                return;
            }
            HttpServletResponse redirect = (HttpServletResponse) response;
            String address = loginAddress(http);
            if (address == null) {
                redirect.setStatus(HttpServletResponse.SC_FORBIDDEN);
                return;
            }
            if (!attempts.recordAttempt("login-address", address, 50)) {
                redirect.setStatus(HttpServletResponse.SC_FOUND);
                redirect.setHeader("Location", "/?login=limited");
                return;
            }
            chain.doFilter(request, response);
        };
    }

    private String loginAddress(HttpServletRequest request) {
        if (!proxyRequired) return request.getRemoteAddr();
        String key = request.getHeader("X-ReaderFlow-Proxy-Key");
        String address = request.getHeader("X-ReaderFlow-Client-IP");
        if (proxyKey.length == 0 || key == null || address == null
                || !MessageDigest.isEqual(proxyKey, key.getBytes(StandardCharsets.UTF_8))) {
            return null;
        }
        try {
            // Aceita somente IPs literais e unifica representações equivalentes de IPv6.
            return InetAddress.ofLiteral(address).getHostAddress();
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 3_600_000)
    public void removeExpired() {
        attempts.removeExpired();
    }
}
