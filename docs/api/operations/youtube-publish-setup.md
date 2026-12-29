# YouTube Publish Setup

One-time setup to let the API publish calendar events as scheduled YouTube live
broadcasts. The result is three values for one channel: a Google OAuth client
ID, client secret, and refresh token. Enter those values into a YouTube
platform's `publishSettings.credentials` object when creating or updating the
platform.
See [`../configuration.md`](../configuration.md) for how the API consumes them,
[`../http/platforms.md`](../http/platforms.md) for platform settings, and
[`../http/platform-publications.md`](../http/platform-publications.md) for the
publish contract. See
[`platform-publication-cleanup.md`](platform-publication-cleanup.md) for
deleting scheduled broadcasts created by this integration.

This is a proof-of-concept integration. The credentials are static and shared:
every publish through a platform acts on the single YouTube channel that minted
that channel's refresh token, regardless of which user is signed in to YTSkedy.
Google OAuth is platform-scoped, not user-scoped. You can configure more than
one channel by repeating this runbook for another YouTube platform. Do not
commit any value produced here.

## Prerequisites

- A Google account that manages the target YouTube channel. The YouTube Data
  API authorizes Data API calls as the account that owns the broadcasting
  channel, so this account determines which channel receives broadcasts.
- Live streaming enabled on that channel. Enable it in YouTube Studio under
  Create, then Go live. First-time activation requires channel verification and
  can take up to 24 hours. `liveBroadcasts.insert` fails until live streaming is
  active. See YouTube Help: <https://support.google.com/youtube/answer/2474026>.
- YTSkedy sign-in already works. The Entra sign-in, write scope, and operator
  role are unrelated to Google and are covered in
  [`../configuration.md`](../configuration.md).

## Part A: Google Cloud project and OAuth client

1. Open the Google Cloud console at <https://console.cloud.google.com> and
   create or select a project.
2. Enable the API. Go to APIs and Services, then Library, search for
   `YouTube Data API v3`, and click Enable.
3. Configure the OAuth consent screen. Go to APIs and Services, then OAuth
   consent screen. Google now presents this as the Google Auth Platform with
   separate left-menu pages. Complete them in order:
   - Branding: set the app name and a support email, then save. The other pages
     stay locked until branding is saved.
   - Audience: set User type to External. Under Test users, add the Google
     account that manages the channel.
   - Data access: click Add or remove scopes, then add
     `https://www.googleapis.com/auth/youtube` (filter for `youtube` or paste it
     into the manual box), then update and save.

     If the console shows a single-page consent screen, Scopes and Test users
     are inline sections on one form. The values are the same.
   - Read the token-lifetime note in Part E before deciding whether to keep the
     publishing status as Testing or move it to In production.
   See the official help article for the consent screen:
   <https://support.google.com/cloud/answer/10311615>.
4. Create the OAuth client. Go to APIs and Services, then Credentials (the
   Clients page), then Create credentials, then OAuth client ID.
   - Application type: Web application. This is the correct type for a
     server-side app; do not use a desktop or other type.
   - Under Authorized redirect URIs, add exactly:
     `https://developers.google.com/oauthplayground`
   - Create, then copy the Client ID and Client Secret. The secret is shown
     once; store it securely.

## Part B: Mint a refresh token with the OAuth Playground

The OAuth Playground performs the standard authorization-code flow with offline
access and returns a refresh token. Using it avoids the deprecated out-of-band
flow.

1. Open <https://developers.google.com/oauthplayground>.
2. Click the gear icon (top right), check Use your own OAuth credentials, and
   paste the Client ID and Client Secret from Part A.
3. In the Step 1 panel, paste `https://www.googleapis.com/auth/youtube` into the
   Input your own scopes box, then click Authorize APIs.
4. Sign in with the Google account that manages the channel. If the account
   controls more than one channel through a Brand Account, pick the correct
   channel. If an unverified-app warning appears, choose Advanced, then proceed;
   as the owner you can continue past it.
5. Click Exchange authorization code for tokens.
6. Copy the Refresh token value. This becomes the platform's
   `publishSettings.credentials.refreshToken` secret.

## Part C: Store the values on a platform

1. Keep the OAuth values out of tracked files, docs samples, logs, and
   `local.settings.json`.

2. Create a YouTube platform with those values in
   `publishSettings.credentials`, for example through `POST /api/platforms`:

   ```json
   {
     "name": "Main YouTube channel",
     "type": "YouTube",
     "publishSettings": {
       "credentials": {
         "clientId": "your-google-oauth-client-id",
         "clientSecret": "your-google-oauth-client-secret",
         "refreshToken": "your-refresh-token-from-the-playground"
        },
        "privacyStatus": "private",
        "selfDeclaredMadeForKids": false,
        "defaultAudioLanguage": "en-US",
        "defaultLanguage": "en"
      }
    }
   ```

Privacy and the made-for-kids flag are not configured here. They are part of each
platform's publish settings, so keep test platforms at `private` to avoid public
test broadcasts. YouTube provider credentials are stored in the platform row in
this local/test slice, matching WordPress Application Password storage. An
app-managed secret store such as Key Vault is not part of the current
implementation.

