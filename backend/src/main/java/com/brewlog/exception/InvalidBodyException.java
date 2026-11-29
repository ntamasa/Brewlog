package com.brewlog.exception;

import lombok.Getter;

@Getter
public class InvalidBodyException extends RuntimeException {

    private final String field;

    public InvalidBodyException(String field) {
        super("Invalid brew body field: " + field);
        this.field = field;
    }
}
