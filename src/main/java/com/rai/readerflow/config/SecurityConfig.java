package com.rai.readerflow.config;

import com.rai.readerflow.service.AuthRateLimiter;
import com.rai.readerflow.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

@Configuration
@EnableScheduling
public class SecurityConfig {
    private static final String GOOGLE_LOGIN = "/api/oauth2/authorization/google";
    private static final String GOOGLE_CALLBACK = "/api/login/oauth2/code/google";

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, CsrfTokenRepository csrfTokens,
                                           UserService users, AuthRateLimiter limits,
                                           HttpServletRequest currentRequest) throws Exception {
        return http
                .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens))
                .requestCache(cache -> cache.disable())
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/api/auth/terms",
                                GOOGLE_LOGIN, GOOGLE_CALLBACK).permitAll()
                        .requestMatchers(HttpMethod.POST, GOOGLE_LOGIN).permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(limits.loginFilter(GOOGLE_LOGIN), OAuth2AuthorizationRequestRedirectFilter.class)
                .oauth2Login(login -> login
                        .authorizationEndpoint(endpoint -> endpoint.baseUri("/api/oauth2/authorization")
                                .authorizationRequestRepository(new GoogleAuthorizationRequests()))
                        .redirectionEndpoint(endpoint -> endpoint.baseUri("/api/login/oauth2/code/*"))
                        .userInfoEndpoint(endpoint -> endpoint.oidcUserService(google ->
                                users.googleLogin(google, GoogleAuthorizationRequests.acceptance(currentRequest))))
                        // A navegação permanece na origem do frontend atrás do proxy.
                        .successHandler((request, response, authentication) -> redirect(response, "/"))
                        .failureHandler((request, response, failure) -> {
                            boolean needsConsent = failure instanceof OAuth2AuthenticationException oauth
                                    && "consent_required".equals(oauth.getError().getErrorCode());
                            redirect(response, needsConsent ? "/?login=consent" : "/?login=error");
                        }))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(
                        (request, response, exception) -> response.setStatus(HttpServletResponse.SC_UNAUTHORIZED)))
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler((request, response, authentication) -> response.setStatus(
                                authentication == null ? HttpServletResponse.SC_UNAUTHORIZED
                                        : HttpServletResponse.SC_NO_CONTENT)))
                .build();
    }

    private static void redirect(HttpServletResponse response, String path) {
        response.setStatus(HttpServletResponse.SC_FOUND);
        response.setHeader("Location", path);
    }

    @Bean
    CsrfTokenRepository csrfTokenRepository() {
        return new HttpSessionCsrfTokenRepository();
    }
}
