import { TestBed } from '@angular/core/testing';
import {
  EnvironmentInjector,
  runInInjectionContext,
} from '@angular/core';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
} from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from './auth-service';
import { authenticatedGuard } from './authenticated-guard';
import { FakeAuthService } from './fake-auth-service';

function runGuard(targetUrl: string): boolean {
  const route = {} as ActivatedRouteSnapshot;
  const state = { url: targetUrl } as RouterStateSnapshot;
  const injector = TestBed.inject(EnvironmentInjector);

  return runInInjectionContext(
    injector,
    () => authenticatedGuard(route, state) as boolean,
  );
}

describe('authenticatedGuard', () => {
  let fake: FakeAuthService;

  function configure(authenticated: boolean) {
    fake = new FakeAuthService({ authenticated });
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: fake }],
    });
  }

  beforeEach(() => {
    fake = new FakeAuthService();
  });

  it('allows authenticated users to activate the route', () => {
    configure(true);

    const allowed = runGuard('/calendar-events');

    expect(allowed).toBe(true);
    expect(fake.signInCalls).toEqual([]);
  });

  it('blocks unauthenticated users and triggers sign-in with the requested URL', () => {
    configure(false);

    const allowed = runGuard('/calendar-events');

    expect(allowed).toBe(false);
    expect(fake.signInCalls).toEqual(['/calendar-events']);
  });
});
