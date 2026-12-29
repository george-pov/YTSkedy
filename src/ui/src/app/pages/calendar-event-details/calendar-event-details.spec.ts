import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection, type WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { type FieldTree } from '@angular/forms/signals';
import { MatDateFormats } from '@angular/material/core';
import { provideLuxonDateAdapter } from '@angular/material-luxon-adapter';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import {
  type CalendarEventDetailsResponse,
  type CalendarEventDefaultStart,
  CalendarEventsService,
  type CreateCalendarEventRequest,
  type CreateCalendarEventResponse,
  type UpdateCalendarEventRequest,
  type UpdateCalendarEventResponse,
} from 'src/app/shared/api/calendar-events/calendar-events-service';
import {
  type EventTextFieldsResponse,
  EventTextFieldsService,
} from 'src/app/shared/api/settings/event-text-fields-service';
import { TemplatesService } from 'src/app/shared/api/templates/templates-service';
import { TempicsService } from 'src/app/shared/api/tempics/tempics-service';
import { ConfirmationDialogService } from 'src/app/shared/components/confirmation-dialog/confirmation-dialog-service';
import {
  DATE_INPUT_DISPLAY_FORMAT,
  DATE_INPUT_FORMAT,
  TIME_INPUT_FORMAT,
} from 'src/app/shared/date-time/date-time-format';
import { NotificationService } from 'src/app/shared/notifications/notification-service';
import {
  resolveCanDeactivate,
  submitForm as submitFixtureForm,
  textContent,
} from 'src/app/testing/dom-test-helpers';
import { CalendarEventDetails } from './calendar-event-details';
import { type CalendarEventDetailsModel } from './calendar-event-details.form';
import {
  testCalendarEventDetails,
  testCalendarEventPlatform,
  testCalendarEventThumbnail,
  testEventTextFieldsResponse,
} from './testing/calendar-event-details.fixture';

const testDateFormats: MatDateFormats = {
  parse: { dateInput: DATE_INPUT_FORMAT, timeInput: TIME_INPUT_FORMAT },
  display: {
    dateInput: DATE_INPUT_DISPLAY_FORMAT,
    monthYearLabel: 'LLL yyyy',
    dateA11yLabel: 'DDD',
    monthYearA11yLabel: 'LLLL yyyy',
    timeInput: TIME_INPUT_FORMAT,
    timeOptionLabel: TIME_INPUT_FORMAT,
  },
};

