package com.brewlog.controller;

import com.brewlog.dto.DeleteMethodRequest;
import com.brewlog.dto.DeleteMethodResponse;
import com.brewlog.dto.MethodBrewResponse;
import com.brewlog.dto.MethodRequest;
import com.brewlog.dto.MethodResponse;
import com.brewlog.service.BrewMethodService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/methods")
@RequiredArgsConstructor
public class BrewMethodController {

    private final BrewMethodService brewMethodService;

    @GetMapping
    public List<MethodResponse> list() {
        return brewMethodService.list();
    }

    @GetMapping("/{id}/brews")
    public List<MethodBrewResponse> brews(@PathVariable long id) {
        return brewMethodService.brewsOf(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MethodResponse create(@RequestBody MethodRequest request) {
        return brewMethodService.create(request);
    }

    @PutMapping("/{id}")
    public MethodResponse rename(@PathVariable long id, @RequestBody MethodRequest request) {
        return brewMethodService.rename(id, request.name());
    }

    @PostMapping("/{id}/delete")
    public DeleteMethodResponse delete(@PathVariable long id, @RequestBody DeleteMethodRequest request) {
        return brewMethodService.delete(id, request);
    }
}
