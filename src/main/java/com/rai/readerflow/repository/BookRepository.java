package com.rai.readerflow.repository;

import com.rai.readerflow.entity.Book;
import com.rai.readerflow.exception.ApiException;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookRepository extends JpaRepository<Book, UUID> {
    List<Book> findAllByOwnerIdOrderByTitleAscIdAsc(UUID ownerId);

    Optional<Book> findByIdAndOwnerId(UUID id, UUID ownerId);

    boolean existsByIdAndOwnerId(UUID id, UUID ownerId);

    // Todas as escritas de progresso, total e destaques usam o mesmo livro como trava.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Book> findForUpdateByIdAndOwnerId(UUID id, UUID ownerId);

    default Book requireForUpdate(UUID id, UUID ownerId) {
        return findForUpdateByIdAndOwnerId(id, ownerId).orElseThrow(ApiException::bookNotFound);
    }
}
