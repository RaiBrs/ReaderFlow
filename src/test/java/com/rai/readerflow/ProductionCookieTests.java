package com.rai.readerflow;

import com.jayway.jsonpath.JsonPath;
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
@ActiveProfiles("prod")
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
    void productionRejectsRegistrationEvenWithValidCsrf() throws Exception {
        String origin = "http://localhost:" + port;
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<String> csrf = client.send(HttpRequest.newBuilder(URI.create(origin + "/api/auth/csrf")).build(),
                    HttpResponse.BodyHandlers.ofString());
            String cookie = csrf.headers().firstValue("Set-Cookie").orElseThrow().split(";", 2)[0];
            String header = JsonPath.read(csrf.body(), "$.headerName");
            String token = JsonPath.read(csrf.body(), "$.token");
            HttpRequest register = HttpRequest.newBuilder(URI.create(origin + "/api/auth/register"))
                    .header("Cookie", cookie)
                    .header(header, token)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString("""
                            {"email":"closed@example.test","password":"senha-de-teste-comprida"}
                            """))
                    .build();
            HttpResponse<String> response = client.send(register, HttpResponse.BodyHandlers.ofString());
            assertEquals(403, response.statusCode());
            assertEquals("O cadastro público está fechado.", JsonPath.read(response.body(), "$.detail"));
        }
    }
}
