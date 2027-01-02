package com.rai.readerflow.service;

import com.rai.readerflow.dto.HighlightData;
import com.rai.readerflow.entity.Book;
import com.rai.readerflow.entity.Highlight;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.repository.BookRepository;
import com.rai.readerflow.repository.HighlightRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class HighlightServiceTests {
    private final UUID owner = UUID.randomUUID();
    private final UUID bookId = UUID.randomUUID();
    private final UUID highlightId = UUID.randomUUID();
    private final BookRepository books = mock(BookRepository.class);
    private final HighlightRepository highlights = mock(HighlightRepository.class);
    private final HighlightService service = new HighlightService(books, highlights);

    @BeforeEach
    void existingBook() {
        when(books.requireForUpdate(bookId, owner)).thenCallRealMethod();
        when(books.findForUpdateByIdAndOwnerId(bookId, owner))
                .thenReturn(Optional.of(new Book(owner, "Livro", null, 100)));
        when(highlights.save(any(Highlight.class))).thenAnswer(call -> call.getArgument(0));
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 100})
    void acceptsFirstAndLastPagesWithoutText(int page) {
        var result = service.create(owner, bookId, page, "   ");
        assertEquals(page, result.page());
        assertNull(result.content());
    }

    @Test
    void acceptsTextWithoutAPageAndPreservesThePassage() {
        var result = service.create(owner, bookId, null, "  Uma passagem  ");
        assertNull(result.page());
        assertEquals("  Uma passagem  ", result.content());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t\n"})
    void requiresUsefulReference(String content) {
        assertThrows(ApiException.class, () -> service.create(owner, bookId, null, content));
        verify(highlights, never()).save(any());
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 0, 101})
    void invalidPageIsRejectedEvenWithText(int page) {
        assertThrows(ApiException.class, () -> service.create(owner, bookId, page, "Texto"));
        verify(highlights, never()).save(any());
    }

    @Test
    void rejectedPatchPreservesTheOriginalReference() {
        Highlight highlight = new Highlight(bookId, 42, null);
        when(highlights.findByIdAndBookId(highlightId, bookId)).thenReturn(Optional.of(highlight));
        assertThrows(ApiException.class, () -> service.update(owner, bookId, highlightId,
                new HighlightData.Patch(true, false, new HighlightData.Fields(null, null),
                        new HighlightData.Fields(42, null))));
        assertEquals(42, highlight.page());
    }

    @Test
    void checksOwnershipBeforeLookingUpTheHighlight() {
        when(books.findForUpdateByIdAndOwnerId(bookId, owner)).thenReturn(Optional.empty());
        assertThrows(ApiException.class, () -> service.delete(owner, bookId, highlightId));
        verify(highlights, never()).findByIdAndBookId(any(), any());
        verify(highlights, never()).delete(any());
    }

    @Test
    void acceptsMaximumContentOnCreateAndUpdate() {
        String content = "A".repeat(10_000);
        assertEquals(content, service.create(owner, bookId, null, content).content());
        Highlight highlight = new Highlight(bookId, 42, "Original");
        when(highlights.findByIdAndBookId(highlightId, bookId)).thenReturn(Optional.of(highlight));
        assertEquals(content, service.update(owner, bookId, highlightId,
                new HighlightData.Patch(false, true, new HighlightData.Fields(null, content),
                        new HighlightData.Fields(null, "Original"))).content());
    }

    @ParameterizedTest
    @ValueSource(strings = {"A", " "})
    void rejectsOversizedContentEvenWithAValidPageAndPreservesTheHighlight(String character) {
        String content = character.repeat(10_001);
        var error = assertThrows(ApiException.class, () -> service.create(owner, bookId, 42, content));
        assertEquals(400, error.status().value());
        verify(highlights, never()).save(any());
        Highlight highlight = new Highlight(bookId, 42, "Original");
        when(highlights.findByIdAndBookId(highlightId, bookId)).thenReturn(Optional.of(highlight));
        assertThrows(ApiException.class, () -> service.update(owner, bookId, highlightId,
                new HighlightData.Patch(true, true, new HighlightData.Fields(50, content),
                        new HighlightData.Fields(42, "Original"))));
        assertEquals(42, highlight.page());
        assertEquals("Original", highlight.content());
    }
}
