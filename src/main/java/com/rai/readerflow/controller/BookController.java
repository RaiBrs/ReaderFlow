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
                UUID.fromString(principal.getName()),
                JsonFields.text(body, "title", true),
                JsonFields.text(body, "author", false),
                JsonFields.integer(body, "totalPages", true));
        return ResponseEntity.created(URI.create("/api/books/" + book.id())).body(book);
    }

    @GetMapping
    List<BookData.Response> list(Principal principal) {
        return books.list(UUID.fromString(principal.getName()));
    }

    @GetMapping("/{bookId}")
    BookData.Response get(Principal principal, @PathVariable UUID bookId) {
        return books.get(UUID.fromString(principal.getName()), bookId);
    }

    @PatchMapping("/{bookId}")
    BookData.Response update(Principal principal, @PathVariable UUID bookId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "title", "author", "totalPages", "expected");
        BookData.Patch patch = new BookData.Patch(fields(body), fields(JsonFields.expected(body)),
                body.containsKey("author"));
        return books.update(UUID.fromString(principal.getName()), bookId, patch);
    }

    private static BookData.Fields fields(Map<?, ?> body) {
        return new BookData.Fields(
                JsonFields.text(body, "title", body.containsKey("title")),
                JsonFields.text(body, "author", false),
                JsonFields.integer(body, "totalPages", body.containsKey("totalPages")));
    }

    @PatchMapping("/{bookId}/progress")
    BookData.Response updateProgress(
            Principal principal, @PathVariable UUID bookId, @RequestBody Map<String, Object> body) {
        JsonFields.allowOnly(body, "currentPage", "expected");
        return books.updateProgress(
                UUID.fromString(principal.getName()), bookId, JsonFields.integer(body, "currentPage", true),
                JsonFields.integer(JsonFields.expected(body), "currentPage", true));
    }

    @DeleteMapping("/{bookId}")
    ResponseEntity<Void> delete(Principal principal, @PathVariable UUID bookId) {
        books.delete(UUID.fromString(principal.getName()), bookId);
        return ResponseEntity.noContent().build();
    }
}
