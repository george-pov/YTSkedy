import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TempicsService, TempicsTemplate } from 'src/app/shared/api/tempics/tempics-service';
import { TempicsSignInRequired } from 'src/app/shared/auth/auth-service';
import { TemplatePicker } from './template-picker';

describe('TemplatePicker', () => {
  const listTemplates = vi.fn();
  const items = [{ id: 'a', name: 'Weekly stream' }];

  beforeEach(() => {
    listTemplates.mockReset();
  });

  function create(configured = true) {
    TestBed.configureTestingModule({
      providers: [{ provide: TempicsService, useValue: { configured, listTemplates } }],
    });
    const fixture = TestBed.createComponent(TemplatePicker);
    fixture.detectChanges();
    return fixture;
  }

  it('offers interactive sign-in only after silent authentication needs it', async () => {
    listTemplates
      .mockReturnValueOnce(throwError(() => new TempicsSignInRequired()))
      .mockReturnValueOnce(of([]));
    const fixture = create();
    await fixture.whenStable();
    expect(listTemplates).toHaveBeenCalledWith(false);
    const button = fixture.nativeElement.querySelector('button');
    expect(button.textContent).toContain('Sign in to Tempics');
    button.click();
    await fixture.whenStable();
    expect(listTemplates).toHaveBeenLastCalledWith(true);
    expect(fixture.nativeElement.textContent).toContain('no templates');
  });

  it('shows a safe access error and retries without opening a popup', async () => {
    listTemplates
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })))
      .mockReturnValueOnce(of(items));
    const fixture = create();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('does not have access');
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    expect(listTemplates).toHaveBeenLastCalledWith(false);
    expect(fixture.nativeElement.querySelector('app-select')).toBeTruthy();
  });

  it('cancels a pending read when the tab is destroyed', () => {
    const pending = new Subject<TempicsTemplate[]>();
    listTemplates.mockReturnValue(pending);
    const fixture = create();
    expect(fixture.nativeElement.querySelector('app-progress-bar')).toBeTruthy();
    expect(pending.observed).toBe(true);
    fixture.destroy();
    expect(pending.observed).toBe(false);
  });

  it('makes no request without configuration', async () => {
    const fixture = create(false);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('not configured');
    expect(listTemplates).not.toHaveBeenCalled();
  });
});
