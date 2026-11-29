package com.brewlog.service;

import com.brewlog.dto.BrewRequest;
import com.brewlog.entity.Brew;
import com.brewlog.exception.InvalidBodyException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

class BrewDraft {

    String name;
    String beanName;
    String origin;
    Long methodId;
    String roast;
    Integer rating;
    LocalDate brewDate;
    String notes;

    static BrewDraft from(Brew b) {
        BrewDraft d = new BrewDraft();
        d.name = b.getName();
        d.beanName = b.getBeanName();
        d.origin = b.getOrigin();
        d.methodId = b.getMethod().getId();
        d.roast = b.getRoast().name();
        d.rating = b.getRating();
        d.brewDate = b.getBrewDate();
        d.notes = b.getNotes();
        return d;
    }

    void apply(BrewRequest r) {
        if (r.has("name")) name = r.name();
        if (r.has("beanName")) beanName = r.beanName();
        if (r.has("origin")) origin = r.origin();
        if (r.has("methodId")) methodId = r.methodId();
        if (r.has("roast")) roast = r.roast();
        if (r.has("rating")) rating = r.rating();
        if (r.has("brewDate")) brewDate = r.brewDate() == null ? null : parseDate(r.brewDate());
        if (r.has("notes")) notes = r.notes();
    }

    private static LocalDate parseDate(String s) {
        try {
            return LocalDate.parse(s);
        } catch (DateTimeParseException e) {
            throw new InvalidBodyException("brewDate");
        }
    }
}
