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
import { catchError, forkJoin, map, of } from 'rxjs';

import { TemplatesService } from 'src/app/shared/api/templates/templates-service';
import {
  TempicsParameter,
  TempicsService,
  TempicsValue,
} from 'src/app/shared/api/tempics/tempics-service';
import { Alert } from 'src/app/shared/components/alert/alert';
import { Input } from 'src/app/shared/components/input/input';
import { ProgressBar } from 'src/app/shared/components/progress-bar/progress-bar';

import type { CalendarEventDetailsModel } from '../../../calendar-event-details.form';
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
  readonly eventDraft = input<CalendarEventDetailsModel>();

  private readonly templates = inject(TemplatesService);
  private readonly tempics = inject(TempicsService);
  private readonly request = linkedSignal(() => ({
    templateId: this.templateId(),
    interactive: false,
  }));

  protected readonly parameters = rxResource({
    params: this.request,
    defaultValue: [],
    stream: ({ params }) => {
      const draft = this.eventDraft();
      return forkJoin({
        items: this.tempics.listParameters(params.templateId, params.interactive),
        tokens: draft
          ? this.templates.getTemplateTokenValues({
              start: { ...draft.start, date: draft.start.date || null },
              texts: draft.texts.map(({ fieldKey, value }) => ({ fieldKey, value })),
            }).pipe(catchError(() => of({})))
          : of({}),
      }).pipe(
        map(({ items, tokens }) => {
          const values = new Map(Object.entries<string>(tokens));
          return items.map((item) => createParameterField(item, values));
        }),
      );
    },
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

function createParameterField(
  parameter: TempicsParameter,
  tokenValues: ReadonlyMap<string, string>,
): ParameterField {
  const text = parameter.parameterType === 'text' ? tokenValues.get(parameter.name) : undefined;
  return { ...parameter, text: text ?? '', file: null };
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
