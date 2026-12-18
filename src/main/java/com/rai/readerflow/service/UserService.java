package com.rai.readerflow.service;

import com.rai.readerflow.dto.AuthData;
import com.rai.readerflow.entity.User;
import com.rai.readerflow.exception.ApiException;
import com.rai.readerflow.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Locale;

@Service
public class UserService {
    private final UserRepository users;
    private final PasswordEncoder passwords;

    public UserService(UserRepository users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    public AuthData.UserResponse register(AuthData.Register input) {
        User user = new User(input.name(), normalizeEmail(input.email()), passwords.encode(input.password()));
        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw ApiException.conflict("Não foi possível cadastrar a conta com esse e-mail.");
        }

        return new AuthData.UserResponse(user.id(), user.name(), user.email());
    }

    public static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
