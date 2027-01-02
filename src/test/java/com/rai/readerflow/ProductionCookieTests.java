package com.rai.readerflow;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "READERFLOW_LOGIN_PROXY_KEY=proxy-test-only")
@ActiveProfiles({"prod", "test"})
class ProductionCookieTests {
    @LocalServerPort
    private int port;

    @Test
    void productionSetsSecureHttpOnlyAndSameSiteOnTheSessionCookie() throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/auth/csrf")).build();
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<Void> response = client.send(request, HttpResponse.BodyHandlers.discarding());
            assertEquals(200, response.statusCode());
            String cookie = response.headers().firstValue("Set-Cookie").orElseThrow();
            assertTrue(cookie.contains("; Secure"));
            assertTrue(cookie.contains("; HttpOnly"));
            assertTrue(cookie.contains("; SameSite=Lax"));
        }
    }

    @Test
    void productionRejectsUnverifiedProxyHeaders() throws Exception {
        URI login = URI.create("http://localhost:" + port + "/api/oauth2/authorization/google");
        try (HttpClient client = HttpClient.newHttpClient()) {
            for (String key : new String[]{"", "wrong-key", "proxy-test-only"}) {
                String address = key.equals("proxy-test-only") ? "invalid" : "192.0.2.1";
                var request = HttpRequest.newBuilder(login).header("X-ReaderFlow-Client-IP", address);
                if (!key.isEmpty()) request.header("X-ReaderFlow-Proxy-Key", key);
                assertEquals(403, client.send(request.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
            }
        }
    }

    @Test
    void productionOnlyOffersGoogleLogin() throws Exception {
        String origin = "http://localhost:" + port;
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpRequest start = HttpRequest.newBuilder(URI.create(origin + "/api/oauth2/authorization/google"))
                    .header("X-ReaderFlow-Proxy-Key", "proxy-test-only")
                    .header("X-ReaderFlow-Client-IP", "192.0.2.1").build();
            HttpResponse<Void> response = client.send(start, HttpResponse.BodyHandlers.discarding());
            assertEquals(302, response.statusCode());
            assertTrue(response.headers().firstValue("Location").orElseThrow().startsWith("https://accounts.google.com/"));
        }
    }
}
