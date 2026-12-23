import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { ThumbnailPreview } from './thumbnail-preview';

describe('ThumbnailPreview', () => {
  function create(src: string | null) {
    const fixture = TestBed.createComponent(ThumbnailPreview);
    fixture.componentRef.setInput('src', src);
    fixture.componentRef.setInput('fileName', 'poster.png');
    fixture.componentRef.setInput('sizeBytes', 123);
    fixture.detectChanges();
    return fixture;
  }

  it('shows stored metadata while waiting for the preview URL', () => {
    const fixture = create(null);
    fixture.componentRef.setInput('knownDimensions', { width: 1280, height: 720 });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('loading');
    expect(root.textContent).toContain('poster.png');
    expect(root.textContent).toContain('123 bytes');
    expect(root.textContent).toContain('1280 x 720');
    expect(fixture.componentInstance.ready()).toBe(false);
  });

  it('resets readiness, measured dimensions and display errors when the source changes', () => {
    const fixture = create('blob:first');
    const root: HTMLElement = fixture.nativeElement;
    const image = root.querySelector('img')!;
    Object.defineProperties(image, {
      naturalWidth: { value: 640 },
      naturalHeight: { value: 480 },
    });
    image.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(root.textContent).toContain('640 x 480');
    expect(fixture.componentInstance.ready()).toBe(true);

    fixture.componentRef.setInput('src', 'blob:broken');
    fixture.detectChanges();
    expect(fixture.componentInstance.ready()).toBe(false);
    expect(root.textContent).not.toContain('640 x 480');
    root.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(root.textContent).toContain('could not be displayed');
    expect(fixture.componentInstance.ready()).toBe(false);

    fixture.componentRef.setInput('src', 'blob:replacement');
    fixture.detectChanges();
    expect(root.textContent).not.toContain('could not be displayed');
    expect(root.querySelector('img')?.getAttribute('src')).toBe('blob:replacement');
    expect(fixture.componentInstance.ready()).toBe(false);
  });
});
