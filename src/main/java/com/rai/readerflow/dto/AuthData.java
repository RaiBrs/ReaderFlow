package com.rai.readerflow.dto;

public final class AuthData {
    private AuthData() {}

    public record CsrfResponse(String headerName, String token) {}
}
