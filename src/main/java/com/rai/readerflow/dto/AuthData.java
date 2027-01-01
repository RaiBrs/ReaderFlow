package com.rai.readerflow.dto;

import java.io.Serializable;
import java.time.Instant;

public final class AuthData {
    private AuthData() {}

    public record CsrfResponse(String headerName, String token, String parameterName) {}

    public record SignupTerms(String version, String terms, String privacy) {}

    public static final SignupTerms CURRENT_TERMS = new SignupTerms(
            "1",
            "Use sua conta para organizar suas leituras. Você é responsável pelo conteúdo que decide guardar.",
            "O ReaderFlow recebe do Google seu e-mail e um identificador de conta. Seus livros, páginas, "
                    + "destaques e mapas ficam associados à sua biblioteca privada.");

    public record TermsAcceptance(String version, Instant acceptedAt) implements Serializable {}
}
