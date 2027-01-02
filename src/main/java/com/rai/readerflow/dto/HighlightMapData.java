package com.rai.readerflow.dto;

import java.util.UUID;
import java.util.List;

public final class HighlightMapData {
    private HighlightMapData() {}

    public record Entry(UUID id, UUID bookId, String bookTitle, Integer page, String content) {}

    public record Link(UUID firstId, UUID secondId) {}

    public record Overview(List<Entry> entries, List<Link> links, boolean hasMore) {}

    public record MapSummary(UUID id, String name, UUID bookId) {}

    public record Fields(String name, UUID bookId) {}

    public record Patch(Fields changes, Fields expected) {}
}
