package com.rai.readerflow.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthData {
    private AuthData() {}

    public record Register(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 15, max = 128, message = "Use uma senha de 15 a 128 caracteres.") String password) {}

    public record Login(@NotBlank @Email @Size(max = 254) String email,
                        @NotBlank @Size(max = 128, message = "A senha deve ter até 128 caracteres.") String password) {}

    public record CsrfResponse(String headerName, String token) {}
}
