package com.brewlog.service;

import com.brewlog.entity.Brew;
import com.brewlog.entity.Roast;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

public final class BrewSpecifications {

    private BrewSpecifications() {}

    public static Specification<Brew> nameContains(String q) {
        return (root, query, cb) -> q == null
                ? cb.conjunction()
                : cb.like(cb.lower(root.get("name")), "%" + escape(q.toLowerCase(Locale.ROOT)) + "%", '\\');
    }

    public static Specification<Brew> methodIs(Long methodId) {
        return (root, query, cb) -> methodId == null
                ? cb.conjunction()
                : cb.equal(root.get("method").get("id"), methodId);
    }

    public static Specification<Brew> roastIs(Roast roast) {
        return (root, query, cb) -> roast == null ? cb.conjunction() : cb.equal(root.get("roast"), roast);
    }

    public static Specification<Brew> ratingAtLeast(Integer min) {
        return (root, query, cb) -> min == null ? cb.conjunction() : cb.greaterThanOrEqualTo(root.get("rating"), min);
    }

    static String escape(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
