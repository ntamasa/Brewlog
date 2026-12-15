package com.brewlog.service;

import com.brewlog.dto.DeleteMethodRequest;
import com.brewlog.dto.DeleteMethodResponse;
import com.brewlog.dto.FieldErrorDto;
import com.brewlog.dto.MethodBrewResponse;
import com.brewlog.dto.MethodRequest;
import com.brewlog.dto.MethodResponse;
import com.brewlog.dto.SortKey;
import com.brewlog.entity.BrewMethod;
import com.brewlog.exception.ErrorCode;
import com.brewlog.exception.NotFoundException;
import com.brewlog.exception.ProtectedMethodException;
import com.brewlog.exception.ValidationException;
import com.brewlog.repository.BrewMethodRepository;
import com.brewlog.repository.BrewRepository;
import com.brewlog.repository.MethodWithCount;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class BrewMethodService {

    private static final int NAME_MAX = 50;
    private static final Comparator<MethodResponse> ORDER = Comparator.comparing((MethodResponse m) -> m.isProtected())
            .thenComparing(MethodResponse::name, String.CASE_INSENSITIVE_ORDER);

    private final BrewMethodRepository brewMethodRepository;
    private final BrewRepository brewRepository;

    public List<MethodResponse> list() {
        return brewMethodRepository.findAllWithBrewCount().stream()
                .map(BrewMethodService::toResponse)
                .sorted(ORDER)
                .toList();
    }

    public MethodResponse create(MethodRequest request) {
        String name = validateName(request.name(), null);
        BrewMethod saved = brewMethodRepository.saveAndFlush(new BrewMethod(name, "cup", false, false, null));
        return toResponse(saved, 0);
    }

    @Transactional
    public MethodResponse rename(long id, String name) {
        BrewMethod method =
                brewMethodRepository.findById(id).orElseThrow(() -> new NotFoundException(ErrorCode.METHOD_NOT_FOUND));
        if (method.isProtected()) {
            throw new ProtectedMethodException();
        }
        method.setName(validateName(name, id));
        brewMethodRepository.saveAndFlush(method);
        return toResponse(method, brewRepository.countByMethodId(id));
    }

    public List<MethodBrewResponse> brewsOf(long id) {
        if (!brewMethodRepository.existsById(id)) {
            throw new NotFoundException(ErrorCode.METHOD_NOT_FOUND);
        }
        return brewRepository.findByMethodId(id, BrewSort.toSort(SortKey.NEWEST)).stream()
                .map(b ->
                        new MethodBrewResponse(b.getId(), b.getName(), b.getBeanName(), b.getOrigin(), b.getBrewDate()))
                .toList();
    }

    @Transactional
    public DeleteMethodResponse delete(long id, DeleteMethodRequest request) {
        throw new UnsupportedOperationException("BREW-70: not implemented");
    }

    private String validateName(String name, Long selfId) {
        String stripped = name == null ? "" : name.strip();
        if (stripped.isEmpty()) {
            throw nameError(ErrorCode.REQUIRED);
        }
        if (stripped.length() > NAME_MAX) {
            throw nameError(ErrorCode.TOO_LONG);
        }
        boolean nameTaken = selfId == null
                ? brewMethodRepository.existsByNameIgnoreCase(stripped)
                : brewMethodRepository.existsByNameIgnoreCaseAndIdNot(stripped, selfId);
        if (nameTaken) {
            throw nameError(ErrorCode.DUPLICATE);
        }
        return stripped;
    }

    private static ValidationException nameError(ErrorCode code) {
        return new ValidationException(List.of(new FieldErrorDto("name", code)));
    }

    private static MethodResponse toResponse(BrewMethod method, long brewCount) {
        return new MethodResponse(
                method.getId(),
                method.getName(),
                method.getIconKey(),
                method.isPredefined(),
                method.isProtected(),
                method.getPosition(),
                brewCount);
    }

    private static MethodResponse toResponse(MethodWithCount row) {
        return toResponse(row.getMethod(), row.getBrewCount());
    }
}
