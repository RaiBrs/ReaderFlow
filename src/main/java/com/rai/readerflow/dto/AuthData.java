package com.rai.readerflow.dto;

import java.io.Serializable;
import java.time.Instant;

public final class AuthData {
    private AuthData() {}

    public record CsrfResponse(String headerName, String token, String parameterName) {}

    public record TermsAcceptance(String version, Instant acceptedAt) implements Serializable {}
}
