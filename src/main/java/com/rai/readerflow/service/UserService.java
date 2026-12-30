package com.rai.readerflow.service;

import com.rai.readerflow.dto.AuthData.TermsAcceptance;
import com.rai.readerflow.entity.User;
import com.rai.readerflow.repository.UserRepository;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.OidcUserInfo;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class UserService {
    private final UserRepository users;

    public UserService(UserRepository users) {
        this.users = users;
    }

    @Transactional
    public OidcUser googleLogin(OidcUserRequest request, TermsAcceptance acceptance) {
        // O Spring valida o ID token antes de entregar os dados a este serviço.
        OidcIdToken token = request.getIdToken();
        String subject = token.getSubject();
        String email = token.getEmail();
        if (subject == null || subject.isBlank() || email == null || !Boolean.TRUE.equals(token.getEmailVerified())
                || !email.toLowerCase(Locale.ROOT).matches("[^@\\s]+@gmail\\.com")) {
            throw new OAuth2AuthenticationException("invalid_identity");
        }

        User account = users.findByGoogleSubject(subject).orElseGet(() -> {
            if (acceptance == null) {
                throw new OAuth2AuthenticationException("consent_required");
            }
            users.createIfAbsent(UUID.randomUUID(), email.toLowerCase(Locale.ROOT), subject,
                    acceptance.version(), acceptance.acceptedAt());
            // Um e-mail já cadastrado nunca transfere a biblioteca para outro identificador.
            return users.findByGoogleSubject(subject)
                    .orElseThrow(() -> new OAuth2AuthenticationException("account_link_required"));
        });

        // Os controllers usam Principal.getName() como UUID local.
        OidcUserInfo identity = OidcUserInfo.builder().subject(subject)
                .claim("readerflow_id", account.id().toString()).build();
        return new DefaultOidcUser(List.of(new SimpleGrantedAuthority("ROLE_USER")), token, identity, "readerflow_id");
    }
}
