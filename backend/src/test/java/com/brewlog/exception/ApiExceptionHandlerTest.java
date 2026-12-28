package com.brewlog.exception;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.brewlog.dto.FieldErrorDto;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.http.MockHttpInputMessage;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.ServletWebRequest;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(OutputCaptureExtension.class)
class ApiExceptionHandlerTest {

    private static final String UNEXPECTED_MESSAGE =
            "insert or update on table \"brew\" violates foreign key constraint \"brew_method_id_fkey\"";

    private final ApiExceptionHandler handler = new ApiExceptionHandler();

    record Probe(String name, Long methodId, Integer rating) {}

    private static Throwable readProbe(String json) {
        return catchThrowable(() -> JsonMapper.builder()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .build()
                .readValue(json, Probe.class));
    }

    private ResponseEntity<Object> answer(Throwable cause) {
        return handler.handleHttpMessageNotReadable(
                new HttpMessageNotReadableException("Unreadable", cause, new MockHttpInputMessage(new byte[0])),
                new HttpHeaders(),
                HttpStatus.BAD_REQUEST,
                new ServletWebRequest(new MockHttpServletRequest()));
    }

    @Test
    @DisplayName("an unknown key in a body is answered 422 INVALID_BODY naming that key (R52)")
    void unknownKeyIsAnswered422() {
        ResponseEntity<Object> response = answer(readProbe("{\"name\":\"x\",\"foo\":1}"));

        ProblemDetail problem = (ProblemDetail) response.getBody();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(problem.getStatus()).isEqualTo(422);
        assertThat(problem.getProperties())
                .containsExactlyInAnyOrderEntriesOf(Map.of("code", ErrorCode.INVALID_BODY, "field", "foo"));
    }

    @Test
    @DisplayName("a wrong-typed value is answered 422 INVALID_BODY naming its key (R52)")
    void wrongTypedValueIsAnswered422() {
        ResponseEntity<Object> response = answer(readProbe("{\"methodId\":\"abc\"}"));

        ProblemDetail problem = (ProblemDetail) response.getBody();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(problem.getProperties())
                .containsExactlyInAnyOrderEntriesOf(Map.of("code", ErrorCode.INVALID_BODY, "field", "methodId"));
    }

    @Test
    @DisplayName("an integer too big for its field is answered 422 INVALID_BODY naming its key (R52)")
    void integerOutOfRangeIsAnswered422() {
        JsonParser parser = JsonMapper.builder().build().createParser("{\"rating\":99999999999}");
        parser.nextToken();
        parser.nextToken();
        parser.nextToken();
        Throwable cause = catchThrowable(parser::getIntValue);

        ResponseEntity<Object> response = answer(cause);

        ProblemDetail problem = (ProblemDetail) response.getBody();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(problem.getProperties())
                .containsExactlyInAnyOrderEntriesOf(Map.of("code", ErrorCode.INVALID_BODY, "field", "rating"));
    }

    @Test
    @DisplayName(
            "a body that isn't a JSON object, malformed JSON or no cause is answered 400 with no code or field (R41, R52)")
    void otherUnreadableBodiesAreAnswered400() {
        for (Throwable cause : Arrays.asList(readProbe("[]"), readProbe("{\"name\": "), null)) {
            ResponseEntity<Object> response = answer(cause);

            ProblemDetail problem = (ProblemDetail) response.getBody();
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
            Map<String, Object> properties = problem.getProperties() == null ? Map.of() : problem.getProperties();
            assertThat(properties).doesNotContainKeys("code", "field");
        }
    }

    @Test
    @DisplayName("an unexpected integrity error is logged at error level with its exception")
    void unexpectedIntegrityErrorIsLogged(CapturedOutput output) {
        handler.handleDataIntegrity(new DataIntegrityViolationException(UNEXPECTED_MESSAGE));

        assertThat(output).contains("Unexpected data integrity violation", "brew_method_id_fkey", "ERROR");
    }

    @Test
    @DisplayName("an unexpected integrity error is answered with a bare 500 and nothing from the exception")
    void unexpectedIntegrityErrorIsAnsweredBare() {
        ProblemDetail problem = handler.handleDataIntegrity(new DataIntegrityViolationException(UNEXPECTED_MESSAGE));

        assertThat(problem.getStatus()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR.value());
        assertThat(problem.getDetail()).isNull();
        assertThat(problem.getProperties()).isNullOrEmpty();
    }

    @Test
    @DisplayName("a duplicate brew name is answered DUPLICATE on name and is not logged as unexpected")
    void duplicateBrewNameIsNotLoggedAsUnexpected(CapturedOutput output) {
        ProblemDetail problem = handler.handleDataIntegrity(
                new DataIntegrityViolationException("duplicate key value violates unique constraint \"ux_brew_name\""));

        assertThat(problem.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());
        assertThat(problem.getProperties())
                .containsEntry("errors", List.of(new FieldErrorDto("name", ErrorCode.DUPLICATE)));
        assertThat(output).doesNotContain("Unexpected data integrity violation");
    }

    @Test
    @DisplayName("a duplicate method name is answered DUPLICATE on name and is not logged as unexpected")
    void duplicateMethodNameIsNotLoggedAsUnexpected(CapturedOutput output) {
        ProblemDetail problem = handler.handleDataIntegrity(new DataIntegrityViolationException(
                "duplicate key value violates unique constraint \"ux_brew_method_name\""));

        assertThat(problem.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());
        assertThat(problem.getProperties())
                .containsEntry("errors", List.of(new FieldErrorDto("name", ErrorCode.DUPLICATE)));
        assertThat(output).doesNotContain("Unexpected data integrity violation");
    }
}
