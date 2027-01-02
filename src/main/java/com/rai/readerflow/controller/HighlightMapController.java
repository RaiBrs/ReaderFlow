package com.rai.readerflow.controller;

import com.rai.readerflow.dto.HighlightMapData;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.service.HighlightMapService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.rai.readerflow.controller.CurrentUser.ownerId;

@RestController
@RequestMapping("/api")
public class HighlightMapController {
    private final HighlightMapService map;

    public HighlightMapController(HighlightMapService map) {
        this.map = map;
    }

    @GetMapping("/highlights")
    List<HighlightMapData.Entry> entries(Principal principal) {
        return map.entries(ownerId(principal));
    }

    @GetMapping("/highlight-maps")
    List<HighlightMapData.MapSummary> maps(Principal principal) {
        return map.maps(ownerId(principal));
    }

    @PostMapping("/highlight-maps")
    @ResponseStatus(HttpStatus.CREATED)
    HighlightMapData.MapSummary create(Principal principal, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "name", "bookId");
        return map.create(ownerId(principal), JsonFields.text(body, "name", true), bookId(body));
    }

    @GetMapping("/highlight-maps/{mapId}/overview")
    HighlightMapData.Overview overview(Principal principal, @PathVariable UUID mapId) {
        return map.overview(ownerId(principal), mapId);
    }

    @GetMapping("/highlight-maps/{mapId}/links")
    List<HighlightMapData.Link> links(Principal principal, @PathVariable UUID mapId) {
        return map.links(ownerId(principal), mapId);
    }

    @PatchMapping("/highlight-maps/{mapId}")
    HighlightMapData.MapSummary update(Principal principal, @PathVariable UUID mapId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "name", "bookId", "expected");
        Map<?, ?> expected = JsonFields.expected(body);
        var changes = new HighlightMapData.Fields(JsonFields.text(body, "name", body.containsKey("name")), bookId(body));
        var original = new HighlightMapData.Fields(JsonFields.text(expected, "name", expected.containsKey("name")),
                expected.get("bookId") == null ? null : bookId(expected));
        return map.update(ownerId(principal), mapId, new HighlightMapData.Patch(changes, original));
    }

    private static UUID bookId(Map<?, ?> body) {
        if (!body.containsKey("bookId")) return null;
        String id = JsonFields.text(body, "bookId", true);
        try {
            UUID parsed = UUID.fromString(id);
            if (parsed.toString().equalsIgnoreCase(id)) return parsed;
        } catch (IllegalArgumentException ignored) {
            // O cliente recebe o mesmo erro para qualquer UUID inválido.
        }
        throw ApiException.invalid("Informe um identificador de livro válido.");
    }

    @DeleteMapping("/highlight-maps/{mapId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Principal principal, @PathVariable UUID mapId) {
        map.delete(ownerId(principal), mapId);
    }

    @PutMapping("/highlight-maps/{mapId}/links/{first}/{second}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void connect(Principal principal, @PathVariable UUID mapId, @PathVariable UUID first, @PathVariable UUID second) {
        map.connect(ownerId(principal), mapId, first, second);
    }

    @DeleteMapping("/highlight-maps/{mapId}/links/{first}/{second}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disconnect(Principal principal, @PathVariable UUID mapId, @PathVariable UUID first, @PathVariable UUID second) {
        map.disconnect(ownerId(principal), mapId, first, second);
    }
}
