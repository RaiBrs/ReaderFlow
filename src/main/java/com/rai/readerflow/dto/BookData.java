package com.rai.readerflow.dto;

import java.util.UUID;

public final class BookData {
    private BookData() {}

    public record Patch(String title, boolean authorProvided, String author, Integer totalPages) {}

    public enum ReadingStatus { QUERO_LER, LENDO, CONCLUIDO }

    public record Response(
            UUID id, String title, String author, int totalPages, int currentPage,
            int remainingPages, int progressPercent, ReadingStatus status) {}
}
