package com.rai.readerflow.dto;

import java.util.UUID;

public final class HighlightData {
    private HighlightData() {}

    public record Patch(boolean pageProvided, Integer page, boolean contentProvided, String content) {}

    public record Response(UUID id, Integer page, String content) {}
}
