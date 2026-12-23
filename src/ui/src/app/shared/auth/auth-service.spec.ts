import { TestBed } from '@angular/core/testing';
import { MsalService } from '@azure/msal-angular';
import { InteractionRequiredAuthError } from '@azure/msal-browser';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MsalAuthService, TempicsSignInRequired } from './auth-service';

describe('MsalAuthService', () => {
  const scope = 'api://tempics/Images.Render';
  const account = { homeAccountId: 'home', localAccountId: 'user', tenantId: 'tenant' };
  const result = { account, accessToken: 'tempics-token' };
  const getActiveAccount = vi.fn();
  const acquireTokenSilent = vi.fn();
  const acquireTokenPopup = vi.fn();
  let auth: MsalAuthService;

  beforeEach(() => {
    getActiveAccount.mockReset().mockReturnValue(account);
    acquireTokenSilent.mockReset().mockReturnValue(of(result));
    acquireTokenPopup.mockReset().mockReturnValue(of(result));
    TestBed.configureTestingModule({
      providers: [
        MsalAuthService,
        {
          provide: MsalService,
          useValue: { instance: { getActiveAccount }, acquireTokenSilent, acquireTokenPopup },
        },
      ],
    });
    auth = TestBed.inject(MsalAuthService);
  });

  it('requires an active account before requesting either API token', async () => {
    getActiveAccount.mockReturnValue(null);

    await expect(auth.acquireApiToken(['api://ytskedy/CalendarEvents.Read'])).rejects.toThrow(
      'No active account.',
    );
    await expect(auth.acquireTempicsToken(scope, 'popup')).rejects.toThrow('No active account.');
    expect(acquireTokenSilent).not.toHaveBeenCalled();
    expect(acquireTokenPopup).not.toHaveBeenCalled();
  });

  it('uses just the Tempics scope and the current account, refreshing only on request', async () => {
    await expect(auth.acquireTempicsToken(scope, 'silent')).resolves.toBe(result.accessToken);
    const request = {
      scopes: [scope],
      account,
      redirectUri: new URL('tempics-redirect.html', document.baseURI).href,
    };
    expect(acquireTokenSilent).toHaveBeenCalledWith({ ...request, forceRefresh: false });
    await auth.acquireTempicsToken(scope, 'refresh');
    expect(acquireTokenSilent).toHaveBeenLastCalledWith({ ...request, forceRefresh: true });
    expect(acquireTokenPopup).not.toHaveBeenCalled();
  });

  it('waits for a user action before opening the popup', async () => {
    acquireTokenSilent.mockReturnValue(throwError(() => new InteractionRequiredAuthError()));
    await expect(auth.acquireTempicsToken(scope, 'silent')).rejects.toBeInstanceOf(
      TempicsSignInRequired,
    );
    expect(acquireTokenPopup).not.toHaveBeenCalled();
    await expect(auth.acquireTempicsToken(scope, 'popup')).resolves.toBe(result.accessToken);
    expect(acquireTokenPopup).toHaveBeenCalledWith({
      scopes: [scope],
      account,
      redirectUri: new URL('tempics-redirect.html', document.baseURI).href,
    });
  });

  it('rejects a popup for a different account and handles cancellation', async () => {
    acquireTokenPopup.mockReturnValueOnce(
      of({ ...result, account: { ...account, localAccountId: 'other' } }),
    );
    await expect(auth.acquireTempicsToken(scope, 'popup')).rejects.toBeInstanceOf(
      TempicsSignInRequired,
    );
    acquireTokenPopup.mockReturnValueOnce(throwError(() => new Error('cancelled')));
    await expect(auth.acquireTempicsToken(scope, 'popup')).rejects.toBeInstanceOf(
      TempicsSignInRequired,
    );
  });

  it('discards tokens returned after sign-out or without a token value', async () => {
    getActiveAccount.mockReturnValueOnce(account).mockReturnValueOnce(null);
    await expect(auth.acquireTempicsToken(scope, 'silent')).rejects.toBeInstanceOf(
      TempicsSignInRequired,
    );
    acquireTokenSilent.mockReturnValueOnce(of({ ...result, accessToken: '' }));
    await expect(auth.acquireTempicsToken(scope, 'silent')).rejects.toThrow('empty access token');
  });
});
