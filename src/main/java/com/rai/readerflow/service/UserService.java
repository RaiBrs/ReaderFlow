package com.rai.readerflow.service;

import com.rai.readerflow.dto.AuthData;
import com.rai.readerflow.entity.User;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.repository.AuthProtectionRepository;
import com.rai.readerflow.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;

@Service
public class UserService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final AuthProtectionRepository verifications;
    private final VerificationMailer mailer;

    public UserService(UserRepository users, PasswordEncoder passwords,
                       AuthProtectionRepository verifications, VerificationMailer mailer) {
        this.users = users;
        this.passwords = passwords;
        this.verifications = verifications;
        this.mailer = mailer;
    }

    public void requestRegistration(AuthData.Register input) {
        mailer.requireConfigured();
        String email = normalizeEmail(input.email());
        if (users.existsByEmail(email)) return;

        byte[] secret = new byte[32];
        RANDOM.nextBytes(secret);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        verifications.storeVerification(email, hashToken(token));
        mailer.send(email, token);
    }

    @Transactional
    public void confirmRegistration(AuthData.Verify input) {
        String email = verifications.consumeVerification(hashToken(input.token()))
                .orElseThrow(() -> ApiException.invalid("Link de confirmação inválido ou expirado."));
        User user = new User(null, email, passwords.encode(input.password()));
        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw ApiException.conflict("Não foi possível cadastrar a conta com esse e-mail.");
        }

    }

    private static String hashToken(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 indisponível.", exception);
        }
    }

    public static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
