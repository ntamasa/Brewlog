package com.brewlog.exception;

import com.brewlog.dto.FieldErrorDto;
import java.util.List;
import lombok.Getter;

@Getter
public class ValidationException extends RuntimeException {

    private final List<FieldErrorDto> errors;

    public ValidationException(List<FieldErrorDto> errors) {
        super("Brew is invalid");
        this.errors = errors;
    }
}
