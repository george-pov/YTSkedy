import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { Alert } from 'src/app/shared/components/alert/alert';
import { Button } from 'src/app/shared/components/button/button';
import { ImagePicker } from 'src/app/shared/components/image-picker/image-picker';
import { Tab } from 'src/app/shared/components/tabs/tab';
import { Tabs } from 'src/app/shared/components/tabs/tabs';
import type { CalendarEventDetailsModel } from '../calendar-event-details.form';
import { ThumbnailEditorState } from './thumbnail-editor.state';
import { ThumbnailGenerator } from './thumbnail-generator/thumbnail-generator';
import { ThumbnailPreview } from './thumbnail-preview/thumbnail-preview';

@Component({
  selector: 'app-thumbnail-editor',
  imports: [Alert, Button, ImagePicker, Tab, Tabs, ThumbnailGenerator, ThumbnailPreview],
  templateUrl: './thumbnail-editor.html',
  styleUrl: './thumbnail-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThumbnailEditor {
  readonly state = input.required<ThumbnailEditorState>();
  readonly eventDraft = input.required<CalendarEventDetailsModel>();
  readonly isEditMode = input.required<boolean>();

  protected readonly sourceIndex = signal(0);

  protected readonly currentThumbnail = computed(() =>
    this.isEditMode() ? this.state().thumbnail() : null,
  );

  protected readonly showPicker = computed(() =>
    this.isEditMode()
      ? this.state().thumbnail() === null
      : this.state().selectedPreviewUrl() === null,
  );

  protected readonly pickerLabel = computed(() =>
    this.isEditMode() ? 'Add thumbnail' : 'Choose image',
  );

  protected acceptGenerated(file: File): void {
    if (!this.state().canMutate() || this.currentThumbnail()) {
      return;
    }
    this.selectFromPicker(file);
    this.sourceIndex.set(0);
  }

  protected selectFromPicker(file: File): void {
    if (this.isEditMode()) {
      this.state().uploadThumbnail(file);
      return;
    }

    this.state().selectThumbnail(file);
  }
}
