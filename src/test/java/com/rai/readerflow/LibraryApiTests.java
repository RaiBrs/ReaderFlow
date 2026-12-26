package com.rai.readerflow;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class LibraryApiTests {
    private static final String BOOKS = "/api/books";
    private static final String PASSWORD = "readerflow-test-password";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient database;

    @Test
    void connectsOnlyOwnedHighlightsAndRemovesLinksOnCascade() throws Exception {
        Client owner = registerAndLogin();
        Client other = registerAndLogin();
        String firstBook = createBook(owner, "Monte Cristo", 100);
        String secondBook = createBook(owner, "Dom Casmurro", 200);
        String otherBook = createBook(other, "Livro privado", 100);
        String first = createHighlight(owner, firstBook);
        String second = createHighlight(owner, secondBook);
        String foreign = createHighlight(other, otherBook);
        String maps = "/api/highlight-maps";
        mvc.perform(json(post(maps), owner, """
                {"name":"   "}
                """)).andExpect(status().isBadRequest());
        String mapPath = createMap(owner, "Conexões existentes");
        String links = mapPath + "/links";
        String secondLinks = createMap(owner, "Uma segunda leitura") + "/links";
        String pair = links + "/" + first + "/" + second;
        String reverse = links + "/" + second + "/" + first;

        mvc.perform(get("/api/highlights")).andExpect(status().isUnauthorized());
        mvc.perform(request(get("/api/highlights"), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2))).andExpect(jsonPath("$[0].bookTitle").value("Dom Casmurro"));
        mvc.perform(request(put(links + "/" + first + "/" + first), owner)).andExpect(status().isBadRequest());
        mvc.perform(request(put(links + "/" + first + "/" + foreign), owner)).andExpect(status().isNotFound());
        mvc.perform(request(put(pair), other)).andExpect(status().isNotFound());
        mvc.perform(request(put(pair), owner)).andExpect(status().isNoContent());
        mvc.perform(json(patch(mapPath), other, """
                {"name":"Outro leitor"}
                """)).andExpect(status().isNotFound());
        mvc.perform(json(patch(mapPath), owner, """
                {"name":"   "}
                """)).andExpect(status().isBadRequest());
        mvc.perform(json(patch(mapPath), owner, """
                {"name":"  Dantès na prisão  "}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Dantès na prisão"));
        mvc.perform(request(put(reverse), owner)).andExpect(status().isNoContent());
        mvc.perform(request(delete(reverse), other)).andExpect(status().isNotFound());
        mvc.perform(request(get(links), other)).andExpect(status().isNotFound());
        mvc.perform(request(get(maps), other)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(request(get(maps), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(2)));
        mvc.perform(request(get(links), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(request(get(secondLinks), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(request(put(secondLinks + "/" + first + "/" + second), owner)).andExpect(status().isNoContent());
        mvc.perform(request(delete(reverse), owner)).andExpect(status().isNoContent());
        mvc.perform(request(get(links), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(request(get(secondLinks), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(request(put(pair), owner)).andExpect(status().isNoContent());
        mvc.perform(request(delete(firstBook), owner)).andExpect(status().isNoContent());
        mvc.perform(request(get(links), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(request(get(secondLinks), owner)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void linksOnlyOwnedBooksAndDeletesOnlyTheSelectedMap() throws Exception {
        Client owner = registerAndLogin();
        Client other = registerAndLogin();
        String book = createBook(owner, "Monte Cristo", 100);
        String first = createHighlight(owner, book);
        String second = createHighlight(owner, book);
        String bookId = book.substring(BOOKS.length() + 1);
        String foreign = createBook(other, "Privado", 100).substring(BOOKS.length() + 1);
        String maps = "/api/highlight-maps";
        String body = "{\"name\":\"Prisão\",\"bookId\":\"%s\"}";
        mvc.perform(json(post(maps), owner, body.formatted("inválido"))).andExpect(status().isBadRequest());
        mvc.perform(json(post(maps), owner, body.formatted(foreign))).andExpect(status().isNotFound());
        var created = mvc.perform(json(post(maps), owner, body.formatted(bookId)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.bookId").value(bookId)).andReturn();
        String map = maps + "/" + JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        mvc.perform(json(patch(map), owner, body.formatted(foreign))).andExpect(status().isNotFound());
        mvc.perform(request(get(maps), owner)).andExpect(jsonPath("$[0].bookId").value(bookId));
        String pair = "/links/" + first + "/" + second;
        mvc.perform(request(put(map + pair), owner)).andExpect(status().isNoContent());
        String otherMap = createMap(owner, "Outro");
        mvc.perform(json(patch(otherMap), owner, body.formatted(bookId))).andExpect(status().isOk());
        mvc.perform(request(put(otherMap + pair), owner)).andExpect(status().isNoContent());
        mvc.perform(request(delete(map), other)).andExpect(status().isNotFound());
        mvc.perform(request(delete(map), owner)).andExpect(status().isNoContent());
        mvc.perform(request(get(map + "/links"), owner)).andExpect(status().isNotFound());
        mvc.perform(request(get(otherMap + "/links"), owner)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(request(get(book + "/highlights"), owner)).andExpect(jsonPath("$", hasSize(2)));
        mvc.perform(request(delete(book), owner)).andExpect(status().isNoContent());
        mvc.perform(request(get(maps), owner)).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].bookId").isEmpty());
    }

    private String createMap(Client reader, String name) throws Exception {
        MvcResult created = mvc.perform(json(post("/api/highlight-maps"), reader, """
                {"name":"%s"}
                """.formatted(name))).andExpect(status().isCreated()).andReturn();
        String id = JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        return "/api/highlight-maps/" + id;
    }

    private String createHighlight(Client reader, String bookPath) throws Exception {
        MvcResult created = mvc.perform(json(post(bookPath + "/highlights"), reader, """
                {"page":42}
                """)).andExpect(status().isCreated()).andReturn();
        return JsonPath.read(created.getResponse().getContentAsString(), "$.id");
    }

    @Test
    void followsTwoBooksAndPreservesHighlightsAfterCompletion() throws Exception {
        Client reader = registerAndLogin();
        String firstBook = createBook(reader, "O Conde de Monte Cristo", 1000);
        String secondBook = createBook(reader, "Dom Casmurro", 200);
        mvc.perform(request(get(BOOKS), reader))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(2)));

        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":999}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.progressPercent").value(99))
                .andExpect(jsonPath("$.remainingPages").value(1)).andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(json(patch(secondBook + "/progress"), reader, """
                {"currentPage":1}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":1000}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONCLUIDO"))
                .andExpect(jsonPath("$.progressPercent").value(100));
        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":999.5}
                """)).andExpect(status().isBadRequest());

        String passages = firstBook + "/highlights";
        mvc.perform(json(post(passages), reader, """
                {"page":950,"content":"Trecho para o artigo"}
                """)).andExpect(status().isCreated());
        mvc.perform(request(get(passages), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].content").value("Trecho para o artigo"));
        mvc.perform(request(get(firstBook), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONCLUIDO"));

        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":949}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(json(patch(firstBook), reader, """
                {"title":"Título que deve ser preservado apenas se a edição passar","totalPages":949}
                """)).andExpect(status().isConflict());
        mvc.perform(request(get(firstBook), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(1000))
                .andExpect(jsonPath("$.title").value("O Conde de Monte Cristo"));
        mvc.perform(json(patch(firstBook), reader, """
                {"totalPages":950,"author":null}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.totalPages").value(950));

        mvc.perform(request(delete(firstBook), reader)).andExpect(status().isNoContent());
        UUID deletedId = UUID.fromString(firstBook.substring(BOOKS.length() + 1));
        assertEquals(0L, database.sql("SELECT count(*) FROM highlights WHERE book_id = :id")
                .param("id", deletedId).query(Long.class).single());
        mvc.perform(request(get(passages), reader)).andExpect(status().isNotFound());
        mvc.perform(request(get(secondBook), reader)).andExpect(status().isOk());
    }

    @Test
    void listsAndDeletesOnlyTheAuthenticatedReadersCopy() throws Exception {
        Client first = registerAndLogin();
        Client second = registerAndLogin();
        String firstBook = createBook(first, "Mesmo título", 100);
        String secondBook = createBook(second, "Mesmo título", 200);

        mvc.perform(get(BOOKS)).andExpect(status().isUnauthorized());
        mvc.perform(delete(firstBook).session(first.session())).andExpect(status().isForbidden());
        mvc.perform(request(delete(firstBook), second)).andExpect(status().isNotFound());
        mvc.perform(request(get(BOOKS), first)).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].totalPages").value(100));

        mvc.perform(request(delete(firstBook), first)).andExpect(status().isNoContent());
        mvc.perform(request(delete(firstBook), first)).andExpect(status().isNotFound());
        mvc.perform(request(get(BOOKS), first)).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(request(get(BOOKS), second)).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(secondBook.substring(BOOKS.length() + 1)));
    }

    @Test
    void isolatesAccountsAndChecksHighlightBelongsToTheBookInThePath() throws Exception {
        Client owner = registerAndLogin();
        Client stranger = registerAndLogin();
        String ownedBook = createBook(owner, "Livro privado", 100);
        String otherBook = createBook(owner, "Outro livro", 100);
        MvcResult created = mvc.perform(json(post(ownedBook + "/highlights"), owner, """
                {"page":42}
                """)).andExpect(status().isCreated()).andReturn();
        String highlightId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        String highlight = ownedBook + "/highlights/" + highlightId;

        mvc.perform(request(get(BOOKS), stranger)).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(request(get(ownedBook), stranger)).andExpect(status().isNotFound());
        mvc.perform(json(patch(ownedBook), stranger, """
                {"title":"Tentativa"}
                """)).andExpect(status().isNotFound());
        mvc.perform(json(patch(ownedBook + "/progress"), stranger, """
                {"currentPage":1}
                """)).andExpect(status().isNotFound());
        mvc.perform(request(delete(ownedBook), stranger)).andExpect(status().isNotFound());
        mvc.perform(json(post(ownedBook + "/highlights"), stranger, """
                {"page":1}
                """)).andExpect(status().isNotFound());
        mvc.perform(request(get(ownedBook + "/highlights"), stranger)).andExpect(status().isNotFound());
        mvc.perform(json(patch(highlight), stranger, """
                {"content":"Tentativa"}
                """)).andExpect(status().isNotFound());
        mvc.perform(request(delete(highlight), stranger)).andExpect(status().isNotFound());
        mvc.perform(request(delete(otherBook + "/highlights/" + highlightId), owner))
                .andExpect(status().isNotFound());
        mvc.perform(request(get(ownedBook + "/highlights"), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].page").value(42));
    }

    @Test
    void validatesTheFinalHighlightAfterApplyingAPatch() throws Exception {
        Client reader = registerAndLogin();
        String passages = createBook(reader, "Livro de uma página", 1) + "/highlights";
        mvc.perform(json(post(passages), reader, """
                {"page":0,"content":"Texto válido"}
                """)).andExpect(status().isBadRequest());

        MvcResult created = mvc.perform(json(post(passages), reader, """
                {"page":1}
                """)).andExpect(status().isCreated()).andReturn();
        String id = JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        String url = passages + "/" + id;
        mvc.perform(json(patch(url), reader, """
                {"page":null}
                """)).andExpect(status().isBadRequest());
        mvc.perform(request(get(passages), reader)).andExpect(jsonPath("$[0].page").value(1));
        mvc.perform(json(patch(url), reader, """
                {"page":null,"content":"Somente texto"}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.page").isEmpty())
                .andExpect(jsonPath("$.content").value("Somente texto"));
        mvc.perform(request(delete(url), reader)).andExpect(status().isNoContent());
        mvc.perform(request(get(passages), reader)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void requiresCsrfAndInvalidatesTheSessionAtLogout() throws Exception {
        Client reader = registerAndLogin();
        mvc.perform(get(BOOKS)).andExpect(status().isUnauthorized());
        mvc.perform(post(BOOKS).session(reader.session())).andExpect(status().isForbidden());
        mvc.perform(request(post("/api/auth/logout"), reader)).andExpect(status().isNoContent());
        mvc.perform(get(BOOKS).session(reader.session())).andExpect(status().isUnauthorized());
    }

    @Test
    void cannotReduceTotalAndCreateAnOutOfRangeHighlightConcurrently() throws Exception {
        Client reader = registerAndLogin();
        String book = createBook(reader, "Edição em revisão", 100);
        CountDownLatch start = new CountDownLatch(1);

        try (var executor = Executors.newFixedThreadPool(2)) {
            var reduce = executor.submit(() -> {
                start.await();
                return mvc.perform(json(patch(book), reader, """
                        {"totalPages":50}
                        """)).andReturn().getResponse().getStatus();
            });
            var highlight = executor.submit(() -> {
                start.await();
                return mvc.perform(json(post(book + "/highlights"), reader, """
                        {"page":80}
                        """)).andReturn().getResponse().getStatus();
            });
            start.countDown();

            int reduced = reduce.get(10, TimeUnit.SECONDS);
            int highlighted = highlight.get(10, TimeUnit.SECONDS);
            assertTrue((reduced == 200 && highlighted == 400) || (reduced == 409 && highlighted == 201),
                    () -> "Redução retornou " + reduced + ", destaque retornou " + highlighted);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{}", "{\"currentPage\":null}", "{\"currentPage\":-1}",
            "{\"currentPage\":101}", "{\"currentPage\":1.5}", "{\"currentPage\":\"1\"}",
            "{\"currentPage\":2147483648}", "{\"currentPage\":1,\"ownerId\":\"another-account\"}"
    })
    void rejectsInvalidProgressJsonAndPreservesStoredProgress(String body) throws Exception {
        Client reader = registerAndLogin();
        String book = createBook(reader, "Limites", 100);
        mvc.perform(json(patch(book + "/progress"), reader, "{\"currentPage\":42}"))
                .andExpect(status().isOk());
        mvc.perform(json(patch(book + "/progress"), reader, body)).andExpect(status().isBadRequest());
        mvc.perform(request(get(book), reader)).andExpect(jsonPath("$.currentPage").value(42));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"title\":\"   \",\"totalPages\":100}",
            "{\"title\":\"Livro\",\"totalPages\":0}",
            "{\"title\":\"Livro\",\"totalPages\":-1}",
            "{\"title\":\"Livro\",\"totalPages\":1.5}",
            "{\"title\":\"Livro\",\"totalPages\":\"100\"}",
            "{\"title\":\"Livro\"}",
            "{\"title\":\"Livro\",\"totalPages\":100,\"status\":\"CONCLUIDO\"}"
    })
    void rejectsInvalidBookJsonWithoutCreatingARecord(String body) throws Exception {
        Client reader = registerAndLogin();
        mvc.perform(json(post(BOOKS), reader, body)).andExpect(status().isBadRequest());
        mvc.perform(request(get(BOOKS), reader)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void partialEditsPreserveOmittedFieldsAndAllowClearingAuthor() throws Exception {
        Client reader = registerAndLogin();
        String book = createBook(reader, "Livro", 100);
        mvc.perform(json(patch(book), reader, "{\"author\":\"Autor\"}")).andExpect(status().isOk());
        mvc.perform(json(patch(book), reader, "{\"title\":\"Novo título\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.author").value("Autor"))
                .andExpect(jsonPath("$.totalPages").value(100));
        mvc.perform(json(patch(book), reader, "{\"title\":null}")).andExpect(status().isBadRequest());
        mvc.perform(json(patch(book), reader, "{\"author\":null}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.author").isEmpty());
        mvc.perform(request(get(book), reader)).andExpect(jsonPath("$.title").value("Novo título"));
    }

    @Test
    void rotatesSessionAndRejectsThePreLoginCsrfToken() throws Exception {
        Client reader = registerAndLogin();
        String previousId = reader.session().getId();
        // Usa uma sessão já existente para verificar a troca do token e do ID no login.
        String email = UUID.randomUUID() + "@example.com";
        completeRegistration(reader, email);
        mvc.perform(json(post("/api/auth/login"), reader, """
                {"email":"%s","password":"%s"}
                """.formatted(email, PASSWORD)).with(request -> {
                    // MockMvc precisa simular também a sessão válida enviada pelo navegador.
                    request.setRequestedSessionId(previousId);
                    request.setRequestedSessionIdValid(true);
                    return request;
                })).andExpect(status().isNoContent());
        assertNotEquals(previousId, reader.session().getId());
        mvc.perform(json(post(BOOKS), reader, "{\"title\":\"Livro\",\"totalPages\":10}"))
                .andExpect(status().isForbidden());
        Client refreshed = csrf(reader.session());
        createBook(refreshed, "Livro", 10);
    }

    @Test
    void duplicateEmailCannotReplaceTheExistingPassword() throws Exception {
        Client anonymous = csrf(null);
        String email = UUID.randomUUID() + "@example.com";
        completeRegistration(anonymous, email);
        mvc.perform(json(post("/api/auth/register"), anonymous, """
                {"email":"%s","password":"outra-senha-comprida"}
                """.formatted(email.toUpperCase(java.util.Locale.ROOT)))).andExpect(status().isConflict());
        mvc.perform(json(post("/api/auth/login"), anonymous, """
                {"email":"%s","password":"%s"}
                """.formatted(email, PASSWORD))).andExpect(status().isNoContent());
    }

    @Test
    void registrationRejectsPasswordsOutsideTheAllowedLength() throws Exception {
        Client anonymous = csrf(null);
        String email = UUID.randomUUID() + "@example.com";
        mvc.perform(registrationRequest(anonymous, email, "curta")).andExpect(status().isBadRequest());
        mvc.perform(registrationRequest(anonymous, email, "a".repeat(129))).andExpect(status().isBadRequest());
        assertEquals(0L, database.sql("SELECT count(*) FROM users WHERE email = :email")
                .param("email", email).query(Long.class).single());
    }

    @Test
    void loginLimitsTheNormalizedEmailAcrossDifferentAddressesAndResetsAfterTheWindow() throws Exception {
        Client first = csrf(null);
        Client other = csrf(null);
        String email = UUID.randomUUID() + "@example.com";
        completeRegistration(first, email);
        for (int index = 0; index < 8; index++) {
            mvc.perform(loginRequest(first, email, "senha-incorreta")).andExpect(status().isUnauthorized());
        }
        mvc.perform(loginRequest(other, email.toUpperCase(java.util.Locale.ROOT), PASSWORD))
                .andExpect(status().isTooManyRequests());
        database.sql("""
                UPDATE auth_attempts SET window_expires_at = CURRENT_TIMESTAMP
                WHERE scope = 'login-email' AND subject = :email
                """).param("email", email).update();
        mvc.perform(loginRequest(other, email, PASSWORD)).andExpect(status().isNoContent());
    }

    @Test
    void registrationLimitsBothTheEmailAndTheAddress() throws Exception {
        Client first = csrf(null);
        Client other = csrf(null);
        String email = UUID.randomUUID() + "@example.com";
        completeRegistration(first, email);
        for (int index = 0; index < 2; index++) {
            mvc.perform(registrationRequest(first, email, PASSWORD)).andExpect(status().isConflict());
        }
        mvc.perform(registrationRequest(other, email, PASSWORD)).andExpect(status().isTooManyRequests());
        for (int index = 0; index < 7; index++) {
            completeRegistration(first, UUID.randomUUID() + "@example.com");
        }
        mvc.perform(registrationRequest(first, UUID.randomUUID() + "@example.com", PASSWORD))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void rejectsOversizedBookFieldsThroughTheApiWithoutChangingStoredData() throws Exception {
        Client reader = registerAndLogin();
        String title = "T".repeat(300);
        String author = "A".repeat(200);
        String book = mvc.perform(json(post(BOOKS), reader,
                        "{\"title\":\"%s\",\"author\":\"%s\",\"totalPages\":100}".formatted(title, author)))
                .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        for (String field : new String[]{"title", "author"}) {
            String tooLong = "X".repeat(field.equals("title") ? 301 : 201);
            String createBody = field.equals("title")
                    ? "{\"title\":\"%s\",\"totalPages\":100}".formatted(tooLong)
                    : "{\"title\":\"Livro\",\"totalPages\":100,\"author\":\"%s\"}".formatted(tooLong);
            mvc.perform(json(post(BOOKS), reader,
                            createBody))
                    .andExpect(status().isBadRequest());
            mvc.perform(json(patch(book), reader, "{\"%s\":\"%s\"}".formatted(field, tooLong)))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(request(get(BOOKS), reader)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(request(get(book), reader)).andExpect(jsonPath("$.title").value(title))
                .andExpect(jsonPath("$.author").value(author));
    }

    @Test
    void rejectsOversizedHighlightContentThroughTheApiWithoutChangingStoredData() throws Exception {
        Client reader = registerAndLogin();
        String book = createBook(reader, "Livro", 100);
        String highlights = book + "/highlights";
        String content = "A".repeat(10_000);
        String created = mvc.perform(json(post(highlights), reader,
                        "{\"content\":\"%s\"}".formatted(content)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String highlight = highlights + "/" + JsonPath.read(created, "$.id");
        mvc.perform(json(post(highlights), reader,
                        "{\"page\":42,\"content\":\"%s\"}".formatted(content + "A")))
                .andExpect(status().isBadRequest());
        mvc.perform(json(patch(highlight), reader,
                        "{\"page\":50,\"content\":\"%s\"}".formatted(content + "A")))
                .andExpect(status().isBadRequest());
        mvc.perform(request(get(highlights), reader)).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].content").value(content))
                .andExpect(jsonPath("$[0].page").isEmpty());
    }

    private void completeRegistration(Client client, String email) throws Exception {
        mvc.perform(registrationRequest(client, email, PASSWORD)).andExpect(status().isCreated())
                .andExpect(content().string(""));
    }

    private static MockHttpServletRequestBuilder registrationRequest(Client client, String email, String password) {
        return json(post("/api/auth/register"), client, """
                {"email":"%s","password":"%s"}
                """.formatted(email, password));
    }

    private static MockHttpServletRequestBuilder loginRequest(Client client, String email, String password) {
        return json(post("/api/auth/login"), client, """
                {"email":"%s","password":"%s"}
                """.formatted(email, password));
    }

    private Client registerAndLogin() throws Exception {
        Client anonymous = csrf(null);
        String email = UUID.randomUUID() + "@example.com";
        completeRegistration(anonymous, email);
        assertNull(anonymous.session().getAttribute("SPRING_SECURITY_CONTEXT"));
        assertNotEquals(PASSWORD, database.sql("SELECT password_hash FROM users WHERE email = :email")
                .param("email", email).query(String.class).single());

        mvc.perform(json(post("/api/auth/login"), anonymous, """
                {"email":"%s","password":"senha-incorreta"}
                """.formatted(email))).andExpect(status().isUnauthorized());

        MvcResult login = mvc.perform(json(post("/api/auth/login"), anonymous, """
                {"email":"%s","password":"%s"}
                """.formatted(email, PASSWORD))).andExpect(status().isNoContent()).andReturn();
        return csrf((MockHttpSession) login.getRequest().getSession(false));
    }

    private Client csrf(MockHttpSession session) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/auth/csrf");
        if (session != null) {
            request.session(session);
        }
        MvcResult result = mvc.perform(request).andExpect(status().isOk()).andReturn();
        String body = result.getResponse().getContentAsString();
        MockHttpSession current = (MockHttpSession) result.getRequest().getSession(false);
        if (current.getAttribute("testAddress") == null) current.setAttribute("testAddress", "test-" + UUID.randomUUID());
        return new Client(current,
                JsonPath.read(body, "$.headerName"), JsonPath.read(body, "$.token"));
    }

    private String createBook(Client reader, String title, int pages) throws Exception {
        return mvc.perform(json(post(BOOKS), reader, """
                {"title":"%s","totalPages":%d}
                """.formatted(title, pages)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.currentPage").value(0))
                .andExpect(jsonPath("$.status").value("QUERO_LER"))
                .andReturn().getResponse().getHeader("Location");
    }

    private static MockHttpServletRequestBuilder request(MockHttpServletRequestBuilder request, Client client) {
        return request.session(client.session()).header(client.csrfHeader(), client.csrfToken()).with(mock -> {
            mock.setRemoteAddr((String) client.session().getAttribute("testAddress"));
            return mock;
        });
    }

    private static MockHttpServletRequestBuilder json(
            MockHttpServletRequestBuilder request, Client client, String body) {
        return request(request, client).contentType("application/json").content(body);
    }

    private record Client(MockHttpSession session, String csrfHeader, String csrfToken) {}
}
