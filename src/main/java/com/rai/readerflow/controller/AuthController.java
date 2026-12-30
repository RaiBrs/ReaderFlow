package com.rai.readerflow.controller;

import com.rai.readerflow.dto.AuthData;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    @GetMapping("/csrf")
    AuthData.CsrfResponse csrf(CsrfToken token) {
        return new AuthData.CsrfResponse(token.getHeaderName(), token.getToken(), token.getParameterName());
    }
}
