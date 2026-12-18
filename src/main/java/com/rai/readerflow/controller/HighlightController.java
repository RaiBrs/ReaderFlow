package com.rai.readerflow.controller;

import com.rai.readerflow.dto.HighlightData;
import com.rai.readerflow.service.HighlightService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/books/{bookId}/highlights")
public class HighlightController {
    private final HighlightService highlights;

    public HighlightController(HighlightService highlights) {
        this.highlights = highlights;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    HighlightData.Response create(Principal principal, @PathVariable UUID bookId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "page", "content");
        return highlights.create(
                UUID.fromString(principal.getName()), bookId,
                JsonFields.integer(body, "page", false), JsonFields.text(body, "content", false));
    }

    @GetMapping
    List<HighlightData.Response> list(Principal principal, @PathVariable UUID bookId) {
        return highlights.list(UUID.fromString(principal.getName()), bookId);
    }

    @PatchMapping("/{highlightId}")
    HighlightData.Response update(
            Principal principal, @PathVariable UUID bookId, @PathVariable UUID highlightId,
            @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "page", "content");
        HighlightData.Patch patch = new HighlightData.Patch(
                body.containsKey("page"), JsonFields.integer(body, "page", false),
                body.containsKey("content"), JsonFields.text(body, "content", false));
        return highlights.update(UUID.fromString(principal.getName()), bookId, highlightId, patch);
    }

    @DeleteMapping("/{highlightId}")
    ResponseEntity<Void> delete(Principal principal, @PathVariable UUID bookId, @PathVariable UUID highlightId) {
        highlights.delete(UUID.fromString(principal.getName()), bookId, highlightId);
        return ResponseEntity.noContent().build();
    }
}
