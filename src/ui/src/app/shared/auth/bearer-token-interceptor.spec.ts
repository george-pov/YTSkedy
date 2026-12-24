import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TempicsService } from 'src/app/shared/api/tempics/tempics-service';
import { APP_CONFIG } from 'src/app/shared/config/app-config';
import { testAppConfig } from 'src/app/shared/config/testing/app-config.fixture';

import { AuthService } from './auth-service';
import { bearerTokenInterceptor } from './bearer-token-interceptor';
import { FakeAuthService } from './fake-auth-service';

const tempics = {
  apiBaseUrl: 'https://images.example.test/api/',
  renderScope: 'api://tempics/Images.Render',
};
const tempicsUrl = tempics.apiBaseUrl + 'templates';
const appConfig = testAppConfig({ tempics });

const calendarEventsUrl =
  'https://api.example.test/api/calendar-events?year=2026&month=6';
const templatesUrl = 'https://api.example.test/api/templates';
const templateTokensUrl = 'https://api.example.test/api/template-tokens';
const unprotectedUrl = 'https://other.example.test/api/calendar-events';

class StubRouter {
  url = '/calendar-events';
}

describe('bearerTokenInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let auth: FakeAuthService;
  let router: StubRouter;

  beforeEach(() => {
    sessionStorage.clear();
    auth = new FakeAuthService({
      authenticated: true,
      apiToken: 'access-token-123',
    });
    router = new StubRouter();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([bearerTokenInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: appConfig },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
      ],
    });

    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      controller.verify();
    } finally {
      sessionStorage.clear();
      TestBed.resetTestingModule();
    }
  });

  // `acquireApiToken` resolves in a microtask, so the HTTP request is not
  // dispatched until at least one Promise tick has flushed. Drain microtasks
  // here before asserting against the testing controller.
  async function flushMicrotasks(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
  }

  it('loads the Tempics list with a separate token and retries a rejected token once', async () => {
    const result = firstValueFrom(TestBed.inject(TempicsService).listTemplates());
    await flushMicrotasks();
    const initial = controller.expectOne({ method: 'GET', url: tempicsUrl });
    expect(initial.request.headers.get('Authorization')).toBe('Bearer fake-tempics-silent');
    initial.flush(null, { status: 401, statusText: 'Unauthorized' });
    await flushMicrotasks();
    const retry = controller.expectOne(tempicsUrl);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer fake-tempics-refresh');
    const items = [{ id: 'one', name: 'Stream' }];
    retry.flush({ items });
    await expect(result).resolves.toEqual(items);
    expect(auth.tempicsTokenCalls).toEqual([
      { scope: tempics.renderScope, mode: 'silent' },
      { scope: tempics.renderScope, mode: 'refresh' },
    ]);
    expect(auth.acquireApiTokenCalls).toEqual([]);
    expect(auth.signInCalls).toEqual([]);
  });

  it('uses the Tempics token for the selected template parameter list', async () => {
    const id = 'ca8cf5aa-1083-4ca1-93ec-13d24f9233b4';
    const result = firstValueFrom(TestBed.inject(TempicsService).listParameters(id));
    await flushMicrotasks();
    const request = controller.expectOne({ method: 'GET', url: `${tempicsUrl}/${id}/parameters` });
    expect(request.request.headers.get('Authorization')).toBe('Bearer fake-tempics-silent');
    const items = [{ name: 'Title', parameterType: 'text' }];
    request.flush({ items });
    await expect(result).resolves.toEqual(items);
    expect(auth.acquireApiTokenCalls).toEqual([]);
  });

  it('sends exact multipart values and never retries generation on a 401', async () => {
    const file = new File(['image'], 'guest.png', { type: 'image/png' });
    const result = firstValueFrom(
      TestBed.inject(TempicsService).createImage('t1', [
        { name: 'Title', value: 'Weekly stream' },
        { name: 'Portrait', value: file },
      ]),
    );
    await flushMicrotasks();
    const request = controller.expectOne({ method: 'POST', url: tempics.apiBaseUrl + 'images' });
    expect(request.request.headers.get('Authorization')).toBe('Bearer fake-tempics-silent');
    const body: FormData = request.request.body;
    expect(body.get('templateId')).toBe('t1');
    expect(body.get('text')).toBe('{"Title":"Weekly stream"}');
    expect(body.get('Portrait')).toBe(file);
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(auth.tempicsTokenCalls).toHaveLength(1);
    expect(auth.signInCalls).toEqual([]);
  });

  it('downloads the generated PNG with the Tempics token', async () => {
    const id = 'ca8cf5aa-1083-4ca1-93ec-13d24f9233b4';
    const result = firstValueFrom(TestBed.inject(TempicsService).getImageContent(id));
    await flushMicrotasks();
    const request = controller.expectOne({
      method: 'GET',
      url: tempics.apiBaseUrl + 'images/' + id + '/content',
    });
    expect(request.request.headers.get('Authorization')).toBe('Bearer fake-tempics-silent');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['png'], { type: 'image/png' }));
    await expect(result).resolves.toMatchObject({ name: id + '.png', type: 'image/png', size: 3 });
  });

  it('surfaces a second Tempics 401 without a YTSkedy sign-in or another retry', async () => {
    const result = firstValueFrom(http.get(tempicsUrl));
    for (let attempt = 0; attempt < 2; attempt++) {
      await flushMicrotasks();
      controller.expectOne(tempicsUrl).flush(null, { status: 401, statusText: 'Unauthorized' });
    }
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(auth.signInCalls).toEqual([]);
    expect(sessionStorage.getItem('ytskedy.auth.recoveryInProgress')).toBeNull();
  });

  it('uses the popup only for an explicit request and never retries a 403', async () => {
    const result = firstValueFrom(TestBed.inject(TempicsService).listTemplates(true));
    await flushMicrotasks();
    const request = controller.expectOne(tempicsUrl);
    expect(request.request.headers.get('Authorization')).toBe('Bearer fake-tempics-popup');
    request.flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(result).rejects.toMatchObject({ status: 403 });
    expect(auth.tempicsTokenCalls).toHaveLength(1);
    expect(auth.signInCalls).toEqual([]);
  });

  it('does not send the Tempics token to other hosts, paths or methods', () => {
    for (const url of [
      tempics.apiBaseUrl + 'images',
      tempics.apiBaseUrl + 'images/other/content',
      tempics.apiBaseUrl + 'images/ca8cf5aa-1083-4ca1-93ec-13d24f9233b4/content?extra=true',
      tempicsUrl + '/other',
      tempicsUrl + '/other/parameters',
      tempicsUrl + '/ca8cf5aa-1083-4ca1-93ec-13d24f9233b4/parameters/Title',
      tempicsUrl.replace('.test/', '.test.other/'),
    ]) {
      http.get(url).subscribe();
      const request = controller.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    }
    http.post(tempicsUrl, {}).subscribe();
    const post = controller.expectOne(tempicsUrl);
    expect(post.request.headers.has('Authorization')).toBe(false);
    post.flush({});
    expect(auth.tempicsTokenCalls).toEqual([]);
  });

  it('attaches a bearer token to protected calendar events requests', async () => {
    http.get(calendarEventsUrl).subscribe();
    await flushMicrotasks();

    const request = controller.expectOne(calendarEventsUrl);

    expect(request.request.headers.get('Authorization')).toBe(
      'Bearer access-token-123',
    );
    expect(auth.acquireApiTokenCalls).toEqual([
      [
        appConfig.auth.calendarEventsReadScope,
        appConfig.auth.calendarEventsWriteScope,
      ],
    ]);

    request.flush([]);
  });

  it('attaches a bearer token to protected templates requests', async () => {
    http.get(templatesUrl).subscribe();
    await flushMicrotasks();

    const request = controller.expectOne(templatesUrl);

    expect(request.request.headers.get('Authorization')).toBe(
      'Bearer access-token-123',
    );
    expect(auth.acquireApiTokenCalls).toEqual([
      [
        appConfig.auth.calendarEventsReadScope,
        appConfig.auth.calendarEventsWriteScope,
      ],
    ]);

    request.flush({ templates: [] });
  });

  it.each([['GET', templateTokensUrl], ['POST', `${templateTokensUrl}/values`]])(
    'attaches a bearer token to %s %s',
    async (method, url) => {
      http.request(method, url).subscribe();
      await flushMicrotasks();

      const request = controller.expectOne(url);
      expect(request.request.headers.get('Authorization')).toBe('Bearer access-token-123');
      request.flush({ tokens: [] });
    },
  );

  it('leaves unprotected requests untouched and does not call the auth service', () => {
    http.get(unprotectedUrl).subscribe();

    const request = controller.expectOne(unprotectedUrl);

    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(auth.acquireApiTokenCalls).toEqual([]);

    request.flush({});
  });

  it('triggers interactive sign-in once on 401 and propagates the error', async () => {
    router.url = '/calendar-events';

    const errorPromise = new Promise<HttpErrorResponse>((resolve) => {
      http.get(calendarEventsUrl).subscribe({
        next: () => resolve(new HttpErrorResponse({ status: 0 })),
        error: (err: HttpErrorResponse) => resolve(err),
      });
    });

    await flushMicrotasks();
    controller
      .expectOne(calendarEventsUrl)
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    const error = await errorPromise;

    expect(error.status).toBe(401);
    expect(auth.signInCalls).toEqual(['/calendar-events']);
    expect(sessionStorage.getItem('ytskedy.auth.recoveryInProgress')).toBe(
      'true',
    );
  });

  it('skips sign-in on a second 401 before any successful response (loop guard)', async () => {
    await respondWith401();
    expect(auth.signInCalls).toHaveLength(1);

    await respondWith401();
    expect(auth.signInCalls).toHaveLength(1);
  });

  it('clears the recovery flag on a successful protected response so a later 401 can retry', async () => {
    sessionStorage.setItem('ytskedy.auth.recoveryInProgress', 'true');

    await respondWithOk();

    expect(
      sessionStorage.getItem('ytskedy.auth.recoveryInProgress'),
    ).toBeNull();

    await respondWith401();

    expect(auth.signInCalls).toEqual(['/calendar-events']);
  });

  it('does not trigger sign-in on 403 and propagates the error', async () => {
    const errorPromise = new Promise<HttpErrorResponse>((resolve) => {
      http.get(calendarEventsUrl).subscribe({
        next: () => resolve(new HttpErrorResponse({ status: 0 })),
        error: (err: HttpErrorResponse) => resolve(err),
      });
    });

    await flushMicrotasks();
    controller
      .expectOne(calendarEventsUrl)
      .flush(null, { status: 403, statusText: 'Forbidden' });

    const error = await errorPromise;

    expect(error.status).toBe(403);
    expect(auth.signInCalls).toEqual([]);
    expect(
      sessionStorage.getItem('ytskedy.auth.recoveryInProgress'),
    ).toBeNull();
  });

  it('propagates token acquisition errors without making the HTTP request', async () => {
    auth.apiTokenError = new Error('silent token failed');

    const resultPromise = new Promise<unknown>((resolve) => {
      http.get(calendarEventsUrl).subscribe({
        next: () => resolve('next'),
        error: (err: unknown) => resolve(err),
      });
    });

    await flushMicrotasks();
    const result = await resultPromise;

    expect(result).toBeInstanceOf(Error);
    expect((result as Error).message).toBe('silent token failed');
    controller.expectNone(calendarEventsUrl);
  });

  async function respondWith401(): Promise<void> {
    await new Promise<void>((resolve) => {
      http.get(calendarEventsUrl).subscribe({
        next: () => resolve(),
        error: () => resolve(),
      });

      // Schedule the flush after the token-acquisition microtask resolves.
      void flushMicrotasks().then(() => {
        controller
          .expectOne(calendarEventsUrl)
          .flush(null, { status: 401, statusText: 'Unauthorized' });
      });
    });
  }

  async function respondWithOk(): Promise<void> {
    await new Promise<void>((resolve) => {
      http.get(calendarEventsUrl).subscribe({
        next: () => resolve(),
        error: () => resolve(),
      });

      void flushMicrotasks().then(() => {
        controller.expectOne(calendarEventsUrl).flush([]);
      });
    });
  }
});
