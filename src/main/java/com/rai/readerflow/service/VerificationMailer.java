package com.rai.readerflow.service;

import com.rai.readerflow.exception.ApiException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

import java.net.URI;

@Component
public class VerificationMailer {
    private final ObjectProvider<JavaMailSender> senders;
    private final String publicUrl;
    private final String from;

    public VerificationMailer(ObjectProvider<JavaMailSender> senders,
                              @Value("${readerflow.verification.public-url}") String publicUrl,
                              @Value("${readerflow.verification.from}") String from,
                              Environment environment) {
        this.senders = senders;
        URI url = URI.create(publicUrl);
        boolean production = environment.acceptsProfiles(Profiles.of("prod"));
        boolean https = "https".equals(url.getScheme());
        if (url.getHost() == null || url.getRawUserInfo() != null || url.getRawQuery() != null
                || url.getRawFragment() != null || (!https && (production || !"http".equals(url.getScheme())))) {
            throw new IllegalArgumentException("Configure um endereço público válido para os links de confirmação.");
        }
        if (production && (from.isBlank() || senders.getIfAvailable() == null)) {
            throw new IllegalArgumentException("Configure o SMTP e o remetente de confirmação no perfil prod.");
        }
        this.publicUrl = url.toASCIIString().replaceFirst("/+$", "");
        this.from = from;
    }

    public void requireConfigured() {
        if (from.isBlank() || senders.getIfAvailable() == null) throw ApiException.verificationUnavailable();
    }

    public void send(String recipient, String token) {
        JavaMailSender sender = senders.getIfAvailable();
        if (sender == null || from.isBlank()) throw ApiException.verificationUnavailable();

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("Confirme seu e-mail no ReaderFlow");
        message.setText("""
                Abra o link para confirmar seu e-mail e criar sua senha. Ele é válido por 30 minutos.

                %s/#confirmar-email=%s

                Se você não solicitou o cadastro, ignore esta mensagem.
                """.formatted(publicUrl, token));
        try {
            sender.send(message);
        } catch (MailException exception) {
            throw ApiException.verificationUnavailable();
        }
    }
}
