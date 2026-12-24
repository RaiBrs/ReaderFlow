CREATE TABLE highlight_maps (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES users (id),
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100)
);

CREATE INDEX highlight_maps_owner_idx ON highlight_maps (owner_id);

ALTER TABLE highlight_links ADD COLUMN map_id UUID REFERENCES highlight_maps (id) ON DELETE CASCADE;

-- Preserve connections created before maps could be named.
INSERT INTO highlight_maps (id, owner_id, name)
SELECT gen_random_uuid(), b.owner_id, 'Conexões existentes'
FROM highlight_links l
JOIN highlights h ON h.id = l.first_id
JOIN books b ON b.id = h.book_id
GROUP BY b.owner_id;

UPDATE highlight_links l SET map_id = m.id
FROM highlights h JOIN books b ON b.id = h.book_id
JOIN highlight_maps m ON m.owner_id = b.owner_id
WHERE h.id = l.first_id;

ALTER TABLE highlight_links
    ALTER COLUMN map_id SET NOT NULL,
    DROP CONSTRAINT highlight_links_pkey,
    ADD PRIMARY KEY (map_id, first_id, second_id);

CREATE INDEX highlight_links_first_idx ON highlight_links (first_id);
