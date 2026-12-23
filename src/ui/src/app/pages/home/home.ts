import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { AuthService } from 'src/app/shared/auth/auth-service';
import { Button } from 'src/app/shared/components/button/button';

@Component({
  selector: 'app-home',
  imports: [Button],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  private readonly auth = inject(AuthService);

  protected async signIn(): Promise<void> {
    await this.auth.signIn('/calendar-events');
  }
}
