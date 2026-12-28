package com.brewlog;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import com.brewlog.support.TestData;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class BrewFilterIT extends IntegrationTest {

    @Test
    @DisplayName(
            "method, roast and minRating combined with sort=HIGHEST list P2, P1, Kenya Light with the count 3 of 6")
    void combinedFiltersWithHighestSort() throws Exception {
        insertBrews();

        mvc.perform(get("/api/brews")
                        .param("methodId", "2")
                        .param("roast", "LIGHT")
                        .param("minRating", "4")
                        .param("sort", "HIGHEST"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(3)))
                .andExpect(jsonPath("$.items[0].name").value("P2"))
                .andExpect(jsonPath("$.items[1].name").value("P1"))
                .andExpect(jsonPath("$.items[2].name").value("Kenya Light"))
                .andExpect(jsonPath("$.matchingCount").value(3))
                .andExpect(jsonPath("$.totalCount").value(6))
                .andExpect(jsonPath("$.totalPages").value(1));
    }

    @Test
    @DisplayName("the search kenya added to the same filters leaves only P3")
    void searchCombinedWithFilters() throws Exception {
        insertBrews();

        mvc.perform(get("/api/brews")
                        .param("methodId", "2")
                        .param("roast", "LIGHT")
                        .param("minRating", "4")
                        .param("q", "kenya"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].name").value("Kenya Light"))
                .andExpect(jsonPath("$.matchingCount").value(1));
    }

    @Test
    @DisplayName("minRating=5 with the default Newest sort lists P2, X2, X3 by brew date, newest first")
    void minimumRatingFiveWithNewestSort() throws Exception {
        insertBrews();

        mvc.perform(get("/api/brews").param("minRating", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(3)))
                .andExpect(jsonPath("$.items[0].name").value("P2"))
                .andExpect(jsonPath("$.items[1].name").value("X2"))
                .andExpect(jsonPath("$.items[2].name").value("X3"))
                .andExpect(jsonPath("$.matchingCount").value(3));
    }

    @Test
    @DisplayName("a roast no brew has gives an empty list with the total still 6")
    void roastWithNoMatchGivesEmptyList() throws Exception {
        insertBrews();

        mvc.perform(get("/api/brews").param("roast", "MEDIUM"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.matchingCount").value(0))
                .andExpect(jsonPath("$.totalCount").value(6));
    }

    @Test
    @DisplayName("method and roast must both match: Espresso and Dark gives an empty list")
    void filtersCombineWithAndNotOr() throws Exception {
        insertBrews();

        mvc.perform(get("/api/brews").param("methodId", "1").param("roast", "DARK"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.matchingCount").value(0));
    }

    private void insertBrews() {
        TestData.brew("P1")
                .method(2)
                .roast("LIGHT")
                .rating(4)
                .date("2026-11-05")
                .insert(jdbc);
        TestData.brew("P2")
                .method(2)
                .roast("LIGHT")
                .rating(5)
                .date("2026-11-06")
                .insert(jdbc);
        TestData.brew("Kenya Light")
                .method(2)
                .roast("LIGHT")
                .rating(4)
                .date("2026-11-02")
                .insert(jdbc);
        TestData.brew("X1")
                .method(2)
                .roast("LIGHT")
                .rating(3)
                .date("2026-11-01")
                .insert(jdbc);
        TestData.brew("X2").method(2).roast("DARK").rating(5).date("2026-11-04").insert(jdbc);
        TestData.brew("X3")
                .method(1)
                .roast("LIGHT")
                .rating(5)
                .date("2026-11-03")
                .insert(jdbc);
    }
}
