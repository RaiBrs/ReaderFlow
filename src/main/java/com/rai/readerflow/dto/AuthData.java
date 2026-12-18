package com.rai.readerflow.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

import java.util.UUID;

public final class AuthData {
    private AuthData() {}

    public record Register(
            String name,
            @NotBlank @Email String email,
            @NotBlank String password) {}

    public record Login(@NotBlank @Email String email, @NotBlank String password) {}

    public record UserResponse(UUID id, String name, String email) {}

    public record CsrfResponse(String headerName, String token) {}
}
