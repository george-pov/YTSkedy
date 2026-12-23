import { DOCUMENT, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AccountInfo,
  AuthenticationResult,
  InteractionRequiredAuthError,
} from '@azure/msal-browser';
import { MsalService } from '@azure/msal-angular';

import { clearRecoveryFlag } from './auth-recovery';
import { trimToUndefined } from './trim-to-undefined';
import { UserIdentity } from './user-identity';

export type TempicsTokenMode = 'silent' | 'refresh' | 'popup';
export class TempicsSignInRequired extends Error {}

export abstract class AuthService {
  abstract isAuthenticated(): boolean;
  abstract signIn(returnUrl?: string): Promise<void>;
  abstract signOut(): Promise<void>;
  abstract acquireApiToken(scopes: string[]): Promise<string>;
  abstract acquireTempicsToken(scope: string, mode: TempicsTokenMode): Promise<string>;
  abstract getUserIdentity(): UserIdentity | null;
}

@Injectable()
export class MsalAuthService extends AuthService {
  private readonly msal = inject(MsalService);
  private readonly document = inject(DOCUMENT);

  isAuthenticated(): boolean {
    return this.msal.instance.getActiveAccount() !== null;
  }

  getUserIdentity(): UserIdentity | null {
    const account = this.msal.instance.getActiveAccount();
    if (account === null) {
      return null;
    }

    const claims = (account.idTokenClaims ?? {}) as Record<string, unknown>;
    return {
      name: claimString(claims, 'name') ?? trimToUndefined(account.name),
      givenName: claimString(claims, 'given_name'),
      familyName: claimString(claims, 'family_name'),
      email:
        claimString(claims, 'email') ??
        claimString(claims, 'preferred_username'),
    };
  }

  async signIn(returnUrl?: string): Promise<void> {
    await firstValueFrom(
      this.msal.loginRedirect({
        scopes: [],
        state: returnUrl,
      }),
    );
  }

  async signOut(): Promise<void> {
    // Drop the interceptor's one-shot recovery flag so a same-tab
    // sign-out / sign-in cycle does not suppress the next legitimate
    // 401-driven recovery.
    clearRecoveryFlag();
    await firstValueFrom(
      this.msal.logoutRedirect({
        account: this.msal.instance.getActiveAccount() ?? undefined,
      }),
    );
  }

  async acquireApiToken(scopes: string[]): Promise<string> {
    const account = this.requireActiveAccount();

    try {
      const result = await firstValueFrom(
        this.msal.acquireTokenSilent({ scopes, account }),
      );
      return this.extractAccessToken(result);
    } catch (error) {
      if (error instanceof InteractionRequiredAuthError) {
        // Fire the redirect, then suspend this promise indefinitely. The
        // browser is about to navigate away to Entra, so re-throwing here
        // would race the interceptor's catchError into firing a second
        // sign-in redirect in the same tick.
        await firstValueFrom(this.msal.acquireTokenRedirect({ scopes }));
        return new Promise<string>(() => {});
      }
      throw error;
    }
  }

  // Never redirect away from an event draft to sign in to the optional API.
  async acquireTempicsToken(scope: string, mode: TempicsTokenMode): Promise<string> {
    const account = this.requireActiveAccount();
    const result = await this.requestTempicsToken(account, scope, mode);

    this.ensureSameAccount(account, result);
    return this.extractAccessToken(result);
  }

  private requireActiveAccount(): AccountInfo {
    const account = this.msal.instance.getActiveAccount();
    if (!account) {
      throw new Error('No active account.');
    }

    return account;
  }

  private async requestTempicsToken(
    account: AccountInfo,
    scope: string,
    mode: TempicsTokenMode,
  ): Promise<AuthenticationResult> {
    const request = {
      account,
      scopes: [scope],
      redirectUri: new URL('tempics-redirect.html', this.document.baseURI).href,
    };

    try {
      if (mode === 'popup') {
        return await firstValueFrom(this.msal.acquireTokenPopup(request));
      }

      return await firstValueFrom(
        this.msal.acquireTokenSilent({ ...request, forceRefresh: mode === 'refresh' }),
      );
    } catch (error) {
      if (mode === 'popup' || error instanceof InteractionRequiredAuthError) {
        throw new TempicsSignInRequired();
      }
      throw error;
    }
  }

  private ensureSameAccount(account: AccountInfo, result: AuthenticationResult): void {
    const activeAccount = this.msal.instance.getActiveAccount();
    if (!sameAccount(account, result.account) || !sameAccount(account, activeAccount)) {
      throw new TempicsSignInRequired();
    }
  }

  private extractAccessToken(result: AuthenticationResult): string {
    if (result.accessToken.length === 0) {
      throw new Error('MSAL returned an empty access token.');
    }
    return result.accessToken;
  }
}

function sameAccount(expected: AccountInfo, actual: AccountInfo | null): boolean {
  return (
    actual?.homeAccountId === expected.homeAccountId &&
    actual.tenantId === expected.tenantId &&
    actual.localAccountId === expected.localAccountId
  );
}

function claimString(
  claims: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = claims[key];
  return typeof value === 'string' ? trimToUndefined(value) : undefined;
}
