package com.brewlog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import com.brewlog.support.TestData;
import org.junit.jupiter.api.Test;

class BrewDeleteIT extends IntegrationTest {

    @Test
    void deletesABrewWith204AndTheListKeepsOnlyTheOtherBrew() throws Exception {
        long a = TestData.brew("Delete Alpha").insert(jdbc);
        TestData.brew("Delete Bravo").insert(jdbc);

        mvc.perform(delete("/api/brews/" + a))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        mvc.perform(get("/api/brews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].name").value("Delete Bravo"));
    }

    @Test
    void rejectsDeletingAnAlreadyDeletedBrewWith404AndKeepsTheOtherBrew() throws Exception {
        long a = TestData.brew("Delete Charlie").insert(jdbc);
        TestData.brew("Delete Delta").insert(jdbc);
        mvc.perform(delete("/api/brews/" + a)).andExpect(status().isNoContent());

        mvc.perform(delete("/api/brews/" + a))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BREW_NOT_FOUND"));

        mvc.perform(get("/api/brews"))
                .andExpect(jsonPath("$.totalCount").value(1))
                .andExpect(jsonPath("$.items[0].name").value("Delete Delta"));
    }

    @Test
    void rejectsDeletingAnUnknownIdWith404BrewNotFound() throws Exception {
        mvc.perform(delete("/api/brews/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BREW_NOT_FOUND"));
    }
}
