package com.rai.readerflow.service;

import com.rai.readerflow.dto.HighlightMapData;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.repository.HighlightMapRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class HighlightMapService {
    private final HighlightMapRepository repository;

    public HighlightMapService(HighlightMapRepository repository) {
        this.repository = repository;
    }

    public List<HighlightMapData.Entry> entries(UUID owner) {
        return repository.entries(owner);
    }

    public List<HighlightMapData.MapSummary> maps(UUID owner) {
        return repository.maps(owner);
    }

    public HighlightMapData.MapSummary create(UUID owner, String name, UUID bookId) {
        return repository.create(owner, validatedName(name), bookId).orElseThrow(ApiException::bookNotFound);
    }

    public HighlightMapData.MapSummary update(UUID owner, UUID mapId, String name, UUID bookId) {
        return repository.update(owner, mapId, validatedName(name), bookId).orElseThrow(ApiException::mapNotFound);
    }

    public void delete(UUID owner, UUID mapId) {
        if (!repository.delete(owner, mapId)) throw ApiException.mapNotFound();
    }

    private static String validatedName(String name) {
        String title = name.strip();
        if (title.isEmpty() || title.length() > 100) {
            throw ApiException.invalid("Informe um nome de até 100 caracteres.");
        }
        return title;
    }

    public List<HighlightMapData.Link> links(UUID owner, UUID mapId) {
        requireMap(owner, mapId);
        return repository.links(owner, mapId);
    }

    private void requireMap(UUID owner, UUID mapId) {
        if (!repository.ownsMap(owner, mapId)) throw ApiException.mapNotFound();
    }

    public void connect(UUID owner, UUID mapId, UUID first, UUID second) {
        requireMap(owner, mapId);
        if (first.equals(second)) throw ApiException.invalid("Escolha dois destaques diferentes.");
        int changed;
        try {
            changed = repository.connect(owner, mapId, first, second);
        } catch (DataIntegrityViolationException exception) {
            // A concurrent deletion may remove one endpoint before the FK is checked.
            throw ApiException.highlightNotFound();
        }
        if (changed == 0) throw ApiException.highlightNotFound();
    }

    public void disconnect(UUID owner, UUID mapId, UUID first, UUID second) {
        requireMap(owner, mapId);
        repository.disconnect(owner, mapId, first, second);
    }
}
