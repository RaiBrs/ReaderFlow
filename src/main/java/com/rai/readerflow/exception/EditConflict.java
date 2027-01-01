package com.rai.readerflow.exception;

import com.rai.readerflow.dto.BookData;
import com.rai.readerflow.dto.HighlightData;

public class EditConflict extends RuntimeException {
    private final Object current;

    public EditConflict(BookData.Response current) {
        this("O livro foi alterado desde que você abriu a edição. Confira os valores salvos.", current);
    }

    public EditConflict(HighlightData.Response current) {
        this("O destaque foi alterado em outra aba. Confira os valores salvos.", current);
    }

    public EditConflict(String message, Object current) {
        super(message);
        this.current = current;
    }

    public Object current() {
        return current;
    }
}
