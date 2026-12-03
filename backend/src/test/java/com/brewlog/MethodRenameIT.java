package com.brewlog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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

class MethodRenameIT extends IntegrationTest {

    private long addMethod(String name) throws Exception {
        MvcResult result = mvc.perform(post("/api/methods")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        return ((Number) JsonPath.read(result.getResponse().getContentAsString(), "$.id")).longValue();
    }

    private String nameOf(long id) {
        return jdbc.queryForObject("SELECT name FROM brew_method WHERE id = ?", String.class, id);
    }

    @Test
    @DisplayName("PUT renames a method without brews and answers 200 with the new name and brewCount 0")
    void renameMethodWithoutBrews() throws Exception {
        long chemex = addMethod("Chemex");

        mvc.perform(put("/api/methods/{id}", chemex)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Chemex Classic\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(chemex))
                .andExpect(jsonPath("$.name").value("Chemex Classic"))
                .andExpect(jsonPath("$.iconKey").value("cup"))
                .andExpect(jsonPath("$.predefined").value(false))
                .andExpect(jsonPath("$.protected").value(false))
                .andExpect(jsonPath("$.brewCount").value(0));
    }

    @Test
    @DisplayName("PUT renames a seeded method and every brew of it shows the new name, icon and position kept")
    void renameSeededMethodChangesItsBrews() throws Exception {
        TestData.brew("Kenyan Morning").method(2).insert(jdbc);
        TestData.brew("Ethiopia Natural").method(2).insert(jdbc);

        mvc.perform(put("/api/methods/{id}", 2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Pour Over (V60)\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Pour Over (V60)"))
                .andExpect(jsonPath("$.iconKey").value("pour-over"))
                .andExpect(jsonPath("$.position").value(2))
                .andExpect(jsonPath("$.predefined").value(true))
                .andExpect(jsonPath("$.brewCount").value(2));

        mvc.perform(get("/api/brews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].method.name")
                        .value(contains("Pour Over (V60)", "Pour Over (V60)")));
    }

    @Test
    @DisplayName("PUT changing only the capitals of a method's own name answers 200")
    void renameOnlyCapitalsIsAccepted() throws Exception {
        long moka = addMethod("moka");

        mvc.perform(put("/api/methods/{id}", moka)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Moka\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Moka"));
    }

    @Test
    @DisplayName("PATCH changing only the capitals of a brew's own name answers 200")
    void brewRenameOnlyCapitalsIsAccepted() throws Exception {
        long brew = TestData.brew("kenyan morning").insert(jdbc);

        mvc.perform(patch("/api/brews/{id}", brew)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Kenyan Morning\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Kenyan Morning"));
    }

    @Test
    @DisplayName("PUT with a blank name answers 400 REQUIRED and the name stays unchanged")
    void blankNameIsRequired() throws Exception {
        long chemex = addMethod("Chemex");

        mvc.perform(put("/api/methods/{id}", chemex)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("REQUIRED"));

        assertThat(nameOf(chemex)).isEqualTo("Chemex");
    }

    @Test
    @DisplayName("PUT with a 51-character name answers 400 TOO_LONG and the name stays unchanged")
    void tooLongNameIsRefused() throws Exception {
        long chemex = addMethod("Chemex");

        mvc.perform(put("/api/methods/{id}", chemex)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + "a".repeat(51) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("TOO_LONG"));

        assertThat(nameOf(chemex)).isEqualTo("Chemex");
    }

    @Test
    @DisplayName("PUT with the name of another method ignoring case answers 400 DUPLICATE and the name stays unchanged")
    void duplicateNameIsRefused() throws Exception {
        long chemex = addMethod("Chemex");

        mvc.perform(put("/api/methods/{id}", chemex)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"espresso\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("DUPLICATE"));

        assertThat(nameOf(chemex)).isEqualTo("Chemex");
    }

    @Test
    @DisplayName("PUT on Other answers 409 PROTECTED and its name stays unchanged")
    void otherCannotBeRenamed() throws Exception {
        mvc.perform(put("/api/methods/{id}", 7)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Misc\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROTECTED"));

        assertThat(nameOf(7)).isEqualTo("Other");
    }

    @Test
    @DisplayName("PUT on a missing method answers 404 METHOD_NOT_FOUND and changes nothing")
    void missingMethodIsNotFound() throws Exception {
        mvc.perform(put("/api/methods/{id}", 999)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Misc\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));

        Integer rows = jdbc.queryForObject("SELECT count(*) FROM brew_method", Integer.class);
        assertThat(rows).isEqualTo(7);
    }
}
