package com.brewlog.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.brewlog.dto.FieldErrorDto;
import com.brewlog.dto.MethodRequest;
import com.brewlog.dto.MethodResponse;
import com.brewlog.entity.BrewMethod;
import com.brewlog.exception.ErrorCode;
import com.brewlog.exception.ValidationException;
import com.brewlog.repository.BrewMethodRepository;
import com.brewlog.repository.BrewRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class BrewMethodServiceTest {

    private final BrewMethodRepository brewMethodRepository = mock(BrewMethodRepository.class);
    private final BrewRepository brewRepository = mock(BrewRepository.class);
    private final BrewMethodService service = new BrewMethodService(brewMethodRepository, brewRepository);

    @Test
    @DisplayName("a name no method uses is saved trimmed and returned with its id")
    void newNameIsSavedTrimmed() {
        when(brewMethodRepository.existsByNameIgnoreCase("Chemex")).thenReturn(false);
        BrewMethod saved = mock(BrewMethod.class);
        when(saved.getId()).thenReturn(8L);
        when(saved.getName()).thenReturn("Chemex");
        when(brewMethodRepository.saveAndFlush(any(BrewMethod.class))).thenReturn(saved);

        MethodResponse response = service.create(new MethodRequest("  Chemex  "));

        assertThat(response.id()).isEqualTo(8L);
        assertThat(response.name()).isEqualTo("Chemex");
        verify(brewMethodRepository).existsByNameIgnoreCase("Chemex");
        verify(brewMethodRepository, never()).existsByNameIgnoreCaseAndIdNot(anyString(), anyLong());
    }

    @Test
    @DisplayName("a name another method already uses is refused and nothing is saved")
    void takenNameIsRefused() {
        when(brewMethodRepository.existsByNameIgnoreCase("pour over")).thenReturn(true);

        ValidationException thrown =
                assertThrows(ValidationException.class, () -> service.create(new MethodRequest("pour over")));

        assertThat(thrown.getErrors()).containsExactly(new FieldErrorDto("name", ErrorCode.DUPLICATE));
        verify(brewMethodRepository, never()).existsByNameIgnoreCaseAndIdNot(anyString(), anyLong());
        verify(brewMethodRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("a blank name is refused as required before the clash check runs")
    void blankNameIsRefusedBeforeClashCheck() {
        ValidationException thrown =
                assertThrows(ValidationException.class, () -> service.create(new MethodRequest("   ")));

        assertThat(thrown.getErrors()).containsExactly(new FieldErrorDto("name", ErrorCode.REQUIRED));
        verify(brewMethodRepository, never()).existsByNameIgnoreCase(anyString());
        verify(brewMethodRepository, never()).saveAndFlush(any());
    }
}
