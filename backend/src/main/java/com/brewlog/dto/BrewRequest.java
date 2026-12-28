package com.brewlog.dto;

import java.util.HashSet;
import java.util.Set;
import lombok.AccessLevel;
import lombok.Getter;

@Getter
public class BrewRequest {

    private String name;
    private String beanName;
    private String origin;
    private Long methodId;
    private String roast;
    private Integer rating;
    private String brewDate;
    private String notes;

    @Getter(AccessLevel.NONE)
    private final Set<String> present = new HashSet<>();

    public void setName(String name) {
        this.name = name;
        present.add("name");
    }

    public void setBeanName(String beanName) {
        this.beanName = beanName;
        present.add("beanName");
    }

    public void setOrigin(String origin) {
        this.origin = origin;
        present.add("origin");
    }

    public void setMethodId(Long methodId) {
        this.methodId = methodId;
        present.add("methodId");
    }

    public void setRoast(String roast) {
        this.roast = roast;
        present.add("roast");
    }

    public void setRating(Integer rating) {
        this.rating = rating;
        present.add("rating");
    }

    public void setBrewDate(String brewDate) {
        this.brewDate = brewDate;
        present.add("brewDate");
    }

    public void setNotes(String notes) {
        this.notes = notes;
        present.add("notes");
    }

    public boolean has(String key) {
        return present.contains(key);
    }
}
