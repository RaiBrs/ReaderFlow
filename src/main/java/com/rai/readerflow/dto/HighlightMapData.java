package com.rai.readerflow.dto;

import java.util.UUID;

public final class HighlightMapData {
    private HighlightMapData() {}

    public record Entry(UUID id, UUID bookId, String bookTitle, Integer page, String content) {}

    public record Link(UUID firstId, UUID secondId) {}

    public record MapSummary(UUID id, String name, UUID bookId) {}
}
