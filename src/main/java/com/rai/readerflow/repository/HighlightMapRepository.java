package com.rai.readerflow.repository;

import com.rai.readerflow.dto.HighlightMapData;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class HighlightMapRepository {
    private final JdbcClient jdbc;

    public HighlightMapRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<HighlightMapData.Entry> entries(UUID owner) {
        return jdbc.sql("""
                SELECT h.id, h.book_id, b.title AS book_title, h.page, h.content
                FROM highlights h JOIN books b ON b.id = h.book_id
                WHERE b.owner_id = :owner
                ORDER BY b.title, b.id, h.page NULLS LAST, h.id
                """).param("owner", owner).query(HighlightMapData.Entry.class).list();
    }

    public List<HighlightMapData.MapSummary> maps(UUID owner) {
        return jdbc.sql("SELECT id, name, book_id FROM highlight_maps WHERE owner_id = :owner ORDER BY name, id")
                .param("owner", owner).query(HighlightMapData.MapSummary.class).list();
    }

    public Optional<HighlightMapData.MapSummary> create(UUID owner, String name, UUID bookId) {
        return jdbc.sql("""
                INSERT INTO highlight_maps (id, owner_id, name, book_id)
                SELECT gen_random_uuid(), :owner, :name, :book
                WHERE CAST(:book AS uuid) IS NULL OR EXISTS (
                    SELECT 1 FROM books WHERE id = :book AND owner_id = :owner
                )
                RETURNING id, name, book_id
                """).param("owner", owner).param("name", name).param("book", bookId)
                .query(HighlightMapData.MapSummary.class).optional();
    }

    public boolean ownsMap(UUID owner, UUID mapId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM highlight_maps WHERE id = :map AND owner_id = :owner)")
                .param("map", mapId).param("owner", owner).query(Boolean.class).single();
    }

    public Optional<HighlightMapData.MapSummary> update(UUID owner, UUID mapId, String name, UUID bookId) {
        return jdbc.sql("""
                UPDATE highlight_maps SET name = :name, book_id = COALESCE(:book, book_id)
                WHERE id = :map AND owner_id = :owner
                  AND (CAST(:book AS uuid) IS NULL OR EXISTS (
                      SELECT 1 FROM books WHERE id = :book AND owner_id = :owner
                  ))
                RETURNING id, name, book_id
                """).param("name", name).param("map", mapId).param("owner", owner).param("book", bookId)
                .query(HighlightMapData.MapSummary.class).optional();
    }

    public boolean delete(UUID owner, UUID mapId) {
        return jdbc.sql("DELETE FROM highlight_maps WHERE id = :map AND owner_id = :owner")
                .param("map", mapId).param("owner", owner).update() == 1;
    }

    public List<HighlightMapData.Link> links(UUID owner, UUID mapId) {
        return jdbc.sql("""
                SELECT l.first_id, l.second_id FROM highlight_links l
                JOIN highlight_maps m ON m.id = l.map_id
                JOIN highlights a ON a.id = l.first_id
                JOIN highlights b ON b.id = l.second_id
                JOIN books ba ON ba.id = a.book_id
                JOIN books bb ON bb.id = b.book_id
                WHERE m.id = :map AND m.owner_id = :owner
                  AND ba.owner_id = :owner AND bb.owner_id = :owner
                ORDER BY l.first_id, l.second_id
                """).param("owner", owner).param("map", mapId).query(HighlightMapData.Link.class).list();
    }

    // The database orders the pair and checks ownership in the same statement.
    public int connect(UUID owner, UUID mapId, UUID first, UUID second) {
        return jdbc.sql("""
                INSERT INTO highlight_links (map_id, first_id, second_id)
                SELECT m.id, LEAST(a.id, b.id), GREATEST(a.id, b.id)
                FROM highlights a JOIN books ba ON ba.id = a.book_id
                CROSS JOIN highlights b JOIN books bb ON bb.id = b.book_id
                CROSS JOIN highlight_maps m
                WHERE a.id = :first AND b.id = :second
                  AND m.id = :map AND m.owner_id = :owner
                  AND ba.owner_id = :owner AND bb.owner_id = :owner
                ON CONFLICT (map_id, first_id, second_id) DO UPDATE SET second_id = EXCLUDED.second_id
                """).param("owner", owner).param("map", mapId).param("first", first).param("second", second).update();
    }

    public void disconnect(UUID owner, UUID mapId, UUID first, UUID second) {
        jdbc.sql("""
                DELETE FROM highlight_links l USING highlight_maps m, highlights a, highlights b, books ba, books bb
                WHERE l.first_id = LEAST(:first, :second) AND l.second_id = GREATEST(:first, :second)
                  AND l.map_id = m.id AND m.id = :map AND m.owner_id = :owner
                  AND a.id = l.first_id AND b.id = l.second_id
                  AND ba.id = a.book_id AND bb.id = b.book_id
                  AND ba.owner_id = :owner AND bb.owner_id = :owner
                """).param("owner", owner).param("map", mapId).param("first", first).param("second", second).update();
    }
}
