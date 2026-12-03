package com.brewlog.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "brew_method")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class BrewMethod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Setter
    @Column(name = "name", nullable = false, length = 50)
    private String name;

    @Column(name = "icon_key", nullable = false, length = 20)
    private String iconKey;

    @Column(name = "predefined", nullable = false)
    private boolean predefined;

    @Column(name = "is_protected", nullable = false)
    private boolean isProtected;

    @Column(name = "position")
    private Integer position;

    public BrewMethod(String name, String iconKey, boolean predefined, boolean isProtected, Integer position) {
        this.name = name;
        this.iconKey = iconKey;
        this.predefined = predefined;
        this.isProtected = isProtected;
        this.position = position;
    }
}
