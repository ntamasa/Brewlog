package com.brewlog.exception;

import com.brewlog.dto.FieldErrorDto;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import tools.jackson.core.JsonParser;
import tools.jackson.core.exc.InputCoercionException;
import tools.jackson.databind.DatabindException;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ValidationException.class)
    ProblemDetail handleValidation(ValidationException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        problem.setProperty("errors", ex.getErrors());
        return problem;
    }

    @ExceptionHandler(NotFoundException.class)
    ProblemDetail handleNotFound(NotFoundException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.NOT_FOUND);
        problem.setProperty("code", ex.getCode());
        return problem;
    }

    @ExceptionHandler(ProtectedMethodException.class)
    ProblemDetail handleProtected(ProtectedMethodException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.CONFLICT);
        problem.setProperty("code", ErrorCode.PROTECTED);
        return problem;
    }

    @ExceptionHandler(InvalidBodyException.class)
    ProblemDetail handleInvalidBody(InvalidBodyException ex) {
        return invalidBody(ex.getField());
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Throwable cause = ex.getCause();
        if (cause instanceof DatabindException e
                && !e.getPath().isEmpty()
                && e.getPath().getFirst().getPropertyName() != null) {
            String field = e.getPath().getFirst().getPropertyName();
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(invalidBody(field));
        }
        if (cause instanceof InputCoercionException e && e.processor() instanceof JsonParser parser) {
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(invalidBody(parser.currentName()));
        }
        return super.handleHttpMessageNotReadable(ex, headers, status, request);
    }

    private static ProblemDetail invalidBody(String field) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.UNPROCESSABLE_ENTITY);
        problem.setProperty("code", ErrorCode.INVALID_BODY);
        problem.setProperty("field", field);
        return problem;
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail handleDataIntegrity(DataIntegrityViolationException ex) {
        String message = String.valueOf(ex.getMessage());
        if (message.contains("ux_brew_name") || message.contains("ux_brew_method_name")) {
            ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
            problem.setProperty("errors", List.of(new FieldErrorDto("name", ErrorCode.DUPLICATE)));
            return problem;
        }
        log.error("Unexpected data integrity violation", ex);
        return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
