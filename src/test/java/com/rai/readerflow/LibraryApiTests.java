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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.context.annotation.Import;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.hamcrest.Matchers.hasSize;
import static com.rai.readerflow.dto.AuthData.CURRENT_TERMS;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("test")
@Import(GoogleTestProvider.class)
@SpringBootTest
@AutoConfigureMockMvc
class LibraryApiTests {
    private static final String BOOKS = "/api/books";
    private static final String GOOGLE = "/api/oauth2/authorization/google";
    private static final String CALLBACK = "/api/login/oauth2/code/google";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient database;

    @Test
    void connectsOnlyOwnedHighlightsAndRemovesLinksOnCascade() throws Exception {
        Client owner = googleLogin();
        Client other = googleLogin();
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
                {"name":"Outro leitor","expected":{"name":"Conexões existentes"}}
                """)).andExpect(status().isNotFound());
        mvc.perform(json(patch(mapPath), owner, """
                {"name":"   ","expected":{"name":"Conexões existentes"}}
                """)).andExpect(status().isBadRequest());
        mvc.perform(json(patch(mapPath), owner, """
                {"name":"  Dantès na prisão  ","expected":{"name":"Conexões existentes"}}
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
    void mapOverviewLoadsOnlyTheInitialFocusOrConnectedHighlights() throws Exception {
        Client owner = googleLogin();
        Client other = googleLogin();
        String first = createBook(owner, "Primeiro", 100);
        String second = createBook(owner, "Segundo", 100);
        String initial = createHighlight(owner, first);
        String connected = createHighlight(owner, second);
        String map = createMap(owner, "Ideias");
        String overview = map + "/overview";
        mvc.perform(request(get(overview), other)).andExpect(status().isNotFound());
        mvc.perform(request(get(overview), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.entries", hasSize(1)))
                .andExpect(jsonPath("$.entries[0].id").value(initial))
                .andExpect(jsonPath("$.hasMore").value(true));
        String secondId = second.substring(BOOKS.length() + 1);
        mvc.perform(json(patch(map), owner, """
                {"bookId":"%s","expected":{"bookId":null}}
                """.formatted(secondId))).andExpect(status().isOk());
        mvc.perform(json(patch(map), owner, """
                {"name":"Novo nome","expected":{"name":"Ideias"}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.bookId").value(secondId));
        mvc.perform(request(get(overview), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.entries[0].id").value(connected));
        mvc.perform(request(put(map + "/links/" + initial + "/" + connected), owner))
                .andExpect(status().isNoContent());
        mvc.perform(request(get(overview), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.links", hasSize(1)))
                .andExpect(jsonPath("$.entries", hasSize(2)))
                .andExpect(jsonPath("$.hasMore").value(false));
        createHighlight(owner, first);
        mvc.perform(request(get(overview), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.entries", hasSize(2)))
                .andExpect(jsonPath("$.hasMore").value(true));
        mvc.perform(request(get("/api/highlights"), owner)).andExpect(jsonPath("$", hasSize(3)));
    }

    @Test
    void linksOnlyOwnedBooksAndDeletesOnlyTheSelectedMap() throws Exception {
        Client owner = googleLogin();
        Client other = googleLogin();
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
        mvc.perform(json(patch(map), owner, """
                {"bookId":"%s","expected":{"bookId":"%s"}}
                """.formatted(foreign, bookId))).andExpect(status().isNotFound());
        mvc.perform(request(get(maps), owner)).andExpect(jsonPath("$[0].bookId").value(bookId));
        String pair = "/links/" + first + "/" + second;
        mvc.perform(request(put(map + pair), owner)).andExpect(status().isNoContent());
        String otherMap = createMap(owner, "Outro");
        mvc.perform(json(patch(otherMap), owner, """
                {"bookId":"%s","expected":{"bookId":null}}
                """.formatted(bookId))).andExpect(status().isOk());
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
        Client reader = googleLogin();
        String firstBook = createBook(reader, "O Conde de Monte Cristo", 1000);
        String secondBook = createBook(reader, "Dom Casmurro", 200);
        mvc.perform(request(get(BOOKS), reader))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(2)));

        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":999,"expected":{"currentPage":0}}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.progressPercent").value(99))
                .andExpect(jsonPath("$.remainingPages").value(1)).andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(json(patch(secondBook + "/progress"), reader, """
                {"currentPage":1,"expected":{"currentPage":0}}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":1000,"expected":{"currentPage":999}}
                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONCLUIDO"))
                .andExpect(jsonPath("$.progressPercent").value(100));
        mvc.perform(json(patch(firstBook + "/progress"), reader, """
                {"currentPage":999.5,"expected":{"currentPage":1000}}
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
                {"currentPage":949,"expected":{"currentPage":1000}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(json(patch(firstBook), reader, """
                {"title":"Título que deve ser preservado apenas se a edição passar","totalPages":949,
                 "expected":{"title":"O Conde de Monte Cristo","totalPages":1000}}
                """)).andExpect(status().isConflict());
        mvc.perform(request(get(firstBook), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(1000))
                .andExpect(jsonPath("$.title").value("O Conde de Monte Cristo"));
        mvc.perform(json(patch(firstBook), reader, """
                {"totalPages":950,"author":null,"expected":{"totalPages":1000,"author":null}}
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
        Client first = googleLogin();
        Client second = googleLogin();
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
        Client owner = googleLogin();
        Client stranger = googleLogin();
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
                {"title":"Tentativa","expected":{"title":"Livro privado"}}
                """)).andExpect(status().isNotFound());
        mvc.perform(json(patch(ownedBook + "/progress"), stranger, """
                {"currentPage":1,"expected":{"currentPage":0}}
                """)).andExpect(status().isNotFound());
        mvc.perform(request(delete(ownedBook), stranger)).andExpect(status().isNotFound());
        mvc.perform(json(post(ownedBook + "/highlights"), stranger, """
                {"page":1}
                """)).andExpect(status().isNotFound());
        mvc.perform(request(get(ownedBook + "/highlights"), stranger)).andExpect(status().isNotFound());
        mvc.perform(json(patch(highlight), stranger, """
                {"content":"Tentativa","expected":{"content":null}}
                """)).andExpect(status().isNotFound());
        mvc.perform(request(delete(highlight), stranger)).andExpect(status().isNotFound());
        mvc.perform(request(delete(otherBook + "/highlights/" + highlightId), owner))
                .andExpect(status().isNotFound());
        mvc.perform(request(get(ownedBook + "/highlights"), owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].page").value(42));
    }

    @Test
    void protectsHighlightFieldsAcrossStaleEdits() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Memórias", 100);
        String url = book + "/highlights/" + createHighlight(reader, book);
        mvc.perform(json(patch(url), reader, """
                {"content":"Novo texto","expected":{"content":null}}
                """)).andExpect(status().isOk());
        mvc.perform(json(patch(url), reader, """
                {"page":11,"expected":{"page":42}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.content").value("Novo texto"));
        mvc.perform(json(patch(url), reader, """
                {"content":"Rascunho","expected":{"content":null}}
                """)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.current.page").value(11))
                .andExpect(jsonPath("$.current.content").value("Novo texto"));
        mvc.perform(json(patch(url), reader, """
                {"page":null,"expected":{"page":42}}
                """)).andExpect(status().isConflict());
        mvc.perform(json(patch(url), reader, """
                {"page":null,"expected":{"content":"Novo texto"}}
                """)).andExpect(status().isBadRequest());
        mvc.perform(json(patch(url), reader, """
                {"page":null,"expected":{"page":11}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.page").isEmpty())
                .andExpect(jsonPath("$.content").value("Novo texto"));
    }

    @Test
    void checksCurrentTotalWhenStartingAndAllowsManualCompletion() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Poema", 100);
        mvc.perform(json(patch(book), reader, """
                {"totalPages":1,"expected":{"totalPages":100}}
                """)).andExpect(status().isOk());
        mvc.perform(request(post(book + "/start"), reader)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.current.totalPages").value(1))
                .andExpect(jsonPath("$.current.currentPage").value(0));
        mvc.perform(json(patch(book + "/progress"), reader, """
                {"currentPage":1,"expected":{"currentPage":0}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONCLUIDO"));
        String another = createBook(reader, "Romance", 200);
        mvc.perform(request(post(another + "/start"), googleLogin())).andExpect(status().isNotFound());
        mvc.perform(request(post(another + "/start"), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LENDO"));
        mvc.perform(request(post(another + "/start"), reader)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.current.currentPage").value(1));
    }

    @Test
    void validatesTheFinalHighlightAfterApplyingAPatch() throws Exception {
        Client reader = googleLogin();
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
                {"page":null,"expected":{"page":1}}
                """)).andExpect(status().isBadRequest());
        mvc.perform(request(get(passages), reader)).andExpect(jsonPath("$[0].page").value(1));
        mvc.perform(json(patch(url), reader, """
                {"page":null,"content":"Somente texto","expected":{"page":1,"content":null}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.page").isEmpty())
                .andExpect(jsonPath("$.content").value("Somente texto"));
        mvc.perform(request(delete(url), reader)).andExpect(status().isNoContent());
        mvc.perform(request(get(passages), reader)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void requiresCsrfAndInvalidatesTheSessionAtLogout() throws Exception {
        Client reader = googleLogin();
        mvc.perform(get(BOOKS)).andExpect(status().isUnauthorized());
        mvc.perform(post(BOOKS).session(reader.session())).andExpect(status().isForbidden());
        mvc.perform(request(post("/api/auth/logout"), reader)).andExpect(status().isNoContent());
        mvc.perform(get(BOOKS).session(reader.session())).andExpect(status().isUnauthorized());
    }

    @Test
    void cannotReduceTotalAndCreateAnOutOfRangeHighlightConcurrently() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Edição em revisão", 100);
        CountDownLatch start = new CountDownLatch(1);

        try (var executor = Executors.newFixedThreadPool(2)) {
            var reduce = executor.submit(() -> {
                start.await();
                return mvc.perform(json(patch(book), reader, """
                        {"totalPages":50,"expected":{"totalPages":100}}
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
        Client reader = googleLogin();
        String book = createBook(reader, "Limites", 100);
        mvc.perform(json(patch(book + "/progress"), reader, "{\"currentPage\":42,\"expected\":{\"currentPage\":0}}"))
                .andExpect(status().isOk());
        String withExpected = body.equals("{}") ? body : body.replace("}", ",\"expected\":{\"currentPage\":42}}");
        mvc.perform(json(patch(book + "/progress"), reader, withExpected)).andExpect(status().isBadRequest());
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
        Client reader = googleLogin();
        mvc.perform(json(post(BOOKS), reader, body)).andExpect(status().isBadRequest());
        mvc.perform(request(get(BOOKS), reader)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void onlyOneConcurrentTitleChangeCanUseTheSameOriginalTitle() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Original", 100);
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> {
                start.await();
                return mvc.perform(json(patch(book), reader, """
                        {"title":"Primeiro","expected":{"title":"Original"}}
                        """)).andReturn().getResponse().getStatus();
            });
            var second = executor.submit(() -> {
                start.await();
                return mvc.perform(json(patch(book), reader, """
                        {"title":"Segundo","expected":{"title":"Original"}}
                        """)).andReturn().getResponse().getStatus();
            });
            start.countDown();
            int a = first.get(10, TimeUnit.SECONDS);
            int b = second.get(10, TimeUnit.SECONDS);
            assertTrue((a == 200 && b == 409) || (a == 409 && b == 200));
            mvc.perform(request(get(book), reader)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.title").value(a == 200 ? "Primeiro" : "Segundo"));
        }
    }

    @Test
    void rejectsStaleTitleWithoutApplyingAnyOtherField() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Memórias", 100);
        mvc.perform(json(patch(book), reader, """
                {"title":"Memórias de infância","expected":{"title":"Memórias"}}
                """)).andExpect(status().isOk());
        mvc.perform(json(patch(book), reader, """
                {"title":"Memórias de viagem","author":"Autor","expected":{"title":"Memórias","author":null}}
                """)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.current.title").value("Memórias de infância"))
                .andExpect(jsonPath("$.current.author").isEmpty());
        mvc.perform(request(get(book), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Memórias de infância"))
                .andExpect(jsonPath("$.author").isEmpty());
    }

    @Test
    void rejectsStaleAuthorTotalAndProgress() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Livro", 100);
        mvc.perform(json(patch(book), reader, """
                {"author":"Ana","totalPages":120,"expected":{"author":null,"totalPages":100}}
                """)).andExpect(status().isOk());
        mvc.perform(json(patch(book), reader, """
                {"author":"Bia","expected":{"author":null}}
                """)).andExpect(status().isConflict()).andExpect(jsonPath("$.current.author").value("Ana"));
        mvc.perform(json(patch(book), reader, """
                {"totalPages":150,"expected":{"totalPages":100}}
                """)).andExpect(status().isConflict()).andExpect(jsonPath("$.current.totalPages").value(120));
        mvc.perform(json(patch(book + "/progress"), reader, """
                {"currentPage":40,"expected":{"currentPage":0}}
                """)).andExpect(status().isOk());
        mvc.perform(json(patch(book + "/progress"), reader, """
                {"currentPage":20,"expected":{"currentPage":0}}
                """)).andExpect(status().isConflict()).andExpect(jsonPath("$.current.currentPage").value(40));
        mvc.perform(request(get(book), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.author").value("Ana"))
                .andExpect(jsonPath("$.totalPages").value(120))
                .andExpect(jsonPath("$.currentPage").value(40));
    }

    @Test
    void rejectsLegacyPatchesWithoutChangingStoredData() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Livro", 100);
        String highlight = book + "/highlights/" + createHighlight(reader, book);
        String map = createMap(reader, "Ideias");
        mvc.perform(json(patch(book), reader, """
                {"title":"Edição antiga","author":"Ana","totalPages":120}
                """)).andExpect(status().isBadRequest());
        mvc.perform(json(patch(book + "/progress"), reader, """
                {"currentPage":10}
                """)).andExpect(status().isBadRequest());
        mvc.perform(json(patch(highlight), reader, """
                {"page":10}
                """)).andExpect(status().isBadRequest());
        mvc.perform(json(patch(map), reader, """
                {"name":"Edição antiga"}
                """)).andExpect(status().isBadRequest());
        mvc.perform(request(get(book), reader)).andExpect(jsonPath("$.title").value("Livro"))
                .andExpect(jsonPath("$.author").isEmpty()).andExpect(jsonPath("$.totalPages").value(100))
                .andExpect(jsonPath("$.currentPage").value(0));
        mvc.perform(request(get(book + "/highlights"), reader)).andExpect(jsonPath("$[0].page").value(42));
        mvc.perform(request(get("/api/highlight-maps"), reader)).andExpect(jsonPath("$[0].name").value("Ideias"));
    }

    @Test
    void rejectsStaleMapFieldsAtomicallyAndPreservesIndependentChanges() throws Exception {
        Client reader = googleLogin();
        String map = createMap(reader, "Ideias");
        String bookId = createBook(reader, "Livro", 100).substring(BOOKS.length() + 1);
        mvc.perform(json(patch(map), reader, """
                {"bookId":"%s","expected":{"bookId":null}}
                """.formatted(bookId))).andExpect(status().isOk());
        mvc.perform(json(patch(map), reader, """
                {"name":"Novo nome","bookId":"%s","expected":{"name":"Ideias","bookId":null}}
                """.formatted(bookId))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.current.name").value("Ideias"))
                .andExpect(jsonPath("$.current.bookId").value(bookId));
        mvc.perform(json(patch(map), reader, """
                {"name":"Novo nome","expected":{"name":"Ideias"}}
                """)).andExpect(status().isOk()).andExpect(jsonPath("$.bookId").value(bookId));
        mvc.perform(json(patch(map), reader, """
                {"name":"Rascunho","expected":{"name":"Ideias"}}
                """)).andExpect(status().isConflict()).andExpect(jsonPath("$.current.name").value("Novo nome"));
        mvc.perform(json(patch(map), googleLogin(), """
                {"name":"Privado","expected":{"name":"Ideias"}}
                """)).andExpect(status().isNotFound()).andExpect(jsonPath("$.current").doesNotExist());
        mvc.perform(json(patch(map), reader, """
                {"name":"Inválido","expected":{"bookId":null}}
                """)).andExpect(status().isBadRequest());
    }

    @Test
    void rejectsMalformedOrMismatchedExpectedFields() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Livro", 100);
        for (String body : new String[]{
                "{}", "{\"expected\":{}}", "{\"title\":\"Novo\",\"expected\":null}",
                "{\"title\":\"Novo\",\"expected\":[]}", "{\"title\":\"Novo\",\"expected\":{}}",
                "{\"title\":\"Novo\",\"expected\":{\"title\":null}}",
                "{\"author\":null,\"expected\":{\"title\":\"Livro\"}}",
                "{\"totalPages\":80,\"expected\":{\"totalPages\":\"100\"}}",
                "{\"title\":\"Novo\",\"expected\":{\"title\":\"Livro\",\"author\":null}}"}) {
            mvc.perform(json(patch(book), reader, body)).andExpect(status().isBadRequest());
        }
        for (String body : new String[]{
                "{\"currentPage\":10,\"expected\":null}", "{\"currentPage\":10,\"expected\":{}}",
                "{\"currentPage\":10,\"expected\":{\"currentPage\":null}}",
                "{\"currentPage\":10,\"expected\":{\"currentPage\":0,\"title\":\"Livro\"}}"}) {
            mvc.perform(json(patch(book + "/progress"), reader, body)).andExpect(status().isBadRequest());
        }
        mvc.perform(request(get(book), reader)).andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Livro"))
                .andExpect(jsonPath("$.currentPage").value(0));
    }

    @Test
    void partialEditsPreserveOmittedFieldsAndAllowClearingAuthor() throws Exception {
        Client reader = googleLogin();
        String book = createBook(reader, "Livro", 100);
        mvc.perform(json(patch(book), reader, "{\"author\":\"Autor\",\"expected\":{\"author\":null}}"))
                .andExpect(status().isOk());
        mvc.perform(json(patch(book), reader, "{\"title\":\"Novo título\",\"expected\":{\"title\":\"Livro\"}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.author").value("Autor"))
                .andExpect(jsonPath("$.totalPages").value(100));
        mvc.perform(json(patch(book), reader, "{\"title\":null,\"expected\":{\"title\":\"Novo título\"}}"))
                .andExpect(status().isBadRequest());
        mvc.perform(json(patch(book), reader, "{\"author\":null,\"expected\":{\"author\":\"Autor\"}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.author").isEmpty());
        mvc.perform(request(get(book), reader)).andExpect(jsonPath("$.title").value("Novo título"));
    }

    @Test
    void googleLoginWithoutConsentCannotCreateAnAccount() throws Exception {
        Client anonymous = csrf(null);
        String subject = UUID.randomUUID().toString();
        login(anonymous, subject, subject + "@gmail.com", true).andExpect(redirectedUrl("/?login=consent"));
        mvc.perform(request(get(BOOKS), anonymous)).andExpect(status().isUnauthorized());
        assertEquals(0L, database.sql("SELECT count(*) FROM users WHERE google_subject = :subject")
                .param("subject", subject).query(Long.class).single());
    }

    @Test
    void signupAcceptsTheVersionShownToAnonymousVisitors() throws Exception {
        MvcResult document = mvc.perform(get("/api/auth/terms"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.terms").isNotEmpty())
                .andExpect(jsonPath("$.privacy").isNotEmpty())
                .andExpect(jsonPath("$.version").isNotEmpty()).andReturn();
        String version = JsonPath.read(document.getResponse().getContentAsString(), "$.version");
        String subject = UUID.randomUUID().toString();
        MockHttpServletRequestBuilder form = post(GOOGLE).param("accepted", "true").param("termsVersion", version);
        googleCallback(csrf(null), form, subject, subject + "@gmail.com", true).andExpect(redirectedUrl("/"));
        assertEquals(version, database.sql("SELECT terms_version FROM users WHERE google_subject = :subject")
                .param("subject", subject).query(String.class).single());
    }

    @Test
    void signupRequiresCsrfAndCurrentTerms() throws Exception {
        Client anonymous = csrf(null);
        mvc.perform(signupForm().session(anonymous.session()))
                .andExpect(status().isForbidden());
        String subject = UUID.randomUUID().toString();
        for (var form : new MockHttpServletRequestBuilder[]{
                post(GOOGLE).param("termsVersion", CURRENT_TERMS.version()),
                post(GOOGLE).param("accepted", "false").param("termsVersion", CURRENT_TERMS.version()),
                post(GOOGLE).param("accepted", "true").param("termsVersion", "0"),
                get(GOOGLE).param("accepted", "true").param("termsVersion", CURRENT_TERMS.version())}) {
            googleCallback(anonymous, form, subject, subject + "@gmail.com", true)
                    .andExpect(redirectedUrl("/?login=consent"));
        }
    }

    @Test
    void signupStoresConsentOnlyForItsOwnGoogleAttempt() throws Exception {
        Client anonymous = csrf(null);
        String subject = UUID.randomUUID().toString();
        String email = subject + "@gmail.com";
        mvc.perform(request(signupForm(), anonymous)).andExpect(status().isFound());
        login(anonymous, subject, email, true).andExpect(redirectedUrl("/?login=consent"));
        signup(anonymous, subject, email, true).andExpect(redirectedUrl("/"));
        assertEquals(1L, database.sql("""
                SELECT count(*) FROM users WHERE google_subject = :subject
                AND terms_version = :version AND terms_accepted_at IS NOT NULL
                """).param("subject", subject).param("version", CURRENT_TERMS.version()).query(Long.class).single());
        login(csrf(null), subject, email, true).andExpect(redirectedUrl("/"));
    }

    @Test
    void rotatesSessionAndRejectsThePreLoginCsrfToken() throws Exception {
        Client anonymous = csrf(null);
        String previousId = anonymous.session().getId();
        String identity = UUID.randomUUID().toString();
        signup(anonymous, identity, identity + "@gmail.com", true).andExpect(redirectedUrl("/"));
        assertNotEquals(previousId, anonymous.session().getId());
        mvc.perform(json(post(BOOKS), anonymous, "{\"title\":\"Livro\",\"totalPages\":10}"))
                .andExpect(status().isForbidden());
        createBook(csrf(anonymous.session()), "Livro", 10);
    }

    @Test
    void rejectsManualLoginAndRegistrationEvenWithCsrf() throws Exception {
        Client anonymous = csrf(null);
        for (String path : new String[]{"/api/auth/login", "/api/auth/register"}) {
            mvc.perform(json(post(path), anonymous, "{}")).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void rejectsUnverifiedOrNonGmailIdentitiesAndDoesNotTakeOverLegacyAccounts() throws Exception {
        String email = UUID.randomUUID() + "@gmail.com";
        database.sql("INSERT INTO users (id, email, password_hash) VALUES (:id, :email, 'legacy')")
                .param("id", UUID.randomUUID()).param("email", email).update();
        for (String address : new String[]{email, "other@example.com", "user@gmail.com.example"}) {
            Client anonymous = csrf(null);
            signup(anonymous, UUID.randomUUID().toString(), address, true).andExpect(redirectedUrl("/?login=error"));
            mvc.perform(request(get(BOOKS), anonymous)).andExpect(status().isUnauthorized());
        }
        signup(csrf(null), UUID.randomUUID().toString(), "unverified@gmail.com", false)
                .andExpect(redirectedUrl("/?login=error"));
    }

    @Test
    void explicitlyLinkedLegacyAccountKeepsItsOriginalLibrary() throws Exception {
        UUID owner = UUID.randomUUID();
        String subject = UUID.randomUUID().toString();
        String email = subject + "@gmail.com";
        database.sql("INSERT INTO users (id, email, password_hash) VALUES (:id, :email, 'legacy')")
                .param("id", owner).param("email", email).update();
        database.sql("""
                INSERT INTO books (id, owner_id, title, total_pages, current_page)
                VALUES (:id, :owner, 'Livro antigo', 10, 4)
                """)
                .param("id", UUID.randomUUID()).param("owner", owner).update();
        database.sql("UPDATE users SET google_subject = :subject WHERE id = :id AND google_subject IS NULL")
                .param("subject", subject).param("id", owner).update();

        Client reader = csrf(null);
        login(reader, subject, email, true).andExpect(redirectedUrl("/"));
        mvc.perform(request(get(BOOKS), reader))
                .andExpect(jsonPath("$[0].title").value("Livro antigo"))
                .andExpect(jsonPath("$[0].currentPage").value(4));
    }

    @Test
    void sameGoogleIdentityRestoresTheLibraryAndAnotherIdentityCannotUseItsEmail() throws Exception {
        String identity = UUID.randomUUID().toString();
        String email = identity + "@gmail.com";
        Client first = csrf(null);
        signup(first, identity, email, true).andExpect(redirectedUrl("/"));
        createBook(csrf(first.session()), "Livro", 20);
        Client again = csrf(null);
        login(again, identity, email, true).andExpect(redirectedUrl("/"));
        mvc.perform(request(get(BOOKS), again)).andExpect(jsonPath("$[0].title").value("Livro"));
        signup(csrf(null), UUID.randomUUID().toString(), email, true).andExpect(redirectedUrl("/?login=error"));
        assertEquals(1L, database.sql("SELECT count(*) FROM users WHERE google_subject = :subject AND password_hash IS NULL")
                .param("subject", identity).query(Long.class).single());
    }

    @Test
    void rejectsAnUnsolicitedCallbackAndLimitsLoginStarts() throws Exception {
        Client anonymous = csrf(null);
        mvc.perform(request(get(CALLBACK).param("code", "fake").param("state", "wrong"), anonymous))
                .andExpect(redirectedUrl("/?login=error"));
        for (int i = 0; i < 50; i++) {
            mvc.perform(request(get(GOOGLE), anonymous)).andExpect(status().isFound());
        }
        mvc.perform(request(get(GOOGLE), anonymous)).andExpect(redirectedUrl("/?login=limited"));
    }

    @Test
    void rejectsOversizedBookFieldsThroughTheApiWithoutChangingStoredData() throws Exception {
        Client reader = googleLogin();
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
            String original = field.equals("title") ? title : author;
            mvc.perform(json(patch(book), reader, """
                    {"%s":"%s","expected":{"%s":"%s"}}
                    """.formatted(field, tooLong, field, original)))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(request(get(BOOKS), reader)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(request(get(book), reader)).andExpect(jsonPath("$.title").value(title))
                .andExpect(jsonPath("$.author").value(author));
    }

    @Test
    void rejectsOversizedHighlightContentThroughTheApiWithoutChangingStoredData() throws Exception {
        Client reader = googleLogin();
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
                        "{\"page\":50,\"content\":\"%s\",\"expected\":{\"page\":null,\"content\":\"%s\"}}"
                                .formatted(content + "A", content)))
                .andExpect(status().isBadRequest());
        mvc.perform(request(get(highlights), reader)).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].content").value(content))
                .andExpect(jsonPath("$[0].page").isEmpty());
    }

    private Client googleLogin() throws Exception {
        Client anonymous = csrf(null);
        String identity = UUID.randomUUID().toString();
        signup(anonymous, identity, identity + "@gmail.com", true).andExpect(redirectedUrl("/"));
        return csrf(anonymous.session());
    }

    private ResultActions login(
            Client anonymous, String subject, String email, boolean verified) throws Exception {
        return googleCallback(anonymous, get(GOOGLE), subject, email, verified);
    }

    private static MockHttpServletRequestBuilder signupForm() {
        return post(GOOGLE).param("accepted", "true").param("termsVersion", CURRENT_TERMS.version());
    }

    private ResultActions signup(Client anonymous, String subject, String email, boolean verified) throws Exception {
        return googleCallback(anonymous, signupForm(), subject, email, verified);
    }

    private ResultActions googleCallback(Client anonymous, MockHttpServletRequestBuilder start,
                                         String subject, String email, boolean verified) throws Exception {
        // O formulário HTML envia o token como campo, enquanto as chamadas JSON usam o cabeçalho.
        String redirect = mvc.perform(start.session(anonymous.session()).param("_csrf", anonymous.csrfToken())
                        .with(request -> {
                            request.setRemoteAddr((String) anonymous.session().getAttribute("testAddress"));
                            return request;
                        }))
                .andExpect(status().isFound()).andReturn().getResponse().getHeader("Location");
        var query = UriComponentsBuilder.fromUriString(redirect).build().getQueryParams();
        String sessionId = anonymous.session().getId();
        return mvc.perform(request(get(CALLBACK), anonymous)
                .param("state", UriUtils.decode(query.getFirst("state"), StandardCharsets.UTF_8))
                .param("code", subject + ":" + email + ":" + verified)
                .with(request -> {
                    request.setRequestedSessionId(sessionId);
                    request.setRequestedSessionIdValid(true);
                    return request;
                }));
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
