ALTER TABLE users
    ADD COLUMN terms_version TEXT,
    ADD COLUMN terms_accepted_at TIMESTAMPTZ,
    ADD CONSTRAINT users_terms_acceptance_check
        CHECK ((terms_version IS NULL) = (terms_accepted_at IS NULL));
