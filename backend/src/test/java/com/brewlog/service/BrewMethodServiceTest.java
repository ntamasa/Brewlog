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

import com.brewlog.dto.DeleteMethodRequest;
import com.brewlog.dto.DeleteMethodResponse;
import com.brewlog.dto.FieldErrorDto;
import com.brewlog.dto.MethodRequest;
import com.brewlog.dto.MethodResponse;
import com.brewlog.dto.Reassignment;
import com.brewlog.entity.Brew;
import com.brewlog.entity.BrewMethod;
import com.brewlog.entity.Roast;
import com.brewlog.exception.ErrorCode;
import com.brewlog.exception.ValidationException;
import com.brewlog.repository.BrewMethodRepository;
import com.brewlog.repository.BrewRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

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

    @Test
    @DisplayName("a brew whose target no longer exists goes to Other, and the delete reports both brews moved")
    void staleTargetGoesToOther() {
        BrewMethod moka = new BrewMethod("Moka Pot", "moka-pot", true, false, 5);
        ReflectionTestUtils.setField(moka, "id", 5L);
        BrewMethod other = new BrewMethod("Other", "cup", true, true, 99);
        Brew b1 = new Brew("Kenyan Morning", "AA", "Kenya", moka, Roast.MEDIUM, (short) 4, null, null);
        ReflectionTestUtils.setField(b1, "id", 11L);
        Brew b2 = new Brew("Ethiopia Natural", "AA", "Ethiopia", moka, Roast.MEDIUM, (short) 4, null, null);
        ReflectionTestUtils.setField(b2, "id", 12L);
        when(brewMethodRepository.findById(5L)).thenReturn(Optional.of(moka));
        when(brewMethodRepository.findByIsProtectedTrue()).thenReturn(List.of(other));
        when(brewMethodRepository.findAllById(any())).thenReturn(List.of());
        when(brewRepository.findByMethodId(5L)).thenReturn(List.of(b1, b2));

        DeleteMethodResponse response =
                service.delete(5L, new DeleteMethodRequest(List.of(new Reassignment(11L, 999L))));

        assertThat(response.reassignedBrewCount()).isEqualTo(2);
        assertThat(b1.getMethod()).isSameAs(other);
        assertThat(b2.getMethod()).isSameAs(other);
        verify(brewMethodRepository).delete(moka);
    }

    @Test
    @DisplayName("a list that repeats a brew is refused before any brew is looked up, and nothing is deleted")
    void repeatedBrewRefusedBeforeLookup() {
        BrewMethod moka = new BrewMethod("Moka Pot", "moka-pot", true, false, 5);
        ReflectionTestUtils.setField(moka, "id", 5L);
        when(brewMethodRepository.findById(5L)).thenReturn(Optional.of(moka));
        DeleteMethodRequest request =
                new DeleteMethodRequest(List.of(new Reassignment(999L, 7L), new Reassignment(999L, 7L)));

        ValidationException thrown = assertThrows(ValidationException.class, () -> service.delete(5L, request));

        assertThat(thrown.getErrors()).containsExactly(new FieldErrorDto("reassignments", ErrorCode.INVALID));
        verify(brewRepository, never()).findByMethodId(anyLong());
        verify(brewMethodRepository, never()).delete(any());
    }
}
