package com.rai.readerflow.entity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class BookTests {
    private final Book book = new Book(UUID.randomUUID(), "Livro", "Autor", 100);

    @Test
    void acceptsBothProgressBoundariesAndAllowsReturningToZero() {
        assertEquals(0, book.currentPage());
        book.updateProgress(100);
        assertEquals(100, book.currentPage());
        book.updateProgress(0);
        assertEquals(0, book.currentPage());
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 101})
    void rejectsInvalidProgressWithoutChangingThePreviousPage(int page) {
        book.updateProgress(42);
        assertThrows(IllegalArgumentException.class, () -> book.updateProgress(page));
        assertEquals(42, book.currentPage());
    }

    @Test
    void rejectsReducingTheTotalBelowProgressBeforeChangingAnyField() {
        book.updateProgress(42);
        assertThrows(IllegalArgumentException.class, () -> book.update("Outro", null, 41));
        assertEquals("Livro", book.title());
        assertEquals("Autor", book.author());
        assertEquals(100, book.totalPages());
        assertEquals(42, book.currentPage());
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -1})
    void rejectsNonPositiveTotals(int totalPages) {
        assertThrows(IllegalArgumentException.class, () -> new Book(UUID.randomUUID(), "Livro", null, totalPages));
    }
}
