import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ImageParameter } from './image-parameter';

describe('ImageParameter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function create() {
    const value = signal<File | null>(null);
    const field = TestBed.runInInjectionContext(() => form(value));
    const fixture = TestBed.createComponent(ImageParameter);
    fixture.componentRef.setInput('field', field);
    fixture.componentRef.setInput('label', 'Portrait');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const picker = root.querySelector<HTMLInputElement>('input[type=file]')!;
    function choose(file: File) {
      Object.defineProperty(picker, 'files', { configurable: true, value: { item: () => file } });
      picker.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }
    return { fixture, root, value, choose };
  }

  it('validates pasted images before adding them to the parameter', async () => {
    const { fixture, root, value } = create();
    const file = new File(['image'], 'portrait.webp', { type: 'image/webp' });
    const decode = vi.fn().mockResolvedValue({ width: 120, height: 100, close: vi.fn() });
    vi.stubGlobal('createImageBitmap', decode);
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { files: [file] } });
    root.querySelector('app-image-picker')!.dispatchEvent(paste);
    await fixture.whenStable();
    expect(decode).toHaveBeenCalledWith(file);
    expect(value()).toBe(file);
  });

  it('clears the previous file immediately and ignores a late validation result', async () => {
    const { fixture, root, value, choose } = create();
    const bitmap = { width: 2048, height: 2048, close: vi.fn() };
    let finish!: (image: typeof bitmap) => void;
    const pending = new Promise<typeof bitmap>((resolve) => {
      finish = resolve;
    });
    vi.stubGlobal(
      'createImageBitmap',
      vi
        .fn()
        .mockResolvedValueOnce(bitmap)
        .mockReturnValueOnce(pending)
        .mockResolvedValueOnce(bitmap),
    );
    const first = new File(['first'], 'first.png', { type: 'image/png' });
    const last = new File(['last'], 'last.png', { type: 'image/png' });
    choose(first);
    await fixture.whenStable();
    expect(value()).toBe(first);

    choose(new File(['slow'], 'slow.png', { type: 'image/png' }));
    expect(value()).toBeNull();
    expect(root.textContent).toContain('Checking image...');
    choose(last);
    await fixture.whenStable();
    expect(value()).toBe(last);
    finish(bitmap);
    await vi.waitFor(() => expect(bitmap.close).toHaveBeenCalledTimes(3));
    await fixture.whenStable();
    expect(value()).toBe(last);
    expect(root.textContent).toContain('last.png');
  });

  it('keeps invalid files out of the form and skips decoding unsupported and empty files', async () => {
    const decode = vi.fn().mockRejectedValue(new Error('decoder details'));
    vi.stubGlobal('createImageBitmap', decode);
    const { fixture, root, value, choose } = create();
    choose(new File(['gif'], 'invalid.gif', { type: 'image/gif' }));
    await fixture.whenStable();
    expect(root.textContent).toContain('Choose a JPEG');
    choose(new File([], 'empty.png', { type: 'image/png' }));
    await fixture.whenStable();
    expect(root.textContent).toContain('non-empty image');
    expect(decode).not.toHaveBeenCalled();
    choose(new File(['bad'], 'broken.png', { type: 'image/png' }));
    await fixture.whenStable();
    expect(root.textContent).toContain('could not be read');
    expect(root.textContent).not.toContain('decoder details');
    expect(value()).toBeNull();
  });
});
