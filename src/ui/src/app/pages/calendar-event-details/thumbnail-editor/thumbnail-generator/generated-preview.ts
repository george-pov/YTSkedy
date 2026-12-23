import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { TempicsService } from 'src/app/shared/api/tempics/tempics-service';
import { Alert } from 'src/app/shared/components/alert/alert';
import { Button } from 'src/app/shared/components/button/button';
import { ProgressBar } from 'src/app/shared/components/progress-bar/progress-bar';
import { thumbnailMaxSizeBytes } from '../thumbnail-editor.state';
import { ThumbnailPreview } from '../thumbnail-preview/thumbnail-preview';
import { TempicsLoadError } from './tempics-load-error';

@Component({
  selector: 'app-generated-preview',
  imports: [Alert, Button, ProgressBar, TempicsLoadError, ThumbnailPreview],
  templateUrl: './generated-preview.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneratedPreview {
  readonly imageId = input.required<string>();
  readonly disabled = input.required<boolean>();
  readonly isEditMode = input.required<boolean>();
  readonly accepted = output<File>();

  private readonly tempics = inject(TempicsService);
  protected readonly limit = thumbnailMaxSizeBytes;
  protected readonly request = linkedSignal(() => ({ id: this.imageId(), interactive: false }));
  protected readonly content = rxResource({
    params: this.request,
    stream: ({ params }) => this.tempics.getImageContent(params.id, params.interactive),
  });
  protected readonly url = signal<string | null>(null);

  constructor() {
    effect((cleanup) => {
      const file = this.content.hasValue() && this.content.value();
      if (!file) {
        this.url.set(null);
        return;
      }
      const url = URL.createObjectURL(file);
      this.url.set(url);
      cleanup(() => URL.revokeObjectURL(url));
    });
  }
}
