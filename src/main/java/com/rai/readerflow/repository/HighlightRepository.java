package com.rai.readerflow.repository;

import com.rai.readerflow.entity.Highlight;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface HighlightRepository extends JpaRepository<Highlight, UUID> {
    List<Highlight> findAllByBookIdOrderByIdAsc(UUID bookId);

    Optional<Highlight> findByIdAndBookId(UUID id, UUID bookId);

    boolean existsByBookIdAndPageGreaterThan(UUID bookId, int page);
}
