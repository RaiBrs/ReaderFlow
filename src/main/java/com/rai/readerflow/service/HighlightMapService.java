package com.rai.readerflow.service;

import com.rai.readerflow.dto.HighlightMapData;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.exception.EditConflict;
import com.rai.readerflow.repository.HighlightMapRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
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

    @Transactional
    public HighlightMapData.MapSummary update(UUID owner, UUID mapId, HighlightMapData.Patch patch) {
        // A leitura e a gravação compartilham o bloqueio, inclusive entre instâncias do backend.
        var current = repository.findMapForUpdate(owner, mapId).orElseThrow(ApiException::mapNotFound);
        var changes = patch.changes();
        var expected = patch.expected();
        if ((changes.name() != null && !current.name().equals(expected.name()))
                || (changes.bookId() != null && !Objects.equals(current.bookId(), expected.bookId()))) {
            throw new EditConflict("O mapa foi alterado em outra aba. Confira os valores salvos.", current);
        }

        String name = changes.name() == null ? current.name() : validatedName(changes.name());
        return repository.update(owner, mapId, name, changes.bookId()).orElseThrow(ApiException::mapNotFound);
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

    // As consultas precisam enxergar a mesma versão do mapa durante uma edição concorrente.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public HighlightMapData.Overview overview(UUID owner, UUID mapId) {
        var map = repository.findMap(owner, mapId).orElseThrow(ApiException::mapNotFound);
        var links = repository.links(owner, mapId);
        var linkedIds = new HashSet<UUID>();
        for (var link : links) {
            linkedIds.add(link.firstId());
            linkedIds.add(link.secondId());
        }
        var entries = repository.initialEntries(owner, map.bookId(), linkedIds);
        return new HighlightMapData.Overview(entries, links, repository.hasMoreEntries(owner, entries.size()));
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
            // Uma exclusão concorrente pode remover um destaque antes da verificação da chave estrangeira.
            throw ApiException.highlightNotFound();
        }
        if (changed == 0) throw ApiException.highlightNotFound();
    }

    public void disconnect(UUID owner, UUID mapId, UUID first, UUID second) {
        requireMap(owner, mapId);
        repository.disconnect(owner, mapId, first, second);
    }
}
