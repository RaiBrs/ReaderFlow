package com.rai.readerflow.repository;

import com.rai.readerflow.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByGoogleSubject(String googleSubject);

    // Dois primeiros acessos simultâneos devem compartilhar a mesma conta.
    @Modifying
    @Query(value = """
            INSERT INTO users (id, email, google_subject) VALUES (:id, :email, :subject)
            ON CONFLICT DO NOTHING
            """, nativeQuery = true)
    void createIfAbsent(UUID id, String email, String subject);
}
