package com.rai.readerflow.service;

import com.rai.readerflow.dto.BookData;
import com.rai.readerflow.entity.Book;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.repository.BookRepository;
import com.rai.readerflow.repository.HighlightRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BookServiceTests {
    private final BookRepository books = mock(BookRepository.class);
    private final HighlightRepository highlights = mock(HighlightRepository.class);
    private final UUID owner = UUID.randomUUID();
    private final UUID bookId = UUID.randomUUID();
    private final BookService service = new BookService(books, highlights);
    private Book book;

    @BeforeEach
    void existingBook() {
        when(books.requireForUpdate(bookId, owner)).thenCallRealMethod();
        book = new Book(owner, "Livro", "Autor", 1000);
        when(books.findForUpdateByIdAndOwnerId(bookId, owner)).thenReturn(Optional.of(book));
    }

    private BookData.Response updateProgress(int page) {
        return service.updateProgress(owner, bookId, page, book.currentPage());
    }

    private BookData.Patch patch(String title, boolean authorProvided, String author, Integer totalPages) {
        var changes = new BookData.Fields(title, author, totalPages);
        var expected = new BookData.Fields(title == null ? null : book.title(),
                authorProvided ? book.author() : null, totalPages == null ? null : book.totalPages());
        return new BookData.Patch(changes, expected, authorProvided);
    }

    @ParameterizedTest
    @CsvSource({
            "0, 1000, 0, QUERO_LER",
            "1, 999, 0, LENDO",
            "999, 1, 99, LENDO",
            "1000, 0, 100, CONCLUIDO"
    })
    void derivesProgressAtBoundaries(int page, int remaining, int percent, String status) {
        var result = updateProgress(page);
        assertAll(
                () -> assertEquals(page, result.currentPage()),
                () -> assertEquals(remaining, result.remainingPages()),
                () -> assertEquals(percent, result.progressPercent()),
                () -> assertEquals(status, result.status().name()));
    }

    @Test
    void handlesLargePageCountsWithoutOverflow() {
        book.update("Livro", null, Integer.MAX_VALUE);
        var result = updateProgress(Integer.MAX_VALUE - 1);
        assertEquals(99, result.progressPercent());
        assertEquals(1, result.remainingPages());
    }

    @Test
    void onePageBookCanBeCompletedAndReturnedToZero() {
        book.update("Livro", null, 1);
        assertEquals(BookData.ReadingStatus.CONCLUIDO, updateProgress(1).status());
        assertEquals(BookData.ReadingStatus.QUERO_LER, updateProgress(0).status());
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 1001})
    void rejectsInvalidProgressWithoutChangingTheBook(int page) {
        book.updateProgress(50);
        ApiException error = assertThrows(ApiException.class, () -> updateProgress(page));
        assertEquals(400, error.status().value());
        assertEquals("currentPage deve estar entre 0 e 1000.", error.getMessage());
        assertEquals(50, book.currentPage());
    }

    @Test
    void recalculatesStatusWhenTotalChanges() {
        book.updateProgress(500);
        assertEquals(BookData.ReadingStatus.CONCLUIDO,
                service.update(owner, bookId, patch(null, false, null, 500)).status());
        assertEquals(BookData.ReadingStatus.LENDO,
                service.update(owner, bookId, patch(null, false, null, 501)).status());
    }

    @Test
    void distinguishesOmittedAuthorFromExplicitNull() {
        service.update(owner, bookId, patch("Novo título", false, null, null));
        assertEquals("Autor", book.author());
        service.update(owner, bookId, patch(null, true, null, null));
        assertNull(book.author());
    }

    @Test
    void rejectsReductionBelowCurrentPageBeforeChangingAnyField() {
        book.updateProgress(800);
        ApiException error = assertThrows(ApiException.class,
                () -> service.update(owner, bookId, patch("Outro", true, null, 799)));
        assertEquals(409, error.status().value());
        verifyNoInteractions(highlights);
        assertEquals("Livro", book.title());
        assertEquals("Autor", book.author());
        assertEquals(1000, book.totalPages());
    }

    @Test
    void rejectsReductionBelowAHighlight() {
        when(highlights.existsByBookIdAndPageGreaterThan(bookId, 900)).thenReturn(true);
        assertThrows(ApiException.class,
                () -> service.update(owner, bookId, patch(null, false, null, 900)));
        assertEquals(1000, book.totalPages());
    }

    @Test
    void missingOrUnownedBookCannotBeModified() {
        when(books.findForUpdateByIdAndOwnerId(bookId, owner)).thenReturn(Optional.empty());
        assertThrows(ApiException.class, () -> updateProgress(1));
        verifyNoInteractions(highlights);
    }

    @Test
    void acceptsTitleAndAuthorAtTheirMaximumOnCreateAndUpdate() {
        when(books.save(any(Book.class))).thenAnswer(call -> call.getArgument(0));
        String title = "T".repeat(300);
        String author = "A".repeat(200);
        assertEquals(title, service.create(owner, title, author, 100).title());
        var result = service.update(owner, bookId, patch(title, true, author, null));
        assertEquals(title, result.title());
        assertEquals(author, result.author());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsOversizedFieldsBeforeSavingOrChangingTheBook(boolean oversizedTitle) {
        String title = oversizedTitle ? "T".repeat(301) : "Novo";
        String author = oversizedTitle ? "Autor" : "A".repeat(201);
        var createError = assertThrows(ApiException.class, () -> service.create(owner, title, author, 100));
        assertEquals(400, createError.status().value());
        verify(books, never()).save(any());
        assertThrows(ApiException.class, () -> service.update(owner, bookId,
                patch(title, true, author, 500)));
        assertEquals("Livro", book.title());
        assertEquals("Autor", book.author());
        assertEquals(1000, book.totalPages());
    }
}
