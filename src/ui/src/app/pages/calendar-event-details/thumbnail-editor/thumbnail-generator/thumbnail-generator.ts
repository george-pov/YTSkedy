import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  model,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, map, Observable, of } from 'rxjs';

import { TempicsService, TempicsValue } from 'src/app/shared/api/tempics/tempics-service';
import { TempicsSignInRequired } from 'src/app/shared/auth/auth-service';
import { Alert } from 'src/app/shared/components/alert/alert';
import { Button } from 'src/app/shared/components/button/button';

import type { CalendarEventDetailsModel } from '../../calendar-event-details.form';
import { GeneratedPreview } from './generated-preview';
import { TemplateParameters } from './template-parameters/template-parameters';
import { TemplatePicker } from './template-picker/template-picker';

interface GenerationDraft {
  templateId: string;
  values: TempicsValue[];
}

type GenerationResult =
  | { status: 'success'; imageId: string }
  | { status: 'sign-in' }
  | { status: 'failed' };

@Component({
  selector: 'app-thumbnail-generator',
  imports: [Alert, Button, GeneratedPreview, TemplateParameters, TemplatePicker],
  templateUrl: './thumbnail-generator.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThumbnailGenerator implements OnDestroy {
  readonly disabled = input(false);
  readonly eventDraft = input<CalendarEventDetailsModel>();
  readonly isGenerating = model(false);
  readonly isEditMode = input(false);
  readonly accepted = output<File>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly parameters = viewChild(TemplateParameters);
  private readonly tempics = inject(TempicsService);

  protected readonly templateId = signal('');
  protected readonly draft = computed<GenerationDraft | null>(() => {
    const templateId = this.templateId();
    const fields = this.parameters();
    const values = fields?.inputs();
    return values && fields?.templateId() === templateId ? { templateId, values } : null;
  });

  protected readonly result = linkedSignal({
    source: this.draft,
    computation: (): GenerationResult | null => null,
  });

  protected readonly canGenerate = computed(
    () => this.draft() !== null && !this.disabled() && !this.isGenerating(),
  );

  protected readonly generateLabel = computed(() => {
    if (this.isGenerating()) {
      return 'Generating...';
    }
    switch (this.result()?.status) {
      case 'sign-in':
        return 'Sign in and generate';
      case 'success':
        return 'Generate again';
      default:
        return 'Generate thumbnail';
    }
  });

  protected readonly errorMessage = computed(() => {
    switch (this.result()?.status) {
      case 'sign-in':
        return 'Sign in to Tempics to generate this thumbnail.';
      case 'failed':
        return 'Generation could not be confirmed. Check your inputs and Tempics images before generating again.';
      default:
        return null;
    }
  });

  ngOnDestroy(): void {
    // Release the editor before Angular disconnects the model output.
    this.isGenerating.set(false);
  }

  protected generate(): void {
    const draft = this.draft();
    if (!draft || !this.canGenerate()) {
      return;
    }

    const interactive = this.result()?.status === 'sign-in';
    this.result.set(null);
    this.isGenerating.set(true);
    this.generateImage(draft, interactive)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isGenerating.set(false)),
      )
      .subscribe((result) => {
        if (draft === this.draft()) {
          this.result.set(result);
        }
      });
  }

  private generateImage(
    draft: GenerationDraft,
    interactive: boolean,
  ): Observable<GenerationResult> {
    return this.tempics.createImage(draft.templateId, draft.values, interactive).pipe(
      map(({ id }): GenerationResult => ({ status: 'success', imageId: id })),
      catchError((error: unknown) => of(toGenerationError(error))),
    );
  }
}

function toGenerationError(error: unknown): GenerationResult {
  return error instanceof TempicsSignInRequired ? { status: 'sign-in' } : { status: 'failed' };
}
