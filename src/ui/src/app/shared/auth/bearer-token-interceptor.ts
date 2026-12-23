import {
  HttpErrorResponse,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';

import { isTempicsRequest, tempicsPopup } from 'src/app/shared/api/tempics/tempics-endpoint';
import { APP_CONFIG } from 'src/app/shared/config/app-config';

import { AuthService, TempicsTokenMode } from './auth-service';
import {
  clearRecoveryFlag,
  hasRecoveryFlag,
  setRecoveryFlag,
} from './auth-recovery';
import { getRequiredScopes } from './protected-resources';

export const bearerTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const config = inject(APP_CONFIG);
  const auth = inject(AuthService);
  const router = inject(Router);

  if (
    config.tempics &&
    isTempicsRequest(req.method, req.urlWithParams, config.tempics)
  ) {
    return requestTempics(req, next, auth, config.tempics.renderScope);
  }

  const scopes = getRequiredScopes(req.url, config.api, config.auth);
  if (scopes === null) {
    return next(req);
  }

  return from(auth.acquireApiToken(scopes)).pipe(
    switchMap((token) =>
      next(
        req.clone({
          setHeaders: { Authorization: `Bearer ${token}` },
        }),
      ),
    ),
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) {
          clearRecoveryFlag();
        }
      },
    }),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        if (!hasRecoveryFlag()) {
          setRecoveryFlag();
          // Fire-and-forget: signIn triggers a full-page redirect to Entra,
          // so there is nothing useful to await inside an HTTP pipeline.
          void auth.signIn(router.url);
        }
      }
      return throwError(() => error);
    }),
  );
};

function requestTempics(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  auth: AuthService,
  scope: string,
) {
  const send = (mode: TempicsTokenMode) =>
    from(auth.acquireTempicsToken(scope, mode)).pipe(
      switchMap((token) => next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }))),
    );

  // Retry this read once with a fresh Tempics token. Leave YTSkedy recovery untouched.
  return send(req.context.get(tempicsPopup) ? 'popup' : 'silent').pipe(
    catchError((error: unknown) =>
      req.method === 'GET' && error instanceof HttpErrorResponse && error.status === 401
        ? send('refresh')
        : throwError(() => error),
    ),
  );
}
