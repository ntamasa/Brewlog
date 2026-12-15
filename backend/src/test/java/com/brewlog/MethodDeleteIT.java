package com.brewlog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import com.brewlog.support.TestData;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

class MethodDeleteIT extends IntegrationTest {

    private static final long ESPRESSO = 1;
    private static final long AEROPRESS = 4;
    private static final long MOKA_POT = 5;
    private static final long OTHER = 7;

    private long addMethod(String name) throws Exception {
        MvcResult result = mvc.perform(post("/api/methods")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        return ((Number) JsonPath.read(result.getResponse().getContentAsString(), "$.id")).longValue();
    }

    private long brewOf(long methodId, String name) {
        return TestData.brew(name).method(methodId).insert(jdbc);
    }

    private long methodOf(long brewId) {
        return jdbc.queryForObject("SELECT method_id FROM brew WHERE id = ?", Long.class, brewId);
    }

    private boolean methodExists(long id) {
        return jdbc.queryForObject("SELECT count(*) FROM brew_method WHERE id = ?", Long.class, id) == 1;
    }

    private void postDelete(long methodId, String body) throws Exception {
        mvc.perform(post("/api/methods/{id}/delete", methodId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("reassignments"))
                .andExpect(jsonPath("$.errors[0].code").value("INVALID"));
    }

    @Test
    @DisplayName("deleting a method without brews answers 200 with reassignedBrewCount 0 and drops it from the list")
    void deleteMethodWithoutBrews() throws Exception {
        long kalita = addMethod("Kalita Wave");

        mvc.perform(post("/api/methods/{id}/delete", kalita)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reassignments\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reassignedBrewCount").value(0));

        mvc.perform(get("/api/methods"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name", not(hasItem("Kalita Wave"))));
    }

    @Test
    @DisplayName("deleting a method moves each listed brew to its chosen method and answers the number of brews moved")
    void deleteMethodMovesListedBrews() throws Exception {
        long b1 = brewOf(MOKA_POT, "Kenyan Morning");
        long b2 = brewOf(MOKA_POT, "Ethiopia Natural");
        long b3 = brewOf(MOKA_POT, "Colombia Washed");
        String body = "{\"reassignments\":["
                + "{\"brewId\":" + b1 + ",\"methodId\":" + OTHER + "},"
                + "{\"brewId\":" + b2 + ",\"methodId\":" + OTHER + "},"
                + "{\"brewId\":" + b3 + ",\"methodId\":" + AEROPRESS + "}]}";

        mvc.perform(post("/api/methods/{id}/delete", MOKA_POT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reassignedBrewCount").value(3));

        assertThat(methodOf(b1)).isEqualTo(OTHER);
        assertThat(methodOf(b2)).isEqualTo(OTHER);
        assertThat(methodOf(b3)).isEqualTo(AEROPRESS);
        assertThat(methodExists(MOKA_POT)).isFalse();
    }

    @Test
    @DisplayName("a stale delete sends unknown targets and unlisted brews to Other, ignores missing or moved brews")
    void staleDeleteStillSucceeds() throws Exception {
        long b1 = brewOf(MOKA_POT, "Kenyan Morning");
        long b2 = brewOf(MOKA_POT, "Ethiopia Natural");
        long b3 = brewOf(MOKA_POT, "Colombia Washed");
        long x = brewOf(ESPRESSO, "Brazil Pulped");
        String body = "{\"reassignments\":["
                + "{\"brewId\":" + b1 + ",\"methodId\":999},"
                + "{\"brewId\":" + x + ",\"methodId\":" + AEROPRESS + "},"
                + "{\"brewId\":12345,\"methodId\":" + AEROPRESS + "}]}";

        mvc.perform(post("/api/methods/{id}/delete", MOKA_POT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reassignedBrewCount").value(3));

        assertThat(methodOf(b1)).isEqualTo(OTHER);
        assertThat(methodOf(b2)).isEqualTo(OTHER);
        assertThat(methodOf(b3)).isEqualTo(OTHER);
        assertThat(methodOf(x)).isEqualTo(ESPRESSO);
    }

    @Test
    @DisplayName("a reassignment that targets the method being deleted is refused and nothing changes")
    void reassignmentToItselfIsRefused() throws Exception {
        long b1 = brewOf(MOKA_POT, "Kenyan Morning");

        postDelete(MOKA_POT, "{\"reassignments\":[{\"brewId\":" + b1 + ",\"methodId\":" + MOKA_POT + "}]}");

        assertThat(methodExists(MOKA_POT)).isTrue();
        assertThat(methodOf(b1)).isEqualTo(MOKA_POT);
    }

    @Test
    @DisplayName("deleting Other answers 409 PROTECTED and renaming Other answers 409 PROTECTED")
    void otherIsProtected() throws Exception {
        mvc.perform(post("/api/methods/{id}/delete", OTHER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reassignments\":[]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROTECTED"));

        mvc.perform(put("/api/methods/{id}", OTHER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Misc\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROTECTED"));

        assertThat(jdbc.queryForObject("SELECT name FROM brew_method WHERE id = ?", String.class, OTHER))
                .isEqualTo("Other");
    }

    @Test
    @DisplayName("deleting an unknown method answers 404 METHOD_NOT_FOUND")
    void unknownMethodIsNotFound() throws Exception {
        mvc.perform(post("/api/methods/999/delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reassignments\":[]}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));
    }

    @Test
    @DisplayName("a list that repeats a brew is refused whatever its targets, also for a brew that does not exist")
    void repeatedBrewIsRefused() throws Exception {
        long b1 = brewOf(MOKA_POT, "Kenyan Morning");
        String[] bodies = {
            "{\"reassignments\":[{\"brewId\":" + b1 + ",\"methodId\":4},{\"brewId\":" + b1 + ",\"methodId\":7}]}",
            "{\"reassignments\":[{\"brewId\":" + b1 + ",\"methodId\":4},{\"brewId\":" + b1 + ",\"methodId\":4}]}",
            "{\"reassignments\":[{\"brewId\":999999,\"methodId\":7},{\"brewId\":999999,\"methodId\":7}]}",
        };
        for (String body : bodies) {
            postDelete(MOKA_POT, body);
            assertThat(methodExists(MOKA_POT)).isTrue();
            assertThat(methodOf(b1)).isEqualTo(MOKA_POT);
        }
    }

    @Test
    @DisplayName("an unknown method or Other is answered before a repeated brew is checked")
    void notFoundAndProtectedComeFirst() throws Exception {
        long b1 = brewOf(MOKA_POT, "Kenyan Morning");
        String repeated =
                "{\"reassignments\":[{\"brewId\":" + b1 + ",\"methodId\":7},{\"brewId\":" + b1 + ",\"methodId\":7}]}";

        mvc.perform(post("/api/methods/999/delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(repeated))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));

        mvc.perform(post("/api/methods/{id}/delete", OTHER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(repeated))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROTECTED"));
        assertThat(jdbc.queryForObject("SELECT name FROM brew_method WHERE id = ?", String.class, OTHER))
                .isEqualTo("Other");
    }
}
