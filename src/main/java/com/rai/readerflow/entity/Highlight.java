package com.rai.readerflow.entity;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "highlights")
public class Highlight {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, updatable = false)
    private UUID bookId;

    private Integer page;

    @Column(columnDefinition = "text")
    private String content;

    protected Highlight() {}

    public Highlight(UUID bookId, Integer page, String content) {
        this.bookId = bookId;
        update(page, content);
    }

    public void update(Integer page, String content) {
        this.page = page;
        this.content = content;
    }

    public UUID id() { return id; }
    public Integer page() { return page; }
    public String content() { return content; }
}
