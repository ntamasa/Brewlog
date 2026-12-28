package com.brewlog.dto;

import java.time.LocalDate;

public record MethodBrewResponse(long id, String name, String beanName, String origin, LocalDate brewDate) {}
