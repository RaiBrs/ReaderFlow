package com.rai.readerflow.entity;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "users")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(columnDefinition = "text")
    private String name;

    @Column(nullable = false, unique = true, columnDefinition = "text")
    private String email;

    @Column(unique = true)
    private String googleSubject;

    protected User() {}

    public UUID id() { return id; }
    public String name() { return name; }
    public String email() { return email; }
    public String googleSubject() { return googleSubject; }
}
