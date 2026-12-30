package com.rai.readerflow.exception;

import com.rai.readerflow.dto.BookData;

public class BookEditConflict extends RuntimeException {
    private final BookData.Response current;

    public BookEditConflict(BookData.Response current) {
        super("O livro foi alterado desde que você abriu a edição. Confira os valores salvos.");
        this.current = current;
    }

    public BookData.Response current() {
        return current;
    }
}
