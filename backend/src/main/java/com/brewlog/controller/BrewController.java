package com.brewlog.controller;

import com.brewlog.dto.BrewPage;
import com.brewlog.dto.BrewRequest;
import com.brewlog.dto.BrewResponse;
import com.brewlog.service.BrewService;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/brews")
@RequiredArgsConstructor
public class BrewController {

    private final BrewService brewService;

    @GetMapping
    public BrewPage list(BrewQueryParams params) {
        return brewService.list(params.toQuery());
    }

    @PostMapping
    public ResponseEntity<BrewResponse> create(@RequestBody BrewRequest request) {
        BrewResponse created = brewService.create(request);
        return ResponseEntity.created(URI.create("/api/brews/" + created.id())).body(created);
    }

    @PatchMapping("/{id}")
    public BrewResponse patch(@PathVariable long id, @RequestBody BrewRequest request) {
        return brewService.patch(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        brewService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
