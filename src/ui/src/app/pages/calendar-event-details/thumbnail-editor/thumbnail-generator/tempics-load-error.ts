import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { TempicsSignInRequired } from 'src/app/shared/auth/auth-service';
import { Alert } from 'src/app/shared/components/alert/alert';
import { Button } from 'src/app/shared/components/button/button';

@Component({
  selector: 'app-tempics-load-error',
  imports: [Alert, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-alert variant="error">
      @if (signInRequired()) {
        Sign in to Tempics with your current YTSkedy account.
      } @else if (denied()) {
        This account does not have access to Tempics templates.
      } @else {
        <ng-content />
      }
    </app-alert>
    <app-button class="app-mt-2" variant="outlined" (click)="retry.emit(signInRequired())">
      {{ signInRequired() ? 'Sign in to Tempics' : 'Retry' }}
    </app-button>
  `,
})
export class TempicsLoadError {
  readonly error = input.required<unknown>();
  readonly retry = output<boolean>();

  protected readonly signInRequired = computed(() => this.error() instanceof TempicsSignInRequired);
  protected readonly denied = computed(() => {
    const error = this.error();
    return error instanceof HttpErrorResponse && error.status === 403;
  });
}
