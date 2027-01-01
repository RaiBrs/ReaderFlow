package com.rai.readerflow.config;

import com.rai.readerflow.dto.AuthData.TermsAcceptance;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizationRequestRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static com.rai.readerflow.dto.AuthData.CURRENT_TERMS;

final class GoogleAuthorizationRequests implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {
    private static final String ACCEPTANCE = TermsAcceptance.class.getName();
    private final HttpSessionOAuth2AuthorizationRequestRepository session =
            new HttpSessionOAuth2AuthorizationRequestRepository();

    @Override
    public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
        return session.loadAuthorizationRequest(request);
    }

    @Override
    public void saveAuthorizationRequest(OAuth2AuthorizationRequest authorization, HttpServletRequest request,
                                         HttpServletResponse response) {
        // O formulário de cadastro chega por POST após a validação do CSRF.
        if (authorization != null && "POST".equals(request.getMethod())
                && "true".equals(request.getParameter("accepted"))
                && CURRENT_TERMS.version().equals(request.getParameter("termsVersion"))) {
            var acceptance = new TermsAcceptance(CURRENT_TERMS.version(), Instant.now());
            authorization = OAuth2AuthorizationRequest.from(authorization)
                    .attributes(attributes -> attributes.put(ACCEPTANCE, acceptance))
                    .build();
        }
        session.saveAuthorizationRequest(authorization, request, response);
    }

    @Override
    public OAuth2AuthorizationRequest removeAuthorizationRequest(HttpServletRequest request, HttpServletResponse response) {
        // O Spring confere o state e consome a tentativa. O aceite só vale para este retorno.
        var authorization = session.removeAuthorizationRequest(request, response);
        if (authorization != null) {
            request.setAttribute(ACCEPTANCE, authorization.getAttribute(ACCEPTANCE));
        }
        return authorization;
    }

    static TermsAcceptance acceptance(HttpServletRequest request) {
        if (request.getAttribute(ACCEPTANCE) instanceof TermsAcceptance acceptance
                && CURRENT_TERMS.version().equals(acceptance.version())
                && acceptance.acceptedAt().plus(15, ChronoUnit.MINUTES).isAfter(Instant.now())) {
            return acceptance;
        }
        return null;
    }
}
