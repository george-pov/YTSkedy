import { ChangeDetectionStrategy, Component, effect, input, resource, signal } from '@angular/core';
import type { Field } from '@angular/forms/signals';

import { Alert } from 'src/app/shared/components/alert/alert';
import { ImagePicker } from 'src/app/shared/components/image-picker/image-picker';

import { acceptedImageTypes, validateImage } from './image-validation';

@Component({
  selector: 'app-image-parameter',
  imports: [Alert, ImagePicker],
  templateUrl: './image-parameter.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageParameter {
  readonly label = input.required<string>();
  readonly field = input.required<Field<File | null>>();

  protected readonly accept = acceptedImageTypes;
  protected readonly selection = signal<{ file: File } | undefined>(undefined);
  protected readonly validation = resource({
    params: this.selection,
    loader: async ({ params: { file } }) => ({ file, error: await validateImage(file) }),
  });

  constructor() {
    effect(() => {
      const result = this.validation.value();
      if (result && !result.error) {
        this.field()().value.set(result.file);
      }
    });
  }

  protected selectImage(file: File): void {
    this.field()().value.set(null);
    this.selection.set({ file });
  }
}
