import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

import { Alert } from 'src/app/shared/components/alert/alert';

interface Dimensions {
  width: number;
  height: number;
}

@Component({
  selector: 'app-thumbnail-preview',
  imports: [Alert],
  templateUrl: './thumbnail-preview.html',
  styleUrl: './thumbnail-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThumbnailPreview {
  readonly src = input.required<string | null>();
  readonly fileName = input.required<string>();
  readonly sizeBytes = input.required<number>();
  readonly alt = input('Thumbnail preview');
  readonly titleText = input<string>();
  readonly knownDimensions = input<Dimensions>();

  protected readonly image = linkedSignal({
    source: this.src,
    computation: (): Dimensions | 'failed' | null => null,
  });

  readonly ready = computed(() => {
    const loaded = this.image();
    return loaded !== null && loaded !== 'failed';
  });
  protected readonly dimensions = computed(() => {
    const loaded = this.image();
    return this.knownDimensions() ?? (loaded === 'failed' ? null : loaded);
  });

  protected onLoad(image: HTMLImageElement): void {
    this.image.set({ width: image.naturalWidth, height: image.naturalHeight });
  }
}