describe('CalendarEventDetails', () => {
  const calendarEventId = 'event-1';

  let fixture: ComponentFixture<CalendarEventDetails>;
  let service: {
    create: Mock<(request: CreateCalendarEventRequest) => Observable<CreateCalendarEventResponse>>;
    getById: Mock<(id: string) => Observable<CalendarEventDetailsResponse>>;
    getDefaultStart: Mock<(fallbackTimeZoneId?: string) => Observable<CalendarEventDefaultStart>>;
    update: Mock<
      (id: string, request: UpdateCalendarEventRequest) => Observable<UpdateCalendarEventResponse>
    >;
    delete: Mock<(id: string) => Observable<void>>;
    publishPlatform: Mock;
    deletePlatformPublication: Mock;
    recoverPlatformPublication: Mock;
    getPublishingContent: Mock;
    uploadThumbnail: Mock;
    getThumbnail: Mock;
    deleteThumbnail: Mock;
  };
  let eventTextFields: { get: Mock<() => Observable<EventTextFieldsResponse>> };
  let confirmation: { confirm: Mock<(data: unknown) => Observable<string | undefined>> };
  let notifications: { showSuccess: Mock<(message: string) => void> };
  let navigations: string[];
  const generated = new File(['png'], 'image.png', { type: 'image/png' });
  const createImage = vi.fn(() => of({id:'image'}));
  const getImageContent = vi.fn(() => of(generated));
  const listTemplates = vi.fn(() => of([{ id: 't1', name: 'Weekly stream' }]));
  const listParameters = vi.fn().mockReturnValue(of([]));
  const getTemplateTokenValues = vi.fn(() => of({ text1: 'Server title', longDateEn: 'Server date' }));

  beforeEach(() => {
    createImage.mockClear();
    getImageContent.mockClear();
    listTemplates.mockClear();
    service = {
      create: vi.fn(),
      getById: vi.fn(),
      getDefaultStart: vi
        .fn()
        .mockReturnValue(of({ localDate: null, localTime: null, timeZoneId: null })),
      update: vi.fn(),
      delete: vi.fn(),
      publishPlatform: vi.fn(),
      deletePlatformPublication: vi.fn(),
      recoverPlatformPublication: vi.fn(),
      getPublishingContent: vi.fn(),
      uploadThumbnail: vi.fn(),
      getThumbnail: vi.fn(),
      deleteThumbnail: vi.fn(),
    };
    eventTextFields = { get: vi.fn().mockReturnValue(of(testEventTextFieldsResponse())) };
    confirmation = { confirm: vi.fn().mockReturnValue(of('delete')) };
    notifications = { showSuccess: vi.fn() };
    navigations = [];

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:thumbnail'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
  });

  it('loads current fields and renders create mode', () => {
    createComponent();

    expect(eventTextFields.get).toHaveBeenCalledTimes(1);
    expect(service.getById).not.toHaveBeenCalled();
    expect(textContent(fixture.nativeElement)).toContain('Add Calendar Event');
    expect(eventTextControls()).toHaveLength(2);
    expect(deleteButtonHost()).toBeNull();
    expect(textContent(backLink().querySelector('.back-link-label'))).toBe(
      'Back to calendar events',
    );
    expect(backLink().getAttribute('href')).toBe('/calendar-events');
    expect(textContent(backLink().querySelector('app-icon mat-icon'))).toBe('arrow_back');
    expect(backLink().querySelector('app-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(
      backLink().compareDocumentPosition(fixture.nativeElement.querySelector('h1')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows stored thumbnail details and keeps delete available if the image fails to display', async () => {
    const thumbnail = testCalendarEventThumbnail();
    service.getById.mockReturnValue(of(testCalendarEventDetails({ thumbnail })));
    service.getThumbnail.mockReturnValue(of(new Blob(['png'], { type: 'image/png' })));
    service.deleteThumbnail.mockReturnValue(of(undefined));
    createComponent(calendarEventId);
    await fixture.whenStable();
    const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
    const preview = editor.querySelector('app-thumbnail-preview')!;
    expect(preview.textContent).toContain('stream.png');
    expect(preview.textContent).toContain('1280 x 720');
    preview.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(preview.textContent).toContain('could not be displayed');
    preview.querySelector('button')!.click();
    await fixture.whenStable();
    expect(service.deleteThumbnail).toHaveBeenCalledWith(calendarEventId);
    expect(editor.querySelector('app-thumbnail-preview')).toBeNull();
    expect(editor.textContent).toContain('Add thumbnail');
  });

  it('stages a pasted thumbnail with a usable filename on create', async () => {
    createComponent();
    await fixture.whenStable();
    const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
    const file = new File([new Uint8Array(3 * 1024 * 1024)], '', { type: 'image/png' });
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { files: [file] } });
    editor.querySelector('app-image-picker')!.dispatchEvent(paste);
    await fixture.whenStable();
    expect(editor.querySelector('.thumbnail-file-name')?.textContent).toContain('pasted-image.png');
    expect(service.uploadThumbnail).not.toHaveBeenCalled();
  });

  it('keeps the selected thumbnail when visiting the template picker', async () => {
    createComponent();
    await fixture.whenStable();

    const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
    const [upload, tempics] = editor.querySelectorAll<HTMLElement>('[role="tab"]');
    expect(textContent(upload)).toBe('Upload image');
    expect(upload.getAttribute('aria-selected')).toBe('true');
    expect(textContent(tempics)).toBe('Generate');
    expect(listTemplates).not.toHaveBeenCalled();

    const file = new File(['image'], 'poster.png', { type: 'image/png' });
    const input = editor.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: { item: () => file } });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    tempics.click();
    await fixture.whenStable();
    expect(tempics.getAttribute('aria-selected')).toBe('true');
    const panel = editor.querySelector(`[id="${tempics.getAttribute('aria-controls')}"]`);
    await expect.poll(() => panel?.querySelector('app-thumbnail-generator app-select')).toBeTruthy();
    expect(listTemplates).toHaveBeenCalledTimes(1);
    expect(panel?.textContent).toContain('Template name');
    expect(panel?.querySelector('[role="combobox"]')?.textContent?.trim()).toBe('');

    upload.click();
    await expect
      .poll(() => textContent(editor.querySelector('.thumbnail-file-name')))
      .toBe(file.name);
    const preview = editor.querySelector('app-thumbnail-preview')!;
    expect(preview.textContent).toContain('5 bytes');
    expect(preview.textContent).toContain('Choose different image');
    preview.querySelector<HTMLButtonElement>('.thumbnail-clear-button button')!.click();
    await fixture.whenStable();
    expect(editor.querySelector('app-thumbnail-preview')).toBeNull();
    expect(service.uploadThumbnail).not.toHaveBeenCalled();
  });

  it('prefills matching text and date tokens from the event draft on template selection', async () => {
    listParameters.mockReturnValueOnce(of([
      { name: 'text1', parameterType: 'text' },
      { name: 'longDateEn', parameterType: 'text' },
      { name: 'Text1', parameterType: 'text' },
      { name: 'Title', parameterType: 'text' },
      { name: 'text2', parameterType: 'image' },
    ]));
    createComponent();
    await fixture.whenStable();
    fillValidForm();
    await fixture.whenStable();
    const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
    editor.querySelectorAll<HTMLElement>('[role="tab"]')[1].click();
    await expect.poll(() => editor.querySelector('app-template-picker app-select')).toBeTruthy();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ ancestor: 'app-thumbnail-generator' }),
    );
    await select.clickOptions({ text: 'Weekly stream' });
    const inputs = editor.querySelectorAll<HTMLInputElement>('app-template-parameters input');
    expect(Array.from(inputs, (input) => input.value)).toEqual([
      'Server title', 'Server date', '', '', '',
    ]);
    expect(inputs[4].type).toBe('file');
    expect(getTemplateTokenValues).toHaveBeenCalledWith({
      start: { date: '2999-01-01', time: '10:00', timeZoneId: 'UTC' },
      texts: [
        { fieldKey: 'text1', value: 'English title' },
        { fieldKey: 'text2', value: 'English description' },
      ],
    });

    inputs[0].value = 'Thumbnail title';
    inputs[0].dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(api().model().texts[0].value).toBe('English title');
  });

  it('releases the event mutation lock when leaving Generate during a render', async () => {
    const pending = new Subject<{ id: string }>();
    createImage.mockReturnValueOnce(pending);
    createComponent();
    await fixture.whenStable();
    const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
    const [upload, tempics] = editor.querySelectorAll<HTMLElement>('[role="tab"]');
    tempics.click();
    await expect.poll(() => editor.querySelector('app-template-picker app-select')).toBeTruthy();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ ancestor: 'app-thumbnail-generator' }),
    );
    await select.clickOptions({ text: 'Weekly stream' });
    editor.querySelector<HTMLButtonElement>('app-button.generate button')!.click();
    await fixture.whenStable();
    expect(pending.observed).toBe(true);
    upload.click();
    await expect.poll(() => pending.observed).toBe(false);
    await expect
      .poll(() => editor.querySelector<HTMLButtonElement>('app-file-button button')?.disabled)
      .toBe(false);
    expect(getImageContent).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'accepts a generated PNG only on explicit action (edit = %s)',
    async (edit) => {
      service.getById.mockReturnValue(of(testCalendarEventDetails()));
      service.uploadThumbnail
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
        .mockReturnValue(of({ fileName: 'image.png', sizeBytes: 3, width: 1280, height: 720 }));
      createComponent(edit ? calendarEventId : null);
      await fixture.whenStable();
      const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
      const [upload, tempics] = editor.querySelectorAll<HTMLElement>('[role="tab"]');
      tempics.click();
      await expect
        .poll(() => editor.querySelector('app-thumbnail-generator app-select'))
        .toBeTruthy();
      const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatSelectHarness.with({ ancestor: 'app-thumbnail-generator' }),
      );
      await select.clickOptions({ text: 'Weekly stream' });
      expect(createImage).not.toHaveBeenCalled();
      editor.querySelector<HTMLButtonElement>('app-thumbnail-generator button')!.click();
      await fixture.whenStable();
      expect(createImage).toHaveBeenCalledWith('t1', [], false);
      expect(getImageContent).toHaveBeenCalledWith('image', false);
      const image = editor.querySelector<HTMLImageElement>('app-generated-preview img')!;
      expect(editor.querySelector('app-generated-preview button')).toBeNull();
      image.dispatchEvent(new Event('load'));
      await fixture.whenStable();
      expect(service.uploadThumbnail).not.toHaveBeenCalled();
      const accept = editor.querySelector<HTMLButtonElement>('app-generated-preview button')!;
      expect(accept.textContent).toContain(edit ? 'Upload thumbnail' : 'Use thumbnail');
      accept.click();
      await fixture.whenStable();
      await expect.poll(() => upload.getAttribute('aria-selected')).toBe('true');
      if (edit) {
        expect(service.uploadThumbnail).toHaveBeenCalledWith(calendarEventId, generated);
        await expect.poll(() => editor.querySelector('.thumbnail-retry button')).toBeTruthy();
        editor.querySelector<HTMLButtonElement>('.thumbnail-retry button')!.click();
        await fixture.whenStable();
        expect(service.uploadThumbnail).toHaveBeenCalledTimes(2);
        expect(service.uploadThumbnail).toHaveBeenLastCalledWith(calendarEventId, generated);
        expect(editor.querySelector('.thumbnail-retry')).toBeNull();
        expect(getImageContent).toHaveBeenCalledTimes(1);
      } else {
        await expect
          .poll(() => editor.querySelector('.thumbnail-file-name')?.textContent)
          .toContain('image.png');
        expect(service.uploadThumbnail).not.toHaveBeenCalled();
      }
      expect(createImage).toHaveBeenCalledTimes(1);
    },
  );

  it('previews an oversized PNG without offering acceptance and revokes the URL on exit', async () => {
    const file = new File(['image'], 'large.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 50 * 1024 * 1024 + 1 });
    getImageContent.mockReturnValueOnce(of(file));
    createComponent();
    await fixture.whenStable();
    const editor: HTMLElement = fixture.nativeElement.querySelector('app-thumbnail-editor');
    const [upload, tempics] = editor.querySelectorAll<HTMLElement>('[role="tab"]');
    tempics.click();
    await expect
      .poll(() => editor.querySelector('app-thumbnail-generator app-select'))
      .toBeTruthy();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ ancestor: 'app-thumbnail-generator' }),
    );
    await select.clickOptions({ text: 'Weekly stream' });
    editor.querySelector<HTMLButtonElement>('app-thumbnail-generator button')!.click();
    await fixture.whenStable();
    editor.querySelector('app-generated-preview img')!.dispatchEvent(new Event('load'));
    await fixture.whenStable();
    expect(editor.textContent).toContain('exceeds 50 MiB');
    expect(editor.querySelector('app-generated-preview button')).toBeNull();
    upload.click();
    await expect.poll(() => vi.mocked(URL.revokeObjectURL).mock.calls.length).toBe(1);
    expect(service.uploadThumbnail).not.toHaveBeenCalled();
  });

  it('reveals validation errors instead of creating an invalid event', async () => {
    createComponent();

    await submitForm();

    expect(service.create).not.toHaveBeenCalled();
    expect(textContent(fixture.nativeElement)).toContain('Start date is required.');
  });

  it('submits a past start unchanged and navigates to the list', async () => {
    service.create.mockReturnValue(of({ calendarEventId: 'created-event' }));
    createComponent();
    fillValidForm('2000-01-01');

    await submitForm();

    expect(service.create).toHaveBeenCalledWith({
      start: { localDateTime: '2000-01-01T10:00:00', timeZoneId: 'UTC' },
      texts: [
        { fieldKey: 'text1', value: 'English title' },
        { fieldKey: 'text2', value: 'English description' },
      ],
    });
    expect(notifications.showSuccess).toHaveBeenCalledWith('Calendar event created.');
    expect(navigations).toEqual(['/calendar-events']);
  });

  it('keeps clean create-mode Cancel disabled and on the current route', () => {
    createComponent();

    expect(cancelButton().disabled).toBe(true);
    cancelButton().click();

    expect(confirmation.confirm).not.toHaveBeenCalled();
    expect(navigations).toEqual([]);
  });

  it('renders a live UTC preview from the create draft', () => {
    createComponent();
    fillValidForm();
    fixture.detectChanges();

    expect(textContent(fixture.nativeElement)).toContain('2999');
  });

  it('loads stored edit details and renders child platform state', () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    createComponent(calendarEventId);

    expect(service.getById).toHaveBeenCalledWith(calendarEventId);
    expect(eventTextFields.get).not.toHaveBeenCalled();
    expect(textContent(fixture.nativeElement)).toContain('Edit Calendar Event');
    expect(textContent(fixture.nativeElement)).toContain('Main YouTube channel');
    expect(eventTextControls()[0].value).toBe('English title');
    expect(backLink().getAttribute('href')).toBe('/calendar-events');
  });

  it('updates changed edit values and remains on the route', async () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    service.update.mockReturnValue(of({ calendarEventId }));
    createComponent(calendarEventId);
    api().form.texts[0].value().value.set('Updated title');

    await submitForm();

    expect(service.update).toHaveBeenCalledWith(
      calendarEventId,
      expect.objectContaining({
        texts: expect.arrayContaining([{ fieldKey: 'text1', value: 'Updated title' }]),
      }),
    );
    expect(notifications.showSuccess).toHaveBeenCalledWith('Calendar event updated.');
    expect(navigations).toEqual([]);
    expect(saveButton().disabled).toBe(true);
  });

  it('resets dirty edit values in place after confirmed Cancel', () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    confirmation.confirm.mockReturnValue(of('discard'));
    createComponent(calendarEventId);
    api().form.texts[0].value().value.set('Updated title');
    fixture.detectChanges();

    expect(cancelButton().disabled).toBe(false);

    cancelButton().click();
    fixture.detectChanges();

    expect(eventTextControls()[0].value).toBe('English title');
    expect(cancelButton().disabled).toBe(true);
    expect(navigations).toEqual([]);
  });

  it('clears blocked platform guidance when edits return to the saved baseline', () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    createComponent(calendarEventId);
    api().form.texts[0].value().value.set('Updated title');
    fixture.detectChanges();

    platformPublishButton().click();
    fixture.detectChanges();

    expect(textContent(fixture.nativeElement)).toContain(
      'Save or discard event changes before publishing.',
    );
    expect(service.publishPlatform).not.toHaveBeenCalled();

    api().form.texts[0].value().value.set('English title');
    fixture.detectChanges();

    expect(textContent(fixture.nativeElement)).not.toContain(
      'Save or discard event changes before publishing.',
    );

    api().form.texts[0].value().value.set('Changed again');
    fixture.detectChanges();

    expect(textContent(fixture.nativeElement)).not.toContain(
      'Save or discard event changes before publishing.',
    );
  });

  it('delegates pending route exit to the state confirmation', async () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    confirmation.confirm.mockReturnValue(of('keep-editing'));
    createComponent(calendarEventId);
    api().form.texts[0].value().value.set('Updated title');

    expect(await routeExitDecision()).toBe(false);
    expect(confirmation.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Discard unsaved event changes?' }),
    );
  });

  it('renders backend-provided edit locks', () => {
    service.getById.mockReturnValue(
      of(
        testCalendarEventDetails({
          canUpdate: false,
          canDelete: false,
          platforms: [testCalendarEventPlatform()],
        }),
      ),
    );
    createComponent(calendarEventId);

    expect(textContent(fixture.nativeElement)).toContain(
      'Delete platform publications before changing this event or deleting it.',
    );
    expect(startDateInput().disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
    expect(deleteButton().disabled).toBe(true);
  });

  it('applies refreshed root locks after publishing through the child state', () => {
    const published = testCalendarEventPlatform();
    service.getById.mockReturnValueOnce(of(testCalendarEventDetails())).mockReturnValueOnce(
      of(
        testCalendarEventDetails({
          canUpdate: false,
          canDelete: false,
          platforms: [published],
        }),
      ),
    );
    service.publishPlatform.mockReturnValue(of(published));
    createComponent(calendarEventId);

    platformPublishButton().click();
    fixture.detectChanges();

    expect(service.publishPlatform).toHaveBeenCalledWith(calendarEventId, 'platform-1');
    expect(service.getById).toHaveBeenCalledTimes(2);
    expect(startDateInput().disabled).toBe(true);
    expect(deleteButton().disabled).toBe(true);
  });

  it('recovers an eligible publication through the child state and refreshes details', () => {
    const recovering = testCalendarEventPlatform({
      status: 'Publishing',
      externalResourceId: null,
      publishedUtc: null,
      canPublish: false,
      canDeletePublication: false,
      canRecoverPublication: true,
    });
    const failed = testCalendarEventPlatform({
      status: 'Failed',
      externalResourceId: null,
      publishedUtc: null,
      canPublish: true,
      canDeletePublication: false,
      canRecoverPublication: false,
    });
    service.getById
      .mockReturnValueOnce(of(testCalendarEventDetails({ platforms: [recovering] })))
      .mockReturnValueOnce(of(testCalendarEventDetails({ platforms: [failed] })));
    service.recoverPlatformPublication.mockReturnValue(of(void 0));
    confirmation.confirm.mockReturnValue(of('recover'));
    createComponent(calendarEventId);

    fixture.nativeElement.querySelector('.platform-recover-publication-button button').click();
    fixture.detectChanges();

    expect(service.recoverPlatformPublication).toHaveBeenCalledWith(calendarEventId, 'platform-1');
    expect(service.getById).toHaveBeenCalledTimes(2);
    expect(notifications.showSuccess).toHaveBeenCalledWith('Publication attempt marked as failed.');
  });

  it('renders load failures without the form', () => {
    service.getById.mockReturnValue(throwError(() => new Error('network')));
    createComponent(calendarEventId);

    expect(textContent(fixture.nativeElement)).toContain('The calendar event could not be loaded.');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(backLink().getAttribute('href')).toBe('/calendar-events');
  });

  it('focuses save errors', async () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    service.update.mockReturnValue(throwError(() => new Error('network')));
    createComponent(calendarEventId);
    api().form.texts[0].value().value.set('Updated title');

    await submitForm();

    const alert = fixture.nativeElement.querySelector('app-alert[tabindex="-1"]');
    expect(textContent(alert)).toContain('The event could not be saved.');
    expect(document.activeElement).toBe(alert);
  });

  it('focuses delete errors', async () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    service.delete.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 502 })));
    createComponent(calendarEventId);

    deleteButton().click();
    await fixture.whenStable();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('app-alert[tabindex="-1"]');
    expect(textContent(alert)).toContain('The event could not be deleted.');
    expect(document.activeElement).toBe(alert);
    expect(navigations).toEqual([]);
  });

  it('deletes a confirmed draft and navigates to the list', () => {
    service.getById.mockReturnValue(of(testCalendarEventDetails()));
    service.delete.mockReturnValue(of(undefined));
    createComponent(calendarEventId);

    deleteButton().click();

    expect(service.delete).toHaveBeenCalledWith(calendarEventId);
    expect(notifications.showSuccess).toHaveBeenCalledWith('Calendar event deleted.');
    expect(navigations).toEqual(['/calendar-events']);
  });

  function createComponent(
    id: string | null = null,
    navigationState?: Record<string, unknown>,
  ): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideLuxonDateAdapter(testDateFormats),
        { provide: CalendarEventsService, useValue: service },
        { provide: EventTextFieldsService, useValue: eventTextFields },
        { provide: TemplatesService, useValue: { getTemplateTokenValues } },
        { provide: TempicsService, useValue: { configured: true, listTemplates, listParameters, createImage, getImageContent } },
        { provide: ConfirmationDialogService, useValue: confirmation },
        { provide: NotificationService, useValue: notifications },
        { provide: ActivatedRoute, useValue: routeWithId(id) },
      ],
    });

    const router = TestBed.inject(Router);
    if (navigationState !== undefined) {
      vi.spyOn(router, 'getCurrentNavigation').mockReturnValue({
        extras: { state: navigationState },
      } as ReturnType<Router['getCurrentNavigation']>);
    }
    router.navigateByUrl = ((url: string) => {
      navigations.push(url);
      return Promise.resolve(true);
    }) as Router['navigateByUrl'];

    fixture = TestBed.createComponent(CalendarEventDetails);
    fixture.detectChanges();
  }

  function api(): {
    model: WritableSignal<CalendarEventDetailsModel>;
    form: FieldTree<CalendarEventDetailsModel>;
  } {
    const component = fixture.componentInstance as unknown as {
      state: {
        draft: {
          model: WritableSignal<CalendarEventDetailsModel>;
          form: FieldTree<CalendarEventDetailsModel>;
        };
      };
    };
    return component.state.draft;
  }

  function fillValidForm(date = '2999-01-01'): void {
    api().model.set({
      start: { date, time: '10:00', timeZoneId: 'UTC' },
      texts: [
        {
          fieldKey: 'text1',
          label: 'Title',
          type: 'ShortText',
          maxLength: 50,
          value: 'English title',
        },
        {
          fieldKey: 'text2',
          label: 'Description',
          type: 'LongText',
          maxLength: 2500,
          value: 'English description',
        },
      ],
    });
  }

  async function submitForm(): Promise<void> {
    await submitFixtureForm(fixture);
  }

  function eventTextControls(): Array<HTMLInputElement | HTMLTextAreaElement> {
    return Array.from(
      fixture.nativeElement.querySelectorAll('app-input input, app-input textarea'),
    );
  }

  function appButtonHosts(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('app-button'));
  }

  function backLink(): HTMLAnchorElement {
    return fixture.nativeElement.querySelector('a.back-link');
  }

  function deleteButtonHost(): HTMLElement | null {
    return (
      appButtonHosts().find((host) => {
        const text = textContent(host);
        return text.includes('Delet') && !text.includes('thumbnail');
      }) ?? null
    );
  }

  function deleteButton(): HTMLButtonElement {
    return deleteButtonHost()!.querySelector('button')!;
  }

  function cancelButton(): HTMLButtonElement {
    return appButtonHosts()
      .find((host) => textContent(host).includes('Cancel'))!
      .querySelector('button')!;
  }

  function saveButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[type="submit"]');
  }

  function startDateInput(): HTMLInputElement {
    return fixture.nativeElement.querySelector('app-date input');
  }

  function platformPublishButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('.platform-publish-button button');
  }

  async function routeExitDecision(): Promise<boolean> {
    return resolveCanDeactivate(fixture.componentInstance.canDeactivateWithPendingChanges());
  }

  function routeWithId(id: string | null): ActivatedRoute {
    return {
      snapshot: { paramMap: convertToParamMap(id === null ? {} : { calendarEventId: id }) },
    } as ActivatedRoute;
  }
});
