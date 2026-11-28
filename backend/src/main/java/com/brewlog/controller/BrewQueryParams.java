package com.brewlog.controller;

import com.brewlog.dto.BrewQuery;
import com.brewlog.dto.FieldErrorDto;
import com.brewlog.dto.SortKey;
import com.brewlog.entity.Roast;
import com.brewlog.exception.ErrorCode;
import com.brewlog.exception.ValidationException;
import java.util.List;

public class BrewQueryParams {

    private String q;
    private Long methodId;
    private Roast roast;
    private Integer minRating;
    private String sort;
    private int page = 1;

    public Long getMethodId() {
        return methodId;
    }

    public void setMethodId(Long methodId) {
        this.methodId = methodId;
    }

    public Roast getRoast() {
        return roast;
    }

    public void setRoast(Roast roast) {
        this.roast = roast;
    }

    public Integer getMinRating() {
        return minRating;
    }

    public void setMinRating(Integer minRating) {
        this.minRating = minRating;
    }

    public String getQ() {
        return q;
    }

    public void setQ(String q) {
        this.q = q == null || q.isBlank() ? null : q.strip();
    }

    public String getSort() {
        return sort;
    }

    public void setSort(String sort) {
        this.sort = sort;
    }

    public int getPage() {
        return page;
    }

    public void setPage(int page) {
        this.page = page;
    }

    BrewQuery toQuery() {
        return new BrewQuery(q, methodId, roast, minRating, parseSort(sort), page);
    }

    private static SortKey parseSort(String sort) {
        if (sort == null || sort.isEmpty()) {
            return SortKey.NEWEST;
        }
        for (SortKey key : SortKey.values()) {
            if (key.name().equals(sort)) {
                return key;
            }
        }
        throw new ValidationException(List.of(new FieldErrorDto("sort", ErrorCode.INVALID)));
    }
}
