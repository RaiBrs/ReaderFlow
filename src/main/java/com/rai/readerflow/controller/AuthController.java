package com.rai.readerflow.controller;

import com.rai.readerflow.dto.AuthData;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.service.AuthRateLimiter;
import com.rai.readerflow.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserService users;
    private final AuthenticationManager authenticationManager;
    private final SessionAuthenticationStrategy sessions;
    private final SecurityContextRepository contexts;
    private final AuthRateLimiter rateLimiter;
    private final boolean registrationOpen;

    public AuthController(UserService users, AuthenticationManager authenticationManager,
                          SessionAuthenticationStrategy sessions, SecurityContextRepository contexts,
                          AuthRateLimiter rateLimiter, Environment environment) {
        this.users = users;
        this.authenticationManager = authenticationManager;
        this.sessions = sessions;
        this.contexts = contexts;
        this.rateLimiter = rateLimiter;
        this.registrationOpen = !environment.acceptsProfiles(Profiles.of("prod"));
    }

    @GetMapping("/csrf")
    AuthData.CsrfResponse csrf(CsrfToken token) {
        return new AuthData.CsrfResponse(token.getHeaderName(), token.getToken());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    void register(@Valid @RequestBody AuthData.Register input, HttpServletRequest request) {
        if (!registrationOpen) throw ApiException.registrationClosed();
        rateLimiter.register(request.getRemoteAddr(), input.email());
        users.register(input);
    }

    @PostMapping("/login")
    ResponseEntity<Void> login(@Valid @RequestBody AuthData.Login input,
                               HttpServletRequest request, HttpServletResponse response) {
        rateLimiter.login(request.getRemoteAddr(), input.email());
        Authentication authentication = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(input.email(), input.password()));

        // Login por JSON passa pelo controller. A rotação de sessão e a gravação
        // do contexto são explícitas para autenticar as próximas requisições.
        sessions.onAuthentication(authentication, request, response);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return ResponseEntity.noContent().build();
    }
}
