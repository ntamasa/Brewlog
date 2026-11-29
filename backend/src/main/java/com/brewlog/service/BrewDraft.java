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
        d.rating = (int) b.getRating();
        d.brewDate = b.getBrewDate();
        d.notes = b.getNotes();
        return d;
    }

    void apply(BrewRequest r) {
        if (r.has("name")) name = r.getName();
        if (r.has("beanName")) beanName = r.getBeanName();
        if (r.has("origin")) origin = r.getOrigin();
        if (r.has("methodId")) methodId = r.getMethodId();
        if (r.has("roast")) roast = r.getRoast();
        if (r.has("rating")) rating = r.getRating();
        if (r.has("brewDate")) brewDate = r.getBrewDate() == null ? null : parseDate(r.getBrewDate());
        if (r.has("notes")) notes = r.getNotes();
    }

    private static LocalDate parseDate(String s) {
        try {
            return LocalDate.parse(s);
        } catch (DateTimeParseException e) {
            throw new InvalidBodyException("brewDate");
        }
    }
}
