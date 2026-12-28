package com.brewlog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.brewlog.support.IntegrationTest;
import com.brewlog.support.TestData;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class ApiErrorsIT extends IntegrationTest {

    private static final String MALFORMED_JSON = "{\"name\": ";

    private List<Map<String, Object>> brews() {
        return jdbc.queryForList("SELECT id, name FROM brew ORDER BY id");
    }

    private List<Map<String, Object>> methods() {
        return jdbc.queryForList("SELECT id, name FROM brew_method ORDER BY id");
    }

    private static MockHttpServletRequestBuilder request(String verb, String url, String contentType, String body) {
        MockHttpServletRequestBuilder builder = switch (verb) {
            case "POST" -> post(url);
            case "PUT" -> put(url);
            case "PATCH" -> patch(url);
            default -> throw new IllegalArgumentException(verb);
        };
        return builder.contentType(contentType).content(body);
    }

    private static MockHttpServletRequestBuilder json(String verb, String url, String body) {
        return request(verb, url, MediaType.APPLICATION_JSON_VALUE, body);
    }

    @Test
    @DisplayName("PATCH and DELETE of the nonexistent brew 999 answer 404 BREW_NOT_FOUND (R41)")
    void unknownBrewIsNotFound() throws Exception {
        mvc.perform(json("PATCH", "/api/brews/999", "{\"rating\":4}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BREW_NOT_FOUND"));

        mvc.perform(delete("/api/brews/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BREW_NOT_FOUND"));
    }

    @Test
    @DisplayName("PUT, the delete and the brews list of the nonexistent method 999 answer 404 METHOD_NOT_FOUND (R41)")
    void unknownMethodIsNotFound() throws Exception {
        mvc.perform(json("PUT", "/api/methods/999", "{\"name\":\"X\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));

        mvc.perform(json("POST", "/api/methods/999/delete", "{\"reassignments\":[]}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));

        mvc.perform(get("/api/methods/999/brews"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_FOUND"));
    }

    @Test
    @DisplayName("a malformed JSON body on every endpoint is answered 400 with no errors and nothing is changed (R41)")
    void malformedJsonIsAnswered400() throws Exception {
        long brewId = TestData.brew("Kenyan Morning").method(2).insert(jdbc);
        List<Map<String, Object>> brewsBefore = brews();
        List<Map<String, Object>> methodsBefore = methods();

        String[][] endpoints = {
            {"POST", "/api/brews"},
            {"PATCH", "/api/brews/" + brewId},
            {"POST", "/api/methods"},
            {"PUT", "/api/methods/1"},
            {"POST", "/api/methods/1/delete"},
        };
        for (String[] endpoint : endpoints) {
            mvc.perform(json(endpoint[0], endpoint[1], MALFORMED_JSON))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errors").doesNotExist());
        }

        assertThat(brews()).isEqualTo(brewsBefore);
        assertThat(methods()).isEqualTo(methodsBefore);
    }

    @ParameterizedTest(name = "{0} {1} with the body {2} is answered 400 with no errors and no code")
    @MethodSource("notAnObjectBodies")
    @DisplayName(
            "a body that isn't a JSON object is answered 400 with no errors and no code, and nothing is changed (R41)")
    void notAnObjectIsAnswered400(String verb, String url, String body) throws Exception {
        List<Map<String, Object>> methodsBefore = methods();

        mvc.perform(json(verb, url, body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors").doesNotExist())
                .andExpect(jsonPath("$.code").doesNotExist());

        assertThat(methods()).isEqualTo(methodsBefore);
    }

    private static Stream<Arguments> notAnObjectBodies() {
        return Stream.of("[]", "\"x\"", "5", "null")
                .flatMap(body -> Stream.of(
                        Arguments.of("POST", "/api/methods", body),
                        Arguments.of("PUT", "/api/methods/1", body),
                        Arguments.of("POST", "/api/methods/1/delete", body)));
    }

    @ParameterizedTest(name = "{0} {1} with {2} is answered 422 with field {3}")
    @MethodSource("wrongTypedAndUnknownKeys")
    @DisplayName(
            "a wrong-typed value or an unknown key in a method body is answered 422 INVALID_BODY and nothing is changed (R41, R52)")
    void wrongTypedOrUnknownKeyIsAnswered422(String verb, String url, String body, String field) throws Exception {
        List<Map<String, Object>> methodsBefore = methods();

        mvc.perform(json(verb, url, body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.code").value("INVALID_BODY"))
                .andExpect(jsonPath("$.field").value(field))
                .andExpect(jsonPath("$.errors").doesNotExist());

        assertThat(methods()).isEqualTo(methodsBefore);
    }

    private static Stream<Arguments> wrongTypedAndUnknownKeys() {
        return Stream.of(
                Arguments.of("POST", "/api/methods", "{\"name\":5}", "name"),
                Arguments.of("POST", "/api/methods", "{\"name\":\"V60\",\"foo\":1}", "foo"),
                Arguments.of("PUT", "/api/methods/1", "{\"name\":5}", "name"),
                Arguments.of(
                        "POST",
                        "/api/methods/1/delete",
                        "{\"reassignments\":[{\"brewId\":\"1\",\"methodId\":2}]}",
                        "reassignments"));
    }

    @ParameterizedTest(name = "{0} {1} sent as text/plain is answered 415 with no errors and no code")
    @MethodSource("bodiesThatAreNotJson")
    @DisplayName(
            "a method body sent as text/plain is answered 415 with no errors and no code, and nothing is changed (R54)")
    void textPlainIsAnswered415(String verb, String url, String body) throws Exception {
        List<Map<String, Object>> methodsBefore = methods();

        mvc.perform(request(verb, url, MediaType.TEXT_PLAIN_VALUE, body))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.status").value(415))
                .andExpect(jsonPath("$.errors").doesNotExist())
                .andExpect(jsonPath("$.code").doesNotExist());

        assertThat(methods()).isEqualTo(methodsBefore);
    }

    private static Stream<Arguments> bodiesThatAreNotJson() {
        return Stream.of(
                Arguments.of("POST", "/api/methods", "{\"name\":\"V60\"}"),
                Arguments.of("PUT", "/api/methods/1", "{\"name\":\"V60\"}"),
                Arguments.of("POST", "/api/methods/1/delete", "{\"reassignments\":[]}"));
    }
}