Language settings do not add an OAuth scope or change channel ownership. The
Google account and refresh token used by the platform still determine the
YouTube channel that receives the broadcast. `defaultAudioLanguage` sets the
default stream language and `defaultLanguage` sets the title and description
language. Omit either property, send null, or send a blank value to use YouTube
Default.

The YouTube video resource documents both language properties:
<https://developers.google.com/youtube/v3/docs/videos>. The
`videos.update` writable-property summary does not list
`snippet.defaultAudioLanguage`:
<https://developers.google.com/youtube/v3/docs/videos/update>. YTSkedy accepts
that documentation discrepancy based on the API resource shape and verified
YouTube Studio behavior, but YouTube remains the runtime authority. If YouTube
rejects a language value or update, publication follows the normal failed-state
contract and retains a known external id for operator verification. Inspect the
broadcast in YouTube Studio before retrying or cleaning it up.

## Part D: Run and verify

1. Start Azurite, or provide an Azure Storage connection string.
2. Start the Azure Functions host. The local default port is
   `http://localhost:7087`.
3. Create YouTube title and description templates with `POST /api/templates`.
   A minimal title template can use `{{ text1 }}` and a minimal description
   template can use `{{ text2 }}`. Copy the returned template ids.
4. Create a YouTube platform with the OAuth values from Part C and the two
   template ids, for example with `POST /api/platforms`:

   ```json
   {
     "name": "Main YouTube channel",
     "type": "YouTube",
     "publishingContent": {
       "titleTemplateId": "youtube-title-template-id",
       "descriptionTemplateId": "youtube-description-template-id"
     },
     "publishSettings": {
       "credentials": {
         "clientId": "your-google-oauth-client-id",
         "clientSecret": "your-google-oauth-client-secret",
         "refreshToken": "your-refresh-token-from-the-playground"
        },
        "privacyStatus": "private",
        "selfDeclaredMadeForKids": false,
        "defaultAudioLanguage": "en-US",
        "defaultLanguage": "en"
      }
    }
   ```

5. Create a calendar event with a future start time and required text values.
6. Publish the event to the platform with
   `POST /api/calendar-events/{calendarEventId}/platforms/{platformId}/publish`
   and an empty body `{}`. On success the response carries
   `status: "Published"`, an `externalResourceId`, and `publishedUtc`.
7. Confirm in YouTube Studio under Content, then Live: a private scheduled
   broadcast appears with the rendered template title at the scheduled time.
   Open its details and confirm Stream language and Title and description
   language match the platform settings.
8. To delete that created broadcast through YTSkedy, call
   `DELETE /api/calendar-events/{calendarEventId}/platforms/{platformId}/publication`
   before the event start time. On success the platform row returns to
   `NotPublished` and can be published again.

## Part E: Token lifetime and troubleshooting

Token lifetime:

- While the consent screen publishing status is Testing, an external-user-type
  project issues a refresh token that expires after 7 days. For a stable
  proof-of-concept token, move the publishing status to In production on the
  Audience page; you can still proceed past the unverified-app warning as the
  owner. Otherwise re-mint the token weekly with Part B.
- A refresh token also stops working if it is unused for six months, if the
  account owner revokes access, or if the per-account, per-client token limit is
  exceeded.

A failed provider call returns `502 Bad Gateway` and releases the attempt,
so the event/platform pair returns to `NotPublished` and can be retried. Check
the Functions host console for the underlying Google error:

- `liveStreamingNotEnabled`: enable live streaming on the channel (see
  Prerequisites).
- `invalid_grant`: the refresh token expired (the 7-day Testing limit), was
  revoked, or is wrong. Mint a new one, or move the consent screen to In
  production.
- Insufficient permissions or a scope error: the `youtube` scope was not granted
  during consent. Redo Part B and confirm the scope.
- Broadcast created on the wrong channel: redo Part B and select the correct
  Brand Account during sign-in.

A platform with invalid, expired, or revoked stored YouTube credential values
also returns `502`; the host must not log the client secret or refresh token.

YouTube may reject a past start with `invalidScheduledStartTime`.
For local validation and state conflicts,
`409` means invalid rendered publishing content, the publication is already
`Published`, already in progress, or orphaned because the platform was deleted,
`404` means the calendar event or platform id is unknown, `501` means no
provider serves the platform type, and `401` or `403` are the Entra sign-in,
write-scope, or operator-role checks. See
[`../http/platform-publications.md`](../http/platform-publications.md).

Publication delete uses the same stored YouTube credentials to call
`liveBroadcasts.delete`. A YouTube not-found result is success-equivalent.
Provider state conflicts such as `liveBroadcastDeletionNotAllowed` return
`409 Conflict`; credential, permission, quota, network, and other provider
failures return `502 Bad Gateway`. See
[`platform-publication-cleanup.md`](platform-publication-cleanup.md) for the
cleanup recovery flow.

## Security

- Never commit local configuration files that contain secrets. YouTube client
  secrets and refresh tokens are secrets; do not paste them into shared chats,
  issues, or logs.
- Revoke a leaked or unwanted token at
  <https://myaccount.google.com/permissions>.
- The adapter does not log credentials, tokens, or authorization headers. Keep
  it that way when extending this integration.
