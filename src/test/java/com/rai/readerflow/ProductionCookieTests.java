package com.rai.readerflow;

import com.rai.readerflow.service.VerificationMailer;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"readerflow.verification.public-url=https://readerflow.example",
                      "readerflow.verification.from=verification@example.com"})
@ActiveProfiles("prod")
class ProductionCookieTests {
    @LocalServerPort
    private int port;

    @MockitoBean
    private VerificationMailer mailer;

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
}
