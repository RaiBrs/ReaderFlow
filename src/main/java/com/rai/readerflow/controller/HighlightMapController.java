package com.rai.readerflow.controller;

import com.rai.readerflow.dto.HighlightMapData;
import com.rai.readerflow.service.HighlightMapService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class HighlightMapController {
    private final HighlightMapService map;

    public HighlightMapController(HighlightMapService map) {
        this.map = map;
    }

    @GetMapping("/highlights")
    List<HighlightMapData.Entry> entries(Principal principal) {
        return map.entries(UUID.fromString(principal.getName()));
    }

    @GetMapping("/highlight-maps")
    List<HighlightMapData.MapSummary> maps(Principal principal) {
        return map.maps(UUID.fromString(principal.getName()));
    }

    @PostMapping("/highlight-maps")
    @ResponseStatus(HttpStatus.CREATED)
    HighlightMapData.MapSummary create(Principal principal, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "name");
        return map.create(UUID.fromString(principal.getName()), JsonFields.text(body, "name", true));
    }

    @GetMapping("/highlight-maps/{mapId}/links")
    List<HighlightMapData.Link> links(Principal principal, @PathVariable UUID mapId) {
        return map.links(UUID.fromString(principal.getName()), mapId);
    }

    @PatchMapping("/highlight-maps/{mapId}")
    HighlightMapData.MapSummary rename(Principal principal, @PathVariable UUID mapId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "name");
        return map.rename(UUID.fromString(principal.getName()), mapId, JsonFields.text(body, "name", true));
    }

    @PutMapping("/highlight-maps/{mapId}/links/{first}/{second}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void connect(Principal principal, @PathVariable UUID mapId, @PathVariable UUID first, @PathVariable UUID second) {
        map.connect(UUID.fromString(principal.getName()), mapId, first, second);
    }

    @DeleteMapping("/highlight-maps/{mapId}/links/{first}/{second}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void disconnect(Principal principal, @PathVariable UUID mapId, @PathVariable UUID first, @PathVariable UUID second) {
        map.disconnect(UUID.fromString(principal.getName()), mapId, first, second);
    }
}
