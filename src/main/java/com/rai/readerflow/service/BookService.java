package com.rai.readerflow.service;

import com.rai.readerflow.dto.BookData;
import com.rai.readerflow.dto.BookData.ReadingStatus;
import com.rai.readerflow.entity.Book;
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
public class BookService {
    private final BookRepository books;
    private final HighlightRepository highlights;

    public BookService(BookRepository books, HighlightRepository highlights) {
        this.books = books;
        this.highlights = highlights;
    }

    @Transactional
    public BookData.Response create(UUID ownerId, String title, String author, int totalPages) {
        validateTitle(title);
        validateAuthor(author);
        validateTotal(totalPages);
        Book book = new Book(ownerId, title.strip(), author, totalPages);
        return response(books.save(book));
    }

    public List<BookData.Response> list(UUID ownerId) {
        return books.findAllByOwnerIdOrderByTitleAscIdAsc(ownerId).stream()
                .map(BookService::response)
                .toList();
    }

    public BookData.Response get(UUID ownerId, UUID bookId) {
        return response(books.findByIdAndOwnerId(bookId, ownerId).orElseThrow(ApiException::bookNotFound));
    }

    @Transactional
    public BookData.Response update(UUID ownerId, UUID bookId, BookData.Patch patch) {
        Book book = books.requireForUpdate(bookId, ownerId);
        BookData.Fields changes = patch.changes();
        BookData.Fields expected = patch.expected();
        if (expected != null && (
                (changes.title() != null && !book.title().equals(expected.title()))
                || (patch.authorProvided() && !Objects.equals(book.author(), expected.author()))
                || (changes.totalPages() != null && !Objects.equals(book.totalPages(), expected.totalPages())))) {
            throw new EditConflict(response(book));
        }

        String title = changes.title() == null ? book.title() : changes.title();
        String author = patch.authorProvided() ? changes.author() : book.author();
        int totalPages = changes.totalPages() == null ? book.totalPages() : changes.totalPages();
        validateTitle(title);
        validateAuthor(author);
        validateTotal(totalPages);

        if (totalPages < book.totalPages()) {
            if (totalPages < book.currentPage()) {
                throw ApiException.conflict("O total de páginas ficaria abaixo da página atual.");
            }
            if (highlights.existsByBookIdAndPageGreaterThan(bookId, totalPages)) {
                throw ApiException.conflict("Há um destaque acima do novo total de páginas.");
            }
        }

        book.update(title.strip(), author, totalPages);
        return response(book);
    }

    @Transactional
    public BookData.Response startReading(UUID ownerId, UUID bookId) {
        Book book = books.requireForUpdate(bookId, ownerId);
        if (book.currentPage() != 0) {
            throw new EditConflict(response(book));
        }
        if (book.totalPages() == 1) {
            throw new EditConflict("O livro tem uma página. Atualize pela Biblioteca para concluir.", response(book));
        }
        book.updateProgress(1);
        return response(book);
    }

    @Transactional
    public BookData.Response updateProgress(UUID ownerId, UUID bookId, int page, Integer expectedPage) {
        Book book = books.requireForUpdate(bookId, ownerId);
        if (expectedPage != null && book.currentPage() != expectedPage) {
            throw new EditConflict(response(book));
        }
        if (page < 0 || page > book.totalPages()) {
            throw ApiException.invalid("currentPage deve estar entre 0 e " + book.totalPages() + ".");
        }

        book.updateProgress(page);
        return response(book);
    }

    @Transactional
    public void delete(UUID ownerId, UUID bookId) {
        // A FK remove os destaques na mesma operação de exclusão no banco.
        books.delete(books.requireForUpdate(bookId, ownerId));
    }

    private static void validateTitle(String title) {
        if (title == null || title.isBlank()) {
            throw ApiException.invalid("title deve conter um título.");
        }
        if (title.length() > 300) {
            throw ApiException.invalid("O título deve ter no máximo 300 caracteres.");
        }
    }

    private static void validateAuthor(String author) {
        if (author != null && author.length() > 200) {
            throw ApiException.invalid("O autor deve ter no máximo 200 caracteres.");
        }
    }

    private static void validateTotal(int totalPages) {
        if (totalPages <= 0) {
            throw ApiException.invalid("totalPages deve ser positivo.");
        }
    }

    private static BookData.Response response(Book book) {
        int currentPage = book.currentPage();
        int totalPages = book.totalPages();
        ReadingStatus status = ReadingStatus.LENDO;
        if (currentPage == 0) {
            status = ReadingStatus.QUERO_LER;
        } else if (currentPage == totalPages) {
            status = ReadingStatus.CONCLUIDO;
        }

        // A divisão inteira arredonda para baixo. O long evita overflow na multiplicação.
        int progressPercent = (int) (currentPage * 100L / totalPages);
        return new BookData.Response(
                book.id(), book.title(), book.author(), totalPages, currentPage,
                totalPages - currentPage, progressPercent, status);
    }
}
