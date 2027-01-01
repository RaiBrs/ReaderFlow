package com.rai.readerflow.service;

import com.rai.readerflow.dto.HighlightData;
import com.rai.readerflow.entity.Book;
import com.rai.readerflow.entity.Highlight;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.exception.EditConflict;
import com.rai.readerflow.repository.BookRepository;
import com.rai.readerflow.repository.HighlightRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class HighlightService {
    private final BookRepository books;
    private final HighlightRepository highlights;

    public HighlightService(BookRepository books, HighlightRepository highlights) {
        this.books = books;
        this.highlights = highlights;
    }

    @Transactional
    public HighlightData.Response create(UUID ownerId, UUID bookId, Integer page, String content) {
        Book book = books.requireForUpdate(bookId, ownerId);
        validate(book, page, content);
        return response(highlights.save(new Highlight(bookId, page, normalize(content))));
    }

    public List<HighlightData.Response> list(UUID ownerId, UUID bookId) {
        if (!books.existsByIdAndOwnerId(bookId, ownerId)) {
            throw ApiException.bookNotFound();
        }
        return highlights.findAllByBookIdOrderByIdAsc(bookId).stream()
                .map(HighlightService::response)
                .toList();
    }

    @Transactional
    public HighlightData.Response update(UUID ownerId, UUID bookId, UUID highlightId, HighlightData.Patch patch) {
        Book book = books.requireForUpdate(bookId, ownerId);
        Highlight highlight = findHighlight(bookId, highlightId);
        HighlightData.Fields expected = patch.expected();
        if (expected != null && (
                (patch.pageProvided() && !Objects.equals(highlight.page(), expected.page()))
                || (patch.contentProvided() && !Objects.equals(highlight.content(), expected.content())))) {
            throw new EditConflict(response(highlight));
        }

        Integer page = patch.pageProvided() ? patch.changes().page() : highlight.page();
        String content = patch.contentProvided() ? patch.changes().content() : highlight.content();

        // Valida o estado final após combinar os campos presentes com os valores atuais.
        validate(book, page, content);
        highlight.update(page, normalize(content));
        return response(highlight);
    }

    @Transactional
    public void delete(UUID ownerId, UUID bookId, UUID highlightId) {
        books.requireForUpdate(bookId, ownerId);
        highlights.delete(findHighlight(bookId, highlightId));
    }

    private Highlight findHighlight(UUID bookId, UUID highlightId) {
        return highlights.findByIdAndBookId(highlightId, bookId)
                .orElseThrow(ApiException::highlightNotFound);
    }

    private static void validate(Book book, Integer page, String content) {
        // Verifica o texto recebido antes de normalizar espaços ou alterar a entidade.
        if (content != null && content.length() > 10_000) {
            throw ApiException.invalid("A anotação ou citação deve ter no máximo 10000 caracteres.");
        }
        if (page != null && (page < 1 || page > book.totalPages())) {
            throw ApiException.invalid("page deve estar entre 1 e " + book.totalPages() + ".");
        }
        if (page == null && normalize(content) == null) {
            throw ApiException.invalid("Informe uma página ou um texto para o destaque.");
        }
    }

    private static String normalize(String content) {
        return content == null || content.isBlank() ? null : content;
    }

    private static HighlightData.Response response(Highlight highlight) {
        return new HighlightData.Response(highlight.id(), highlight.page(), highlight.content());
    }
}
