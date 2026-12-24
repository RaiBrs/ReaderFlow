CREATE TABLE highlight_links (
    first_id UUID NOT NULL REFERENCES highlights (id) ON DELETE CASCADE,
    second_id UUID NOT NULL REFERENCES highlights (id) ON DELETE CASCADE,
    PRIMARY KEY (first_id, second_id),
    CHECK (first_id < second_id)
);

CREATE INDEX highlight_links_second_idx ON highlight_links (second_id);
