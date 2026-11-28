package com.brewlog.service;

import com.brewlog.dto.BrewPage;
import com.brewlog.dto.BrewQuery;
import com.brewlog.dto.BrewRequest;
import com.brewlog.dto.BrewResponse;
import com.brewlog.dto.FieldErrorDto;
import com.brewlog.dto.MethodRef;
import com.brewlog.entity.Brew;
import com.brewlog.entity.BrewMethod;
import com.brewlog.entity.Roast;
import com.brewlog.exception.ValidationException;
import com.brewlog.repository.BrewMethodRepository;
import com.brewlog.repository.BrewRepository;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BrewService {

    static final int PAGE_SIZE = 12;

    private final BrewRepository brewRepository;
    private final BrewMethodRepository brewMethodRepository;
    private final BrewValidator validator;

    public BrewService(
            BrewRepository brewRepository, BrewMethodRepository brewMethodRepository, BrewValidator validator) {
        this.brewRepository = brewRepository;
        this.brewMethodRepository = brewMethodRepository;
        this.validator = validator;
    }

    @Transactional
    public BrewResponse create(BrewRequest request) {
        BrewDraft draft = BrewDraft.from(request);
        List<FieldErrorDto> errors = validator.validate(draft, null);
        if (!errors.isEmpty()) {
            throw new ValidationException(errors);
        }
        BrewMethod method = brewMethodRepository.getReferenceById(draft.methodId);
        Brew brew = new Brew(
                draft.name,
                draft.beanName,
                draft.origin,
                method,
                Roast.valueOf(draft.roast),
                draft.rating,
                draft.brewDate,
                draft.notes);
        return toResponse(brewRepository.saveAndFlush(brew));
    }

    @Transactional(readOnly = true)
    public BrewPage list(BrewQuery query) {
        Specification<Brew> spec = Specification.allOf(List.of(
                BrewSpecifications.nameContains(query.q()),
                BrewSpecifications.methodIs(query.methodId()),
                BrewSpecifications.roastIs(query.roast()),
                BrewSpecifications.ratingAtLeast(query.minRating())));
        Page<Brew> page = brewRepository.findAll(
                spec, PageRequest.of(query.page() - 1, PAGE_SIZE, BrewSort.toSort(query.sort())));
        List<BrewResponse> items =
                page.getContent().stream().map(BrewService::toResponse).toList();
        return new BrewPage(items, query.page(), page.getTotalPages(), page.getTotalElements(), brewRepository.count());
    }

    private static BrewResponse toResponse(Brew brew) {
        MethodRef method = new MethodRef(
                brew.getMethod().getId(),
                brew.getMethod().getName(),
                brew.getMethod().getIconKey());
        return new BrewResponse(
                brew.getId(),
                brew.getName(),
                brew.getBeanName(),
                brew.getOrigin(),
                method,
                brew.getRoast(),
                brew.getRating(),
                brew.getBrewDate(),
                brew.getNotes());
    }
}
