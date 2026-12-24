import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { LabExample } from '../shared/lab-example/lab-example';
import { LabPage } from '../shared/lab-page/lab-page';
import { ImagePicker } from 'src/app/shared/components/image-picker/image-picker';

@Component({
  selector: 'app-image-picker-lab',
  imports: [ImagePicker, LabExample, LabPage],
  templateUrl: './image-picker-lab.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImagePickerLab {
  protected readonly examples = [
    { name: 'Background', file: signal<File | null>(null) },
    { name: 'Portrait', file: signal<File | null>(null) },
  ];
}
