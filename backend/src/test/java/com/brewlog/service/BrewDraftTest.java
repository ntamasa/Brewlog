package com.brewlog.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.brewlog.dto.BrewRequest;
import com.brewlog.exception.InvalidBodyException;
import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class BrewDraftTest {

    private static BrewRequest full() {
        BrewRequest r = new BrewRequest();
        r.setName("Kenyan Morning");
        r.setBeanName("AA Kiambu");
        r.setOrigin("Kenya");
        r.setMethodId(2L);
        r.setRoast("LIGHT");
        r.setRating(5);
        r.setBrewDate("2026-10-28");
        r.setNotes("Bright");
        return r;
    }

    private static BrewDraft fullDraft() {
        BrewDraft draft = new BrewDraft();
        draft.apply(full());
        return draft;
    }

    @Test
    @DisplayName("a request with all eight keys sets every field of the draft (R52)")
    void fullRequestSetsEveryField() {
        BrewDraft draft = fullDraft();

        assertThat(draft.name).isEqualTo("Kenyan Morning");
        assertThat(draft.beanName).isEqualTo("AA Kiambu");
        assertThat(draft.origin).isEqualTo("Kenya");
        assertThat(draft.methodId).isEqualTo(2L);
        assertThat(draft.roast).isEqualTo("LIGHT");
        assertThat(draft.rating).isEqualTo(5);
        assertThat(draft.brewDate).isEqualTo(LocalDate.of(2026, 10, 28));
        assertThat(draft.notes).isEqualTo("Bright");
    }

    @Test
    @DisplayName("a request with all eight setters called with null clears every field of the draft (R23)")
    void allNullRequestClearsEveryField() {
        BrewDraft draft = fullDraft();
        BrewRequest r = new BrewRequest();
        r.setName(null);
        r.setBeanName(null);
        r.setOrigin(null);
        r.setMethodId(null);
        r.setRoast(null);
        r.setRating(null);
        r.setBrewDate(null);
        r.setNotes(null);

        draft.apply(r);

        assertThat(draft.name).isNull();
        assertThat(draft.beanName).isNull();
        assertThat(draft.origin).isNull();
        assertThat(draft.methodId).isNull();
        assertThat(draft.roast).isNull();
        assertThat(draft.rating).isNull();
        assertThat(draft.brewDate).isNull();
        assertThat(draft.notes).isNull();
    }

    @Test
    @DisplayName("a request with no keys changes no field of the draft (R23)")
    void emptyRequestChangesNothing() {
        BrewDraft draft = fullDraft();

        draft.apply(new BrewRequest());

        assertThat(draft.name).isEqualTo("Kenyan Morning");
        assertThat(draft.beanName).isEqualTo("AA Kiambu");
        assertThat(draft.origin).isEqualTo("Kenya");
        assertThat(draft.methodId).isEqualTo(2L);
        assertThat(draft.roast).isEqualTo("LIGHT");
        assertThat(draft.rating).isEqualTo(5);
        assertThat(draft.brewDate).isEqualTo(LocalDate.of(2026, 10, 28));
        assertThat(draft.notes).isEqualTo("Bright");
    }

    @Test
    @DisplayName("a request with only rating changes only the rating of the draft (R22, R23)")
    void onlyRatingChangesOnlyRating() {
        BrewDraft draft = fullDraft();
        BrewRequest r = new BrewRequest();
        r.setRating(4);

        draft.apply(r);

        assertThat(draft.rating).isEqualTo(4);
        assertThat(draft.name).isEqualTo("Kenyan Morning");
        assertThat(draft.beanName).isEqualTo("AA Kiambu");
        assertThat(draft.origin).isEqualTo("Kenya");
        assertThat(draft.methodId).isEqualTo(2L);
        assertThat(draft.roast).isEqualTo("LIGHT");
        assertThat(draft.brewDate).isEqualTo(LocalDate.of(2026, 10, 28));
        assertThat(draft.notes).isEqualTo("Bright");
    }

    @Test
    @DisplayName(
            "a real leap-day date is read, and a rating of 6 and a roast BOLD are read without a body error (R52, R17)")
    void validDateAndOutOfRangeValuesAreRead() {
        BrewDraft date = new BrewDraft();
        BrewRequest dateRequest = new BrewRequest();
        dateRequest.setBrewDate("2024-02-29");
        date.apply(dateRequest);

        BrewDraft values = new BrewDraft();
        BrewRequest valuesRequest = new BrewRequest();
        valuesRequest.setRating(6);
        valuesRequest.setRoast("BOLD");
        values.apply(valuesRequest);

        assertThat(date.brewDate).isEqualTo(LocalDate.of(2024, 2, 29));
        assertThat(values.rating).isEqualTo(6);
        assertThat(values.roast).isEqualTo("BOLD");
    }

    @ParameterizedTest(name = "brewDate \"{0}\" is answered with field brewDate")
    @ValueSource(strings = {"yesterday", "2026-02-30", "", "2026-11-1"})
    @DisplayName("a brewDate that is not a real yyyy-MM-dd date throws InvalidBodyException on brewDate (R52)")
    void badDateThrowsOnBrewDate(String brewDate) {
        BrewRequest r = new BrewRequest();
        r.setBrewDate(brewDate);

        assertThatThrownBy(() -> new BrewDraft().apply(r))
                .isInstanceOfSatisfying(
                        InvalidBodyException.class,
                        e -> assertThat(e.getField()).isEqualTo("brewDate"));
    }
}
