import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { applyEach, form, maxLength } from '@angular/forms/signals';
import { map } from 'rxjs';

import {
  TempicsParameter,
  TempicsService,
  TempicsValue,
} from 'src/app/shared/api/tempics/tempics-service';
import { Alert } from 'src/app/shared/components/alert/alert';
import { Input } from 'src/app/shared/components/input/input';
import { ProgressBar } from 'src/app/shared/components/progress-bar/progress-bar';

import { TempicsLoadError } from '../tempics-load-error';
import { ImageParameter } from './image-parameter/image-parameter';

interface ParameterField extends TempicsParameter {
  text: string;
  file: File | null;
}

@Component({
  selector: 'app-template-parameters',
  imports: [Alert, ImageParameter, Input, ProgressBar, TempicsLoadError],
  templateUrl: './template-parameters.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateParameters {
  readonly templateId = input.required<string>();

  private readonly tempics = inject(TempicsService);
  private readonly request = linkedSignal(() => ({
    templateId: this.templateId(),
    interactive: false,
  }));

  protected readonly parameters = rxResource({
    params: this.request,
    defaultValue: [],
    stream: ({ params }) =>
      this.tempics
        .listParameters(params.templateId, params.interactive)
        .pipe(map((items) => items.map(createParameterField))),
  });

  private readonly values = linkedSignal(() =>
    this.parameters.hasValue() ? this.parameters.value() : [],
  );
  protected readonly fields = form(this.values, (path) => {
    applyEach(path, (row) => maxLength(row.text, 1000));
  });

  readonly ready = computed(() => this.parameters.status() === 'resolved');
  readonly inputs = computed<TempicsValue[] | null>(() => {
    if (!this.ready() || this.fields().invalid()) {
      return null;
    }
    const values = this.values().map(toParameterValue);
    return values.every((value) => value !== null) ? values : null;
  });

  protected retry(interactive: boolean): void {
    this.request.set({ templateId: this.templateId(), interactive });
  }
}

function createParameterField(parameter: TempicsParameter): ParameterField {
  return { ...parameter, text: '', file: null };
}

function toParameterValue(row: ParameterField): TempicsValue | null {
  switch (row.parameterType) {
    case 'text':
      return row.text.trim() ? { name: row.name, value: row.text } : null;
    case 'image':
      return row.file ? { name: row.name, value: row.file } : null;
    default:
      return null;
  }
}
