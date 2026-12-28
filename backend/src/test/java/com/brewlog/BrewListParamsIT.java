package com.brewlog;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import com.brewlog.support.TestData;
import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class BrewListParamsIT extends IntegrationTest {

    @Test
    @DisplayName("a page past the last answers 200 with no items and the page totals (R10)")
    void pagePastTheLastIsEmpty() throws Exception {
        insertNumberedBrews(41);

        mvc.perform(get("/api/brews").param("page", "9"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.page").value(9))
                .andExpect(jsonPath("$.totalPages").value(4))
                .andExpect(jsonPath("$.matchingCount").value(41))
                .andExpect(jsonPath("$.totalCount").value(41));
    }

    @Test
    @DisplayName("a methodId with no such method answers 200 with no items and no matches (R9)")
    void unknownMethodIsEmpty() throws Exception {
        insertNumberedBrews(41);

        mvc.perform(get("/api/brews").param("methodId", "9"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.matchingCount").value(0))
                .andExpect(jsonPath("$.totalCount").value(41));
    }

    @Test
    @DisplayName("minRating=2 and minRating=5 are accepted (R9)")
    void minRatingBoundsAreAccepted() throws Exception {
        insertNumberedBrews(3);

        mvc.perform(get("/api/brews").param("minRating", "2")).andExpect(status().isOk());
        mvc.perform(get("/api/brews").param("minRating", "5")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("roast=FOO answers 400 INVALID on roast and no list (R9)")
    void unknownRoastIsInvalid() throws Exception {
        insertNumberedBrews(3);

        mvc.perform(get("/api/brews").param("roast", "FOO"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors", hasSize(1)))
                .andExpect(jsonPath("$.errors[0].field").value("roast"))
                .andExpect(jsonPath("$.errors[0].code").value("INVALID"))
                .andExpect(jsonPath("$.items").doesNotExist());
    }

    @Test
    @DisplayName("minRating=7, minRating=1, sort=X, page=0 and methodId=abc each answer 400 INVALID on that param (R9)")
    void outOfRangeParamsAreInvalid() throws Exception {
        insertNumberedBrews(3);

        String[][] cases = {
            {"minRating", "7"},
            {"minRating", "1"},
            {"sort", "X"},
            {"page", "0"},
            {"methodId", "abc"},
        };
        for (String[] c : cases) {
            mvc.perform(get("/api/brews").param(c[0], c[1]))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errors", hasSize(1)))
                    .andExpect(jsonPath("$.errors[0].field").value(c[0]))
                    .andExpect(jsonPath("$.errors[0].code").value("INVALID"));
        }
    }

    @Test
    @DisplayName("roast=light in lower case answers 400 INVALID on roast (R9)")
    void lowerCaseRoastIsInvalid() throws Exception {
        insertNumberedBrews(3);

        mvc.perform(get("/api/brews").param("roast", "light"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors", hasSize(1)))
                .andExpect(jsonPath("$.errors[0].field").value("roast"))
                .andExpect(jsonPath("$.errors[0].code").value("INVALID"));
    }

    @Test
    @DisplayName("roast=FOO and page=0 answer 400 with both errors, roast first (R9)")
    void bothInvalidParamsAreReportedInOrder() throws Exception {
        insertNumberedBrews(3);

        mvc.perform(get("/api/brews").param("roast", "FOO").param("page", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors", hasSize(2)))
                .andExpect(jsonPath("$.errors[0].field").value("roast"))
                .andExpect(jsonPath("$.errors[0].code").value("INVALID"))
                .andExpect(jsonPath("$.errors[1].field").value("page"))
                .andExpect(jsonPath("$.errors[1].code").value("INVALID"));
    }

    private void insertNumberedBrews(int count) {
        LocalDate first = LocalDate.parse("2026-09-01");
        for (int i = 1; i <= count; i++) {
            TestData.brew(String.format("Brew %02d", i))
                    .method(2)
                    .date(first.plusDays(i).toString())
                    .insert(jdbc);
        }
    }
}
