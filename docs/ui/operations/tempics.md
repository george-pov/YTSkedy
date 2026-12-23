# Connect the thumbnail template picker to Tempics

The Generate tab lists templates belonging to the signed-in user. This
integration needs the YTSkedy browser app and the Tempics API in the same
Microsoft Entra External ID tenant. Repeat setup for each environment using
the matching registrations, URLs and scope.

**Review permission breadth first.** The current Tempics API requires
`Images.Render` even for listing templates. That delegated permission also
authorizes other operations on the user's resources, including deletion.
The generator reads templates, parameters and PNGs and creates images.
If you require read-only delegated
access, leave this integration disabled until Tempics enforces a narrower
scope. Creating a new scope in Entra alone will not change its authorization.

## 1. Identify the two registrations

In the [Entra admin center](https://entra.microsoft.com/), switch to the
External ID tenant used by the two apps. Open **Entra ID > App registrations >
All applications**. Match by Application (client) ID to avoid confusing the
frontend, API and deployment identities.

| Registration | Where to find its client ID | Action |
| --- | --- | --- |
| Tempics API | Tempics Function App setting `Auth__ClientId` | Verify the exposed scope and token version |
| YTSkedy SPA | YTSkedy runtime config `auth.clientId` | Add delegated permission, admin consent and callback |
| YTSkedy API and Tempics SPA | Existing registrations | No changes |

## 2. Verify the Tempics API

1. Open **Expose an API**. Copy the full enabled `Images.Render` scope URI.
   The URI combines the registered Application ID URI with `/Images.Render`.
   If the Tempics UI works, its `auth.apiScopes` should contain the same URI.
   Preserve the registered prefix, even if it differs from the default GUID.
2. Under **Manifest**, verify that `api.requestedAccessTokenVersion` is `2`.
   Tempics validates the API audience, tenant, issuer, v2 token version and
   user object ID. Leave existing validation intact.
3. If the scope is absent, first confirm the correct API registration. For a
   new API, set the Application ID URI and expose an enabled delegated scope
   named `Images.Render` with admin consent. Describe its full access in the
   consent text. No separate template-list permission exists today.

Microsoft documents [exposing a scope](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-configure-app-expose-web-apis)
and [access token versions](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens).

## 3. Configure the YTSkedy SPA

1. Open **API permissions > Add a permission > My APIs** and choose the
   Tempics API. If it is missing, check the tenant, API ownership and exposed
   scope. Search **APIs my organization uses** by the API client ID if needed.
2. Select **Delegated permissions > Images.Render > Add permissions**.
   Retain the existing calendar permissions.
3. Review the full configured permission list before granting consent.
   An authorized administrator selects **Grant admin consent for the tenant**,
   confirms and refreshes the page. Verify the Tempics permission shows
   **Granted**. Customer accounts in External ID cannot grant this consent.
4. Under **Authentication > Redirect URI configuration**, add a URI on the
   **Single-page application** platform. For local development add
   `http://localhost:4200/tempics-redirect.html`. For a hosted UI use its
   actual base URL followed by `tempics-redirect.html`, including any base
   path. Save. Preserve the existing sign-in and sign-out URIs.
5. Keep the current YTSkedy user flow, public client authorization code flow
   with PKCE, client ID and authority. No new secret, implicit grant, Graph
   permission or application permission is needed. If user assignment is
   required, verify access for the intended account under Enterprise applications.

References include [delegated API permissions](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-configure-app-access-web-apis),
[External ID admin consent](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app#grant-admin-consent-external-tenants-only),
[redirect URIs](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-redirect-uri)
and the [MSAL redirect bridge](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge).

## 4. Configure the browser and Tempics host

Add the following top-level object beside `api` and `auth` in
`src/ui/public/config/app-config.json`. Use the actual scope from step 2.
This example assumes the registered Application ID URI is `api://tempics-api`.

```json
{
  "tempics": {
    "apiBaseUrl": "http://localhost:7159/api",
    "renderScope": "api://tempics-api/Images.Render"
  }
}
```

For hosted environments update the matching GitHub Environment variable
`UI_APP_CONFIG_JSON` and deploy the UI. Use the Tempics API HTTPS URL including
`/api`, on a separate origin from YTSkedy's API. HTTP is accepted only on
loopback. The scope must address Tempics, separate from the calendar scopes.
Never put tokens or credentials in runtime config.

In the Azure portal open the **Tempics Function App > API > CORS**. Add the
exact YTSkedy browser origin, including port when applicable, without a path
or trailing slash. Preserve the Tempics UI origin. For local development run
`func start --port 7159 --cors http://localhost:4200` from Tempics
`src/api/TP.Host`. Check that the browser's Authorization preflight succeeds.
See [Azure Functions CORS](https://learn.microsoft.com/en-us/azure/azure-functions/functions-how-to-use-azure-function-app-settings#enable-cross-origin-resource-sharing).

Restart an existing Angular development server after the build configuration
changes. Run `npm start` from YTSkedy `src/ui`. The callback HTML and script
must both return 200 at the UI base URL. Serve the HTML directly without
an SPA fallback, redirects or a Cross-Origin-Opener-Policy header.

## 5. Verify and troubleshoot

1. Sign in to YTSkedy with a user who owns templates in Tempics. Open a
   calendar event. No Tempics request should occur on Upload image.
2. Open **Thumbnail > Generate**. MSAL requests only the Tempics scope for
   the active account. It reuses a valid Tempics token when available.
   If prompted, choose **Sign in to Tempics** and use the same account.
3. Verify a 200 response for `GET /api/templates` on the Tempics origin.
   Compare the names with the same user's Tempics library. A successful
   empty result means no templates for this identity and environment.
4. Select a template. Verify that `GET /api/templates/{templateId}/parameters`
   returns 200 and each parameter has a text field or image picker. Switching
   templates clears the previous values. Selection alone sends no image data.
   With authorized test inputs, choose **Generate thumbnail**. Expect one
   `POST /api/images` and a `GET /api/images/{id}/content` preview. The PNG
   remains in Tempics even if discarded. If the POST outcome is unclear,
   check the Tempics image library before generating again.
5. Check that the event remains editable if the popup is canceled or the API
   is unavailable. Never share tokens, request headers or authentication URLs.

| Symptom | Check |
| --- | --- |
| Tempics is not configured | Verify the served config, distinct origins and full scope URI. |
| AADSTS65001 or consent prompt fails | Verify the delegated grant on the YTSkedy SPA and tenant admin consent. |
| AADSTS50011 or popup timeout | Check the exact SPA callback URI, browser popup settings, HTML and script responses and callback headers. |
| CORS error | Check the Tempics host's allowed origin and OPTIONS responses for GET and POST with Authorization. |
| Repeated 401 | After one forced refresh, check Tempics audience, issuer, tenant and v2 token settings without logging credentials. |
| 403 | Verify the Tempics grant and exact Images.Render scope. The YTSkedy operator role is separate. |

To disable discovery, remove the optional object from the active configuration
and reload. To retire access, also revoke the dedicated grant and remove only
the callback and CORS entries no longer needed by any app.
