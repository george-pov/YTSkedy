import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { TemplatesService } from 'src/app/shared/api/templates/templates-service';
import { TempicsService } from 'src/app/shared/api/tempics/tempics-service';
import { TempicsSignInRequired } from 'src/app/shared/auth/auth-service';
import { TemplateParameters } from './template-parameters';

describe('TemplateParameters', () => {
  const getTemplateTokenValues = vi.fn().mockReturnValue(of({}));

  function create(listParameters: ReturnType<typeof vi.fn>, date = '') {
    TestBed.configureTestingModule({
      providers: [
        { provide: TempicsService, useValue: { listParameters } },
        { provide: TemplatesService, useValue: { getTemplateTokenValues } },
      ],
    });
    const fixture = TestBed.createComponent(TemplateParameters);
    fixture.componentRef.setInput('templateId', 'weekly');
    fixture.componentRef.setInput('eventDraft', {
      start: { date },
      texts: [{ fieldKey: 'text1', value: 'Event invitation' }],
    });
    fixture.detectChanges();
    return fixture;
  }

  it('requests text values even without a date', async () => {
    getTemplateTokenValues.mockReturnValueOnce(of({ text1: 'Resolved invitation' }));
    const fixture = create(vi.fn().mockReturnValue(of([{ name: 'text1', parameterType: 'text' }])));
    await fixture.whenStable();
    expect(getTemplateTokenValues).toHaveBeenCalledWith({
      start: { date: null },
      texts: [{ fieldKey: 'text1', value: 'Event invitation' }],
    });
    expect(fixture.nativeElement.querySelector('input').value).toBe('Resolved invitation');
  });

  it('keeps manual entry available if token lookup fails', async () => {
    getTemplateTokenValues.mockReturnValueOnce(throwError(() => new Error('unavailable')));
    const listParameters = vi.fn().mockReturnValue(of([
      { name: 'text1', parameterType: 'text' },
      { name: 'longDateEn', parameterType: 'text' },
    ]));
    const fixture = create(listParameters, '2026-06-05');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(Array.from(root.querySelectorAll('input'), (input) => input.value))
      .toEqual(['', '']);
  });

  it('cancels pending requests on template change and destruction', () => {
    const first = new Subject();
    const second = new Subject();
    const listParameters = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    const fixture = create(listParameters);
    expect(first.observed).toBe(true);
    fixture.componentRef.setInput('templateId', 'interview');
    fixture.detectChanges();
    expect(first.observed).toBe(false);
    expect(second.observed).toBe(true);
    expect(fixture.nativeElement.querySelector('app-progress-bar')).toBeTruthy();
    fixture.destroy();
    expect(second.observed).toBe(false);
  });

  it('limits interactive sign-in to the requested retry', async () => {
    const listParameters = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new TempicsSignInRequired()))
      .mockReturnValue(of([]));
    const fixture = create(listParameters);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    fixture.componentRef.setInput('templateId', 'interview');
    await fixture.whenStable();
    expect(listParameters.mock.calls).toEqual([
      ['weekly', false],
      ['weekly', true],
      ['interview', false],
    ]);
  });

  it('retries a parameter failure without requesting interactive sign-in', async () => {
    const listParameters = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('private details')))
      .mockReturnValueOnce(of([]));
    const fixture = create(listParameters);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Could not load template parameters.');
    expect(root.textContent).not.toContain('private details');
    root.querySelector('button')!.click();
    await fixture.whenStable();
    expect(listParameters.mock.calls).toEqual([
      ['weekly', false],
      ['weekly', false],
    ]);
    expect(root.textContent).toContain('no parameters');
  });

  it('clears the sign-in prompt when the template changes', async () => {
    const listParameters = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new TempicsSignInRequired()))
      .mockReturnValueOnce(of([{ name: 'Title', parameterType: 'text' }]));
    const fixture = create(listParameters);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Sign in to Tempics');
    fixture.componentRef.setInput('templateId', 'interview');
    await fixture.whenStable();
    expect(listParameters).toHaveBeenLastCalledWith('interview', false);
    expect(root.textContent).not.toContain('Sign in to Tempics');
    expect(root.textContent).toContain('Title');
    expect(root.textContent).toContain('1000');
  });
});
