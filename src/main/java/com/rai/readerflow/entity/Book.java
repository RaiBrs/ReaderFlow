package com.rai.readerflow.entity;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "books")
public class Book {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, updatable = false)
    private UUID ownerId;

    @Column(nullable = false, columnDefinition = "text")
    private String title;

    @Column(columnDefinition = "text")
    private String author;

    private int totalPages;
    private int currentPage;

    protected Book() {}

    public Book(UUID ownerId, String title, String author, int totalPages) {
        this.ownerId = ownerId;
        update(title, author, totalPages);
    }

    public void update(String title, String author, int totalPages) {
        if (totalPages <= 0) {
            throw new IllegalArgumentException("totalPages deve ser positivo.");
        }
        if (totalPages < currentPage) {
            throw new IllegalArgumentException("O total de páginas ficaria abaixo da página atual.");
        }
        this.title = title;
        this.author = author;
        this.totalPages = totalPages;
    }

    public void updateProgress(int currentPage) {
        if (currentPage < 0 || currentPage > totalPages) {
            throw new IllegalArgumentException("currentPage deve estar entre 0 e " + totalPages + ".");
        }
        this.currentPage = currentPage;
    }

    public UUID id() { return id; }
    public String title() { return title; }
    public String author() { return author; }
    public int totalPages() { return totalPages; }
    public int currentPage() { return currentPage; }
}
