package com.rai.readerflow.service;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class VerificationMailerTests {
    @Test
    void sendsConfirmationToTheRequestedAddressWithTheTokenInTheFragment() {
        JavaMailSender sender = mock(JavaMailSender.class);
        StaticListableBeanFactory beans = new StaticListableBeanFactory();
        beans.addBean("mail", sender);
        VerificationMailer mailer = new VerificationMailer(beans.getBeanProvider(JavaMailSender.class),
                "https://readerflow.example/", "verification@example.com", new MockEnvironment());

        mailer.send("reader@example.com", "test-token");

        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(message.capture());
        assertArrayEquals(new String[]{"reader@example.com"}, message.getValue().getTo());
        assertEquals("verification@example.com", message.getValue().getFrom());
        assertTrue(message.getValue().getText().contains("https://readerflow.example/#confirmar-email=test-token"));
    }

    @Test
    void productionRejectsHttpInConfirmationLinks() {
        MockEnvironment production = new MockEnvironment();
        production.setActiveProfiles("prod");
        StaticListableBeanFactory beans = new StaticListableBeanFactory();
        beans.addBean("mail", mock(JavaMailSender.class));
        assertThrows(IllegalArgumentException.class, () ->
                new VerificationMailer(beans.getBeanProvider(JavaMailSender.class),
                        "http://readerflow.example", "verification@example.com", production));
    }
}
