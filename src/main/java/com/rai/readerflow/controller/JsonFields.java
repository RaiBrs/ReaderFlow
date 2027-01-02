package com.rai.readerflow.controller;

import com.rai.readerflow.exception.ApiException;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;

final class JsonFields {
    private JsonFields() {}

    static void allowOnly(Map<String, Object> body, String... fields) {
        if (!Set.of(fields).containsAll(body.keySet())) {
            throw ApiException.invalid("A requisição contém campos não aceitos para esta operação.");
        }
    }

    static Map<?, ?> expected(Map<String, Object> body) {
        Set<String> changed = new HashSet<>(body.keySet());
        changed.remove("expected");
        if (changed.isEmpty()) {
            throw ApiException.invalid("Informe pelo menos um campo para alterar.");
        }
        if (!body.containsKey("expected")) {
            throw ApiException.invalid("A edição precisa dos valores originais. Copie o rascunho e recarregue a página.");
        }
        if (!(body.get("expected") instanceof Map<?, ?> expected)
                || !expected.keySet().equals(changed)) {
            throw ApiException.invalid("Informe em expected o valor original de cada campo alterado.");
        }
        return expected;
    }

    static String text(Map<?, ?> body, String field, boolean required) {
        Object value = body.get(field);
        if (value instanceof String text) {
            return text;
        }
        if (value == null && !required) {
            return null;
        }
        throw ApiException.invalid(field + " deve ser um texto.");
    }

    static Integer integer(Map<?, ?> body, String field, boolean required) {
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
