import { AuthService, TempicsTokenMode } from './auth-service';
import { UserIdentity } from './user-identity';

export interface FakeAuthServiceState {
  authenticated?: boolean;
  apiToken?: string;
  apiTokenError?: Error;
  identity?: UserIdentity | null;
}

export class FakeAuthService extends AuthService {
  authenticated: boolean;
  apiToken: string;
  apiTokenError?: Error;
  identity: UserIdentity | null;

  signInCalls: string[] = [];
  signOutCalls = 0;
  acquireApiTokenCalls: string[][] = [];
  tempicsTokenCalls: { scope: string; mode: TempicsTokenMode }[] = [];

  constructor(state: FakeAuthServiceState = {}) {
    super();
    this.authenticated = state.authenticated ?? false;
    this.apiToken = state.apiToken ?? 'fake-access-token';
    this.apiTokenError = state.apiTokenError;
    this.identity =
      state.identity === undefined ? { name: 'Jane Doe' } : state.identity;
  }

  isAuthenticated(): boolean {
    return this.authenticated;
  }

  getUserIdentity(): UserIdentity | null {
    return this.identity;
  }

  async signIn(returnUrl?: string): Promise<void> {
    this.signInCalls.push(returnUrl ?? '');
    this.authenticated = true;
  }

  async signOut(): Promise<void> {
    this.signOutCalls += 1;
    this.authenticated = false;
  }

  async acquireTempicsToken(scope: string, mode: TempicsTokenMode): Promise<string> {
    this.tempicsTokenCalls.push({ scope, mode });
    return 'fake-tempics-' + mode;
  }

  async acquireApiToken(scopes: string[]): Promise<string> {
    this.acquireApiTokenCalls.push([...scopes]);
    if (this.apiTokenError !== undefined) {
      throw this.apiTokenError;
    }
    return this.apiToken;
  }
}
