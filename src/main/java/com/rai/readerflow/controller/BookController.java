package com.rai.readerflow.controller;

import com.rai.readerflow.dto.BookData;
import com.rai.readerflow.service.BookService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.rai.readerflow.controller.CurrentUser.ownerId;

@RestController
@RequestMapping("/api/books")
public class BookController {
    private final BookService books;

    public BookController(BookService books) {
        this.books = books;
    }

    @PostMapping
    ResponseEntity<BookData.Response> create(Principal principal, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "title", "author", "totalPages");
        BookData.Response book = books.create(
                ownerId(principal),
                JsonFields.text(body, "title", true),
                JsonFields.text(body, "author", false),
                JsonFields.integer(body, "totalPages", true));
        return ResponseEntity.created(URI.create("/api/books/" + book.id())).body(book);
    }

    @GetMapping
    List<BookData.Response> list(Principal principal) {
        return books.list(ownerId(principal));
    }

    @GetMapping("/{bookId}")
    BookData.Response get(Principal principal, @PathVariable UUID bookId) {
        return books.get(ownerId(principal), bookId);
    }

    @PatchMapping("/{bookId}")
    BookData.Response update(Principal principal, @PathVariable UUID bookId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "title", "author", "totalPages", "expected");
        Map<?, ?> expected = JsonFields.expected(body);
        BookData.Patch patch = new BookData.Patch(fields(body), expected == null ? null : fields(expected),
                body.containsKey("author"));
        return books.update(ownerId(principal), bookId, patch);
    }

    private static BookData.Fields fields(Map<?, ?> body) {
        return new BookData.Fields(
                JsonFields.text(body, "title", body.containsKey("title")),
                JsonFields.text(body, "author", false),
                JsonFields.integer(body, "totalPages", body.containsKey("totalPages")));
    }

    @PostMapping("/{bookId}/start")
    BookData.Response startReading(Principal principal, @PathVariable UUID bookId) {
        return books.startReading(ownerId(principal), bookId);
    }

    @PatchMapping("/{bookId}/progress")
    BookData.Response updateProgress(
            Principal principal, @PathVariable UUID bookId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "currentPage", "expected");
        Map<?, ?> expected = JsonFields.expected(body);
        return books.updateProgress(
                ownerId(principal), bookId, JsonFields.integer(body, "currentPage", true),
                expected == null ? null : JsonFields.integer(expected, "currentPage", true));
    }

    @DeleteMapping("/{bookId}")
    ResponseEntity<Void> delete(Principal principal, @PathVariable UUID bookId) {
        books.delete(ownerId(principal), bookId);
        return ResponseEntity.noContent().build();
    }
}
