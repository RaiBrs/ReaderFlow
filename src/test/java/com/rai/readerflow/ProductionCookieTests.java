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

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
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
    void productionOnlyOffersGoogleLogin() throws Exception {
        String origin = "http://localhost:" + port;
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpRequest start = HttpRequest.newBuilder(URI.create(origin + "/api/oauth2/authorization/google")).build();
            HttpResponse<Void> response = client.send(start, HttpResponse.BodyHandlers.discarding());
            assertEquals(302, response.statusCode());
            assertTrue(response.headers().firstValue("Location").orElseThrow().startsWith("https://accounts.google.com/"));
        }
    }
}
