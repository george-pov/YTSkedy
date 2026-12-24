import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TemplatesService } from 'src/app/shared/api/templates/templates-service';
import { TempicsService } from 'src/app/shared/api/tempics/tempics-service';
import { TempicsSignInRequired } from 'src/app/shared/auth/auth-service';
import { ThumbnailGenerator } from './thumbnail-generator';

describe('ThumbnailGenerator', () => {
  const createImage = vi.fn();
  const getImageContent = vi.fn();
  const listTemplates = vi.fn();
  const listParameters = vi.fn();
  const items = [
    { id: 'a', name: 'Weekly stream' },
    { id: 'b', name: 'Interview' },
  ];

  beforeEach(() => {
    createImage.mockReset();
    getImageContent.mockReset();
    listTemplates.mockReset();
    listParameters.mockReset().mockReturnValue(of([]));
  });

  function create(): ComponentFixture<ThumbnailGenerator> {
    TestBed.configureTestingModule({
      providers: [
        { provide: TemplatesService, useValue: { getTemplateTokenValues: vi.fn() } },
        {
          provide: TempicsService,
          useValue: {
            configured: true,
            listTemplates,
            listParameters,
            createImage,
            getImageContent,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ThumbnailGenerator);
    fixture.detectChanges();
    return fixture;
  }

  it('requests parameters only after selection and handles an empty list', async () => {
    listTemplates.mockReturnValue(of(items));
    const fixture = create();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    expect(await select.isEmpty()).toBe(true);
    expect(listParameters).not.toHaveBeenCalled();
    await select.open();
    const options = await select.getOptions();
    expect(await Promise.all(options.map((option) => option.getText()))).toEqual([
      'Weekly stream',
      'Interview',
    ]);
    await options[1].click();
    expect(await select.getValueText()).toBe('Interview');
    expect(listParameters).toHaveBeenCalledWith('b', false);
    expect(fixture.nativeElement.textContent).toContain('no parameters');
    expect(listTemplates).toHaveBeenCalledTimes(1);
  });

  it('renders text and image fields and clears their values when switching templates', async () => {
    listTemplates.mockReturnValue(of(items));
    listParameters.mockReturnValue(
      of([
        { name: 'Title', parameterType: 'text' },
        { name: 'Portrait', parameterType: 'image' },
      ]),
    );
    const fixture = create();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Weekly stream' });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Title');
    expect(root.textContent).toContain('Choose image for Portrait');
    const text = root.querySelector<HTMLInputElement>('app-input input')!;
    text.value = 'Episode one';
    text.dispatchEvent(new Event('input'));
    const picker = root.querySelector<HTMLInputElement>('input[type=file]')!;
    const file = new File(['image'], 'guest.png', { type: 'image/png' });
    Object.defineProperty(picker, 'files', { value: { item: () => file } });
    picker.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(root.textContent).toContain('guest.png');
    expect(root.querySelector<HTMLInputElement>('app-input input')?.value).toBe('Episode one');

    await select.clickOptions({ text: 'Interview' });
    expect(root.textContent).not.toContain('guest.png');
    expect(root.querySelector<HTMLInputElement>('app-input input')?.value).toBe('');
  });

  it('retries only the selected template after a sign-in prompt', async () => {
    listTemplates.mockReturnValue(of(items));
    listParameters.mockReturnValueOnce(throwError(() => new TempicsSignInRequired()));
    const fixture = create();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Interview' });
    fixture.nativeElement.querySelector('app-button button').click();
    await fixture.whenStable();
    expect(listParameters).toHaveBeenLastCalledWith('b', true);
    expect(listTemplates).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('no parameters');
  });

  it('rejects oversized image dimensions and sends the valid replacement', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi
        .fn()
        .mockResolvedValueOnce({ width: 2049, height: 100, close })
        .mockResolvedValueOnce({ width: 400, height: 300, close }),
    );
    try {
      listTemplates.mockReturnValue(of(items));
      listParameters.mockReturnValue(of([{ name: 'Portrait', parameterType: 'image' }]));
      createImage.mockReturnValue(throwError(() => new TempicsSignInRequired()));
      const fixture = create();
      const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
      await select.clickOptions({ text: 'Interview' });
      const root: HTMLElement = fixture.nativeElement;
      const choose = async (file: File) => {
        const picker = root.querySelector<HTMLInputElement>('input[type=file]')!;
        Object.defineProperty(picker, 'files', { configurable: true, value: { item: () => file } });
        picker.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      };
      await choose(new File(['image'], 'large.png', { type: 'image/png' }));
      expect(root.textContent).toContain('Choose an image up to 2048');
      const file = new File(['image'], 'guest.png', { type: 'image/png' });
      await choose(file);
      expect(close).toHaveBeenCalledTimes(2);
      const button = root.querySelector<HTMLButtonElement>('app-button.generate button')!;
      button.click();
      await fixture.whenStable();
      expect(createImage).toHaveBeenCalledWith('b', [{ name: 'Portrait', value: file }], false);
      expect(button.textContent).toContain('Sign in and generate');
      button.click();
      expect(createImage).toHaveBeenLastCalledWith('b', [{ name: 'Portrait', value: file }], true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('requires complete inputs, prevents duplicate renders and ignores a stale result', async () => {
    listTemplates.mockReturnValue(of(items));
    listParameters.mockReturnValue(of([{ name: 'Title', parameterType: 'text' }]));
    const pending = new Subject<{ id: string }>();
    createImage.mockReturnValue(pending);
    const fixture = create();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Interview' });
    const root: HTMLElement = fixture.nativeElement;
    const text = root.querySelector<HTMLInputElement>('app-input input')!;
    const setText = async (value: string) => {
      text.value = value;
      text.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    await setText('   ');
    expect(root.querySelector<HTMLButtonElement>('app-button button')?.disabled).toBe(true);
    await setText('Episode one');
    const button = root.querySelector<HTMLButtonElement>('app-button button')!;
    button.click();
    button.click();
    expect(createImage).toHaveBeenCalledTimes(1);
    expect(createImage).toHaveBeenCalledWith('b', [{ name: 'Title', value: 'Episode one' }], false);
    await setText('Episode two');
    pending.next({ id: 'old' });
    pending.complete();
    await fixture.whenStable();
    expect(getImageContent).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
  });

  it('retries only the preview read and clears it on template change', async () => {
    listTemplates.mockReturnValue(of(items));
    createImage.mockReturnValue(of({ id: 'image' }));
    getImageContent.mockReturnValue(throwError(() => new Error('private details')));
    const fixture = create();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Interview' });
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('app-button button')!.click();
    await fixture.whenStable();
    expect(root.textContent).not.toContain('private details');
    root.querySelector<HTMLButtonElement>('app-generated-preview button')!.click();
    await fixture.whenStable();
    expect(getImageContent).toHaveBeenCalledTimes(2);
    expect(createImage).toHaveBeenCalledTimes(1);
    await select.clickOptions({ text: 'Weekly stream' });
    expect(root.querySelector('app-generated-preview')).toBeNull();
  });

  it('respects disabled state and ignores a failed render after template selection changes', async () => {
    listTemplates.mockReturnValue(of(items));
    const pending = new Subject<{ id: string }>();
    createImage.mockReturnValue(pending);
    const fixture = create();
    fixture.componentRef.setInput('disabled', true);
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Weekly stream' });
    const root: HTMLElement = fixture.nativeElement;
    const button = root.querySelector<HTMLButtonElement>('app-button.generate button')!;
    expect(button.disabled).toBe(true);
    fixture.componentRef.setInput('disabled', false);
    await fixture.whenStable();
    button.click();
    await fixture.whenStable();
    expect(button.textContent).toContain('Generating...');
    await select.clickOptions({ text: 'Interview' });
    pending.error(new TempicsSignInRequired());
    await fixture.whenStable();
    expect(root.textContent).not.toContain('Sign in');
    expect(button.textContent).toContain('Generate thumbnail');
    expect(button.disabled).toBe(false);
  });

  it('shows a safe failure and waits for another click before generating again', async () => {
    listTemplates.mockReturnValue(of(items));
    createImage.mockReturnValue(throwError(() => new Error('private details')));
    const fixture = create();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Interview' });
    const root: HTMLElement = fixture.nativeElement;
    const button = root.querySelector<HTMLButtonElement>('app-button.generate button')!;
    button.click();
    await fixture.whenStable();
    expect(root.textContent).toContain('Generation could not be confirmed');
    expect(root.textContent).not.toContain('private details');
    expect(button.disabled).toBe(false);
    expect(createImage).toHaveBeenCalledTimes(1);
    button.click();
    expect(createImage).toHaveBeenLastCalledWith('b', [], false);
  });
});
