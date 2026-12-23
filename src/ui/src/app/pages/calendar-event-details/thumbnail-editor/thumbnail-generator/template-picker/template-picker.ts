import { ChangeDetectionStrategy, Component, inject, model, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form } from '@angular/forms/signals';
import { map } from 'rxjs';

import { TempicsService, TempicsTemplate } from 'src/app/shared/api/tempics/tempics-service';
import { Alert } from 'src/app/shared/components/alert/alert';
import { ProgressBar } from 'src/app/shared/components/progress-bar/progress-bar';
import { Select, SelectOption } from 'src/app/shared/components/select/select';

import { TempicsLoadError } from '../tempics-load-error';

@Component({
  selector: 'app-template-picker',
  imports: [Alert, ProgressBar, Select, TempicsLoadError],
  templateUrl: './template-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplatePicker {
  readonly templateId = model('');

  private readonly tempics = inject(TempicsService);
  private readonly templateRequest = signal({ interactive: false });

  protected readonly configured = this.tempics.configured;
  protected readonly selection = form(this.templateId);
  protected readonly templates = rxResource({
    params: () => (this.configured ? this.templateRequest() : undefined),
    stream: ({ params }) =>
      this.tempics
        .listTemplates(params.interactive)
        .pipe(map((items) => items.map(toTemplateOption))),
  });

  protected retryTemplates(interactive: boolean): void {
    this.templateRequest.set({ interactive });
  }
}

function toTemplateOption({ id, name }: TempicsTemplate): SelectOption {
  return { value: id, label: name };
}
