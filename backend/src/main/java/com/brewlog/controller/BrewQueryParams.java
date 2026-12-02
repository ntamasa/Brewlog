package com.brewlog.controller;

import com.brewlog.dto.BrewQuery;
import com.brewlog.dto.FieldErrorDto;
import com.brewlog.dto.SortKey;
import com.brewlog.entity.Roast;
import com.brewlog.exception.ErrorCode;
import com.brewlog.exception.ValidationException;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class BrewQueryParams {

    private String q;
    private String methodId;
    private String roast;
    private String minRating;
    private String sort;
    private String page;

    public void setQ(String q) {
        this.q = q == null || q.isBlank() ? null : q.strip();
    }

    BrewQuery toQuery() {
        List<FieldErrorDto> errors = new ArrayList<>();

        Long methodIdValue = parseNumber("methodId", methodId, 1, Long.MAX_VALUE, errors);

        Roast roastValue = null;
        if (isPresent(roast)) {
            roastValue = parseRoast(roast);
            if (roastValue == null) {
                errors.add(invalid("roast"));
            }
        }

        Long rating = parseNumber("minRating", minRating, 2, 5, errors);
        Integer minRatingValue = rating == null ? null : rating.intValue();

        SortKey sortValue = SortKey.NEWEST;
        if (isPresent(sort)) {
            sortValue = parseSort(sort);
            if (sortValue == null) {
                errors.add(invalid("sort"));
            }
        }

        Long pageNumber = parseNumber("page", page, 1, Integer.MAX_VALUE, errors);
        int pageValue = pageNumber == null ? 1 : pageNumber.intValue();

        if (!errors.isEmpty()) {
            throw new ValidationException(errors);
        }
        return new BrewQuery(q, methodIdValue, roastValue, minRatingValue, sortValue, pageValue);
    }

    private static boolean isPresent(String value) {
        return value != null && !value.isEmpty();
    }

    private static Long parseNumber(String field, String raw, long min, long max, List<FieldErrorDto> errors) {
        if (!isPresent(raw)) {
            return null;
        }
        long value;
        try {
            value = Long.parseLong(raw);
        } catch (NumberFormatException e) {
            errors.add(invalid(field));
            return null;
        }
        if (value < min || value > max) {
            errors.add(invalid(field));
            return null;
        }
        return value;
    }

    private static FieldErrorDto invalid(String field) {
        return new FieldErrorDto(field, ErrorCode.INVALID);
    }

    private static Roast parseRoast(String value) {
        for (Roast roast : Roast.values()) {
            if (roast.name().equals(value)) {
                return roast;
            }
        }
        return null;
    }

    private static SortKey parseSort(String value) {
        for (SortKey key : SortKey.values()) {
            if (key.name().equals(value)) {
                return key;
            }
        }
        return null;
    }
}
