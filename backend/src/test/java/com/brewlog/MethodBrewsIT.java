package com.brewlog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import com.brewlog.support.TestData;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class MethodBrewsIT extends IntegrationTest {

    @Test
    @DisplayName("GET brews of a method lists its 14 brews newest first with id, name, beanName, origin and brewDate")
    void listsBrewsOfMethodNewestFirst() throws Exception {
        for (int day = 1; day <= 14; day++) {
            TestData.brew("Pour Over " + day)
                    .method(2)
                    .date(String.format("2026-10-%02d", day))
                    .insert(jdbc);
        }
        TestData.brew("Espresso shot").method(1).date("2026-10-20").insert(jdbc);

        mvc.perform(get("/api/methods/{id}/brews", 2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(14))
                .andExpect(jsonPath("$[0].name").value("Pour Over 14"))
                .andExpect(jsonPath("$[0].beanName").value("AA Kiambu"))
                .andExpect(jsonPath("$[0].origin").value("Kenya"))
                .andExpect(jsonPath("$[0].brewDate").value("2026-10-14"))
                .andExpect(jsonPath("$[0].id").isNumber())
                .andExpect(jsonPath("$[13].brewDate").value("2026-10-01"));
    }

    @Test
    @DisplayName("GET brews of a method puts the later-added of two brews on the same date first")
    void sameDateLaterAddedComesFirst() throws Exception {
        TestData.brew("Earlier added")
                .method(2)
                .date("2026-10-02")
                .createdAt("2026-10-02T10:00:00Z")
                .insert(jdbc);
        TestData.brew("Later added")
                .method(2)
                .date("2026-10-02")
                .createdAt("2026-10-02T11:00:00Z")
                .insert(jdbc);

        mvc.perform(get("/api/methods/{id}/brews", 2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Later added"))
                .andExpect(jsonPath("$[1].name").value("Earlier added"));
    }

    @Test
    @DisplayName("GET brews of a method with no brews answers 200 with an empty list")
    void methodWithoutBrewsGivesEmptyList() throws Exception {
        long chemex = ((Number) JsonPath.read(
                        mvc.perform(post("/api/methods")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"name\":\"Chemex\"}"))
                                .andExpect(status().isCreated())
                                .andReturn()
                                .getResponse()
                                .getContentAsString(),
                        "$.id"))
                .longValue();

        mvc.perform(get("/api/methods/{id}/brews", chemex))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @DisplayName("GET brews of a missing method answers 404 METHOD_NOT_FOUND")
    void missingMethodAnswers404() throws Exception {
        mvc.perform(get("/api/methods/{id}/brews", 999))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));
    }
}
