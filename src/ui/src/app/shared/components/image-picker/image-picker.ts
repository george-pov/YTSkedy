import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { FileButton } from '../file-button/file-button';

@Component({
  selector: 'app-image-picker',
  imports: [FileButton],
  templateUrl: './image-picker.html',
  styleUrl: './image-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    '[attr.aria-label]': 'label()',
    '[attr.aria-disabled]': 'disabled()',
    '[attr.tabindex]': 'disabled() ? null : 0',
    '(paste)': 'onPaste($event)',
  },
})
export class ImagePicker {
  readonly label = input('Choose image');
  readonly accept = input('image/*');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly fileSelected = output<File>();

  protected onPaste(event: ClipboardEvent): void {
    if (this.disabled() || !event.clipboardData) {
      return;
    }

    const image = Array.from(event.clipboardData.files).find((file) =>
      file.type.startsWith('image/'),
    );
    if (image) {
      event.preventDefault();
      this.fileSelected.emit(withImageName(image));
    }
  }
}

function withImageName(image: File): File {
  const extension = image.type.slice('image/'.length);
  if (
    !['jpeg', 'png', 'webp', 'bmp'].includes(extension) ||
    image.name.toLowerCase().endsWith('.' + extension) ||
    (extension === 'jpeg' && /\.jpg$/i.test(image.name))
  ) {
    return image;
  }

  return new File([image], 'pasted-image.' + extension, { type: image.type });
}
