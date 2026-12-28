package com.brewlog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class MethodCreateIT extends IntegrationTest {

    private static String nameOf(int length) {
        return "a".repeat(length);
    }

    @Test
    @DisplayName("POST trims the name and answers 201 with a custom cup method that has no brews")
    void createTrimsNameAndReturnsCustomMethod() throws Exception {
        mvc.perform(post("/api/methods").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\" Chemex \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(8))
                .andExpect(jsonPath("$.name").value("Chemex"))
                .andExpect(jsonPath("$.iconKey").value("cup"))
                .andExpect(jsonPath("$.predefined").value(false))
                .andExpect(jsonPath("$.protected").value(false))
                .andExpect(jsonPath("$.position").value(nullValue()))
                .andExpect(jsonPath("$.brewCount").value(0));
    }

    @Test
    @DisplayName("a name of exactly 50 characters is accepted")
    void fiftyCharacterNameIsAccepted() throws Exception {
        mvc.perform(post("/api/methods")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + nameOf(50) + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value(nameOf(50)));
    }

    @Test
    @DisplayName("after a POST, GET lists the seeded methods and the new one A-Z with Other last")
    void addedMethodIsListedWithSeededOnes() throws Exception {
        mvc.perform(post("/api/methods").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"chemex\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/methods"))
                .andExpect(status().isOk())
                .andExpect(jsonPath(
                        "$[*].name",
                        contains(
                                "AeroPress",
                                "chemex",
                                "Cold Brew",
                                "Espresso",
                                "French Press",
                                "Moka Pot",
                                "Pour Over",
                                "Other")))
                .andExpect(jsonPath("$[1].predefined").value(false))
                .andExpect(jsonPath("$[1].protected").value(false));
    }

    @Test
    @DisplayName("a blank or missing name answers 400 REQUIRED and inserts nothing")
    void blankOrMissingNameIsRequired() throws Exception {
        mvc.perform(post("/api/methods").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("REQUIRED"));

        mvc.perform(post("/api/methods").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("REQUIRED"));

        Integer rows = jdbc.queryForObject("SELECT count(*) FROM brew_method", Integer.class);
        assertThat(rows).isEqualTo(7);
    }

    @Test
    @DisplayName("a name of 51 characters answers 400 TOO_LONG and inserts nothing")
    void fiftyOneCharacterNameIsTooLong() throws Exception {
        mvc.perform(post("/api/methods")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + nameOf(51) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("TOO_LONG"));

        Integer rows = jdbc.queryForObject("SELECT count(*) FROM brew_method", Integer.class);
        assertThat(rows).isEqualTo(7);
    }

    @Test
    @DisplayName(
            "a name equal to an existing one ignoring case answers 400 DUPLICATE, including Other, and inserts nothing")
    void duplicateNameIgnoringCaseIsRejected() throws Exception {
        mvc.perform(post("/api/methods").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"pour over\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("DUPLICATE"));

        mvc.perform(post("/api/methods").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"OTHER\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("DUPLICATE"));

        Integer rows = jdbc.queryForObject("SELECT count(*) FROM brew_method", Integer.class);
        assertThat(rows).isEqualTo(7);
    }
}
