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

        Long methodIdValue = null;
        if (isPresent(methodId)) {
            try {
                methodIdValue = Long.parseLong(methodId);
                if (methodIdValue <= 0) {
                    methodIdValue = null;
                    errors.add(invalid("methodId"));
                }
            } catch (NumberFormatException e) {
                errors.add(invalid("methodId"));
            }
        }

        Roast roastValue = null;
        if (isPresent(roast)) {
            roastValue = parseRoast(roast);
            if (roastValue == null) {
                errors.add(invalid("roast"));
            }
        }

        Integer minRatingValue = null;
        if (isPresent(minRating)) {
            try {
                int rating = Integer.parseInt(minRating);
                if (rating >= 2 && rating <= 5) {
                    minRatingValue = rating;
                } else {
                    errors.add(invalid("minRating"));
                }
            } catch (NumberFormatException e) {
                errors.add(invalid("minRating"));
            }
        }

        SortKey sortValue = SortKey.NEWEST;
        if (isPresent(sort)) {
            sortValue = parseSort(sort);
            if (sortValue == null) {
                errors.add(invalid("sort"));
            }
        }

        int pageValue = 1;
        if (isPresent(page)) {
            try {
                pageValue = Integer.parseInt(page);
                if (pageValue < 1) {
                    errors.add(invalid("page"));
                }
            } catch (NumberFormatException e) {
                errors.add(invalid("page"));
            }
        }

        if (!errors.isEmpty()) {
            throw new ValidationException(errors);
        }
        return new BrewQuery(q, methodIdValue, roastValue, minRatingValue, sortValue, pageValue);
    }

    private static boolean isPresent(String value) {
        return value != null && !value.isEmpty();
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
