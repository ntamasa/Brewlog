package com.brewlog.controller;

import com.brewlog.dto.BrewPage;
import com.brewlog.dto.BrewRequest;
import com.brewlog.dto.BrewResponse;
import com.brewlog.service.BrewService;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/brews")
public class BrewController {

    private final BrewService brewService;

    public BrewController(BrewService brewService) {
        this.brewService = brewService;
    }

    @GetMapping
    public BrewPage list(BrewQueryParams params) {
        return brewService.list(params.toQuery());
    }

    @PostMapping(consumes = "application/json")
    public ResponseEntity<BrewResponse> create(@RequestBody BrewRequest request) {
        BrewResponse created = brewService.create(request);
        return ResponseEntity.created(URI.create("/api/brews/" + created.id())).body(created);
    }

    @PatchMapping(value = "/{id}", consumes = "application/json")
    public BrewResponse patch(@PathVariable long id, @RequestBody BrewRequest request) {
        return brewService.patch(id, request);
    }
}
