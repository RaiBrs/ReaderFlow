-- Um mapa pode reunir destaques de vários livros. A referência principal é opcional
-- para mapas anteriores à migração e para preservar o mapa ao excluir o livro.
ALTER TABLE highlight_maps ADD COLUMN book_id UUID REFERENCES books (id) ON DELETE SET NULL;
CREATE INDEX highlight_maps_book_idx ON highlight_maps (book_id);
