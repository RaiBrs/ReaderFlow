package com.rai.readerflow.controller;

import com.rai.readerflow.exception.ApiException;

import java.util.Map;
import java.util.Set;

final class JsonFields {
    private JsonFields() {}

    static void allowOnly(Map<String, Object> body, String... fields) {
        if (!Set.of(fields).containsAll(body.keySet())) {
            throw ApiException.invalid("A requisição contém campos não aceitos para esta operação.");
        }
    }

    static String text(Map<String, Object> body, String field, boolean required) {
        Object value = body.get(field);
        if (value instanceof String text) {
            return text;
        }
        if (value == null && !required) {
            return null;
        }
        throw ApiException.invalid(field + " deve ser um texto.");
    }

    static Integer integer(Map<String, Object> body, String field, boolean required) {
        Object value = body.get(field);
        // O tipo bruto do JSON distingue números inteiros, frações e strings.
        if (value instanceof Integer integer) {
            return integer;
        }
        if (value == null && !required) {
            return null;
        }
        throw ApiException.invalid(field + " deve ser um inteiro.");
    }
}
