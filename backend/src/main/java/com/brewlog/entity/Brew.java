package com.brewlog.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Generated;

@Entity
@Table(name = "brew")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Brew {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Setter
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Setter
    @Column(name = "bean_name", nullable = false, length = 100)
    private String beanName;

    @Setter
    @Column(name = "origin", nullable = false, length = 100)
    private String origin;

    @Setter
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "method_id", nullable = false)
    private BrewMethod method;

    @Setter
    @Enumerated(EnumType.STRING)
    @Column(name = "roast", nullable = false, length = 6)
    private Roast roast;

    @Setter
    @Column(name = "rating", nullable = false)
    private short rating;

    @Setter
    @Column(name = "brew_date", nullable = false)
    private LocalDate brewDate;

    @Setter
    @Column(name = "notes", length = 2000)
    private String notes;

    @Generated
    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    public Brew(
            String name,
            String beanName,
            String origin,
            BrewMethod method,
            Roast roast,
            short rating,
            LocalDate brewDate,
            String notes) {
        this.name = name;
        this.beanName = beanName;
        this.origin = origin;
        this.method = method;
        this.roast = roast;
        this.rating = rating;
        this.brewDate = brewDate;
        this.notes = notes;
    }
}
