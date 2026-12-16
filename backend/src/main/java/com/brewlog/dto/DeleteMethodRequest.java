package com.brewlog.dto;

import java.util.List;

public record DeleteMethodRequest(List<Reassignment> reassignments) {

    public DeleteMethodRequest {
        reassignments = reassignments == null ? List.of() : reassignments;
    }
}
