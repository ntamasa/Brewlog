package com.brewlog.exception;

import lombok.Getter;

@Getter
public class NotFoundException extends RuntimeException {

    private final ErrorCode code;

    public NotFoundException(ErrorCode code) {
        super(code.name());
        this.code = code;
    }
}
