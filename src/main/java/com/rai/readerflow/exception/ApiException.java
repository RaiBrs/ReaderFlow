package com.rai.readerflow.exception;

import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
    private final HttpStatus status;

    private ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus status() {
        return status;
    }

    public static ApiException invalid(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }

    public static ApiException tooManyAttempts() {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas. Aguarde 15 minutos e tente novamente.");
    }

    public static ApiException verificationUnavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "O envio de e-mail está indisponível. Tente novamente mais tarde.");
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }

    public static ApiException bookNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "Livro não encontrado.");
    }

    public static ApiException highlightNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "Destaque não encontrado.");
    }

    public static ApiException mapNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "Mapa não encontrado.");
    }
}
