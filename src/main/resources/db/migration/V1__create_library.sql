CREATE TABLE users (
    id UUID PRIMARY KEY,
    name TEXT,
    email TEXT NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL
);

CREATE TABLE books (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES users (id),
    title TEXT NOT NULL,
    author TEXT,
    total_pages INTEGER NOT NULL CHECK (total_pages > 0),
    current_page INTEGER NOT NULL CHECK (current_page >= 0 AND current_page <= total_pages)
);

CREATE INDEX books_owner_idx ON books (owner_id);

CREATE TABLE highlights (
    id UUID PRIMARY KEY,
    book_id UUID NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    page INTEGER CHECK (page > 0),
    content TEXT,
    CHECK (page IS NOT NULL OR (content IS NOT NULL AND CHAR_LENGTH(TRIM(content)) > 0))
);

CREATE INDEX highlights_book_page_idx ON highlights (book_id, page);
