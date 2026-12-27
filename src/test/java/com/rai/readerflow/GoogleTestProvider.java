package com.rai.readerflow;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.oauth2.client.endpoint.OAuth2AccessTokenResponseClient;
import org.springframework.security.oauth2.client.endpoint.OAuth2AuthorizationCodeGrantRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2AccessTokenResponse;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoderFactory;

import java.time.Instant;
import java.util.Map;

@TestConfiguration
class GoogleTestProvider {
    // Simula apenas a troca de código e a decodificação do token, sem chamadas externas.
    @Bean
    OAuth2AccessTokenResponseClient<OAuth2AuthorizationCodeGrantRequest> tokenClient() {
        return grant -> {
            var exchange = grant.getAuthorizationExchange();
            String code = exchange.getAuthorizationResponse().getCode();
            String nonce = (String) exchange.getAuthorizationRequest().getAdditionalParameters().get("nonce");
            return OAuth2AccessTokenResponse.withToken("test-access")
                    .tokenType(OAuth2AccessToken.TokenType.BEARER).expiresIn(300)
                    .additionalParameters(Map.of("id_token", code + ":" + nonce)).build();
        };
    }

    @Bean
    JwtDecoderFactory<ClientRegistration> decoderFactory() {
        return registration -> token -> {
            String[] fields = token.split(":");
            return Jwt.withTokenValue(token).header("alg", "RS256")
                    .issuer("https://accounts.google.com").subject(fields[0])
                    .claim("email", fields[1]).claim("email_verified", Boolean.parseBoolean(fields[2]))
                    .claim("nonce", fields[3]).issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(300))
                    .build();
        };
    }
}
