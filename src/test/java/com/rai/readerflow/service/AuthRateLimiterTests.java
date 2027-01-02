package com.rai.readerflow.service;

import com.rai.readerflow.repository.AuthProtectionRepository;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class AuthRateLimiterTests {
    private static final String LOGIN = "/api/oauth2/authorization/google";
    private final AuthProtectionRepository attempts = mock(AuthProtectionRepository.class);

    @Test
    void separatesVisitorsBehindTheSameProxyAndNormalizesIpv6() throws Exception {
        var filter = new AuthRateLimiter(attempts, true, "test-key").loginFilter(LOGIN);
        when(attempts.recordAttempt("login-address", "192.0.2.2", 50)).thenReturn(true);
        when(attempts.recordAttempt("login-address", "2001:db8:0:0:0:0:0:1", 50)).thenReturn(true, false);
        assertEquals(200, login(filter, "192.0.2.2"));
        assertEquals(200, login(filter, "2001:db8::1"));
        assertEquals(302, login(filter, "2001:db8:0:0:0:0:0:1"));
    }

    @Test
    void refusesLoginWhenProductionHasNoKey() throws Exception {
        var filter = new AuthRateLimiter(attempts, true, "").loginFilter(LOGIN);
        assertEquals(403, login(filter, "192.0.2.2"));
        verifyNoInteractions(attempts);
    }

    private int login(Filter filter, String address) throws Exception {
        var request = new MockHttpServletRequest("GET", LOGIN);
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("X-ReaderFlow-Proxy-Key", "test-key");
        request.addHeader("X-ReaderFlow-Client-IP", address);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }
}
