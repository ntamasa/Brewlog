import { Component, input, output } from '@angular/core';
import { BrewMethod, MethodBrew } from '../../core/models';

@Component({
  selector: 'app-rename-step',
  templateUrl: './rename-step.html',
  styleUrl: './rename-step.scss',
})
export class RenameStep {
  method = input.required<BrewMethod>();
  newName = input.required<string>();
  brews = input.required<MethodBrew[]>();
  saving = input.required<boolean>();
  error = input.required<boolean>();

  confirm = output<void>();
  cancelled = output<void>();
  closeDialog = output<void>();
}
