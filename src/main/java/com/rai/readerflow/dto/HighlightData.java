package com.rai.readerflow.dto;

import java.util.UUID;

public final class HighlightData {
    private HighlightData() {}

    public record Fields(Integer page, String content) {}

    public record Patch(boolean pageProvided, boolean contentProvided, Fields changes, Fields expected) {}

    public record Response(UUID id, Integer page, String content) {}
}
