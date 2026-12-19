# @aspiro/analytics

Product analytics for the Aspiro apps on PostHog's EU cloud. It records page
views and tab changes, the time each page was on screen (`page time`, sent when
the page changes or the app goes to the background), each app's key actions, and the account id after sign-in. All the apps
share one PostHog project, and every event carries `app` and `platform`
(`web` or `ios`).

It stores nothing on the device, records no sessions and never sends an email
or name. The reasons are in `src/index.js` and in the vault's
Foundations-Architecture → Analytics.

## Wiring an app

1. **Install the tagged tarball** (never `github:owner/repo`, which breaks the
   Vercel build):

   ```jsonc
   "@aspiro/analytics": "https://github.com/ashishgupta1982/aspiro-analytics/archive/refs/tags/v0.1.0.tar.gz"
   ```

2. **next.config**: wrap the config and let Next compile the package.

   ```js
   import { withAnalytics } from '@aspiro/analytics/next';
   const nextConfig = { transpilePackages: ['@aspiro/auth', '@aspiro/analytics'], /* … */ };
   export default withAnalytics(nextConfig);
   ```

   Events then go to `/ingest` on the app's own domain, so a
   Content-Security-Policy of `connect-src 'self'` already covers them.
   Middleware that guards every path must let `/ingest` through.

3. **No key to set.** The suite's project key is in the package: it can only
   send events and PostHog designs it to be public. Nothing is sent from
   localhost unless `allowLocalhost` is passed, because dev uses the live
   database.

4. **_app**, inside `<SessionProvider>`:

   ```js
   import { useAnalytics } from '@aspiro/analytics';
   useAnalytics({ app: 'chessmaster' });
   ```

   `app` is the app's id in Command Center's `config/projects.json`.
   `internal` marks Ash's own use for filtering; it defaults to the session's
   `isAdmin`. `properties` ride on every event while signed in, for a
   category the app knows, e.g. `{ role: session?.user?.role }`; never a name,
   email or anything typed. An app with a sign-in besides NextAuth (Vocabulary
   Builder's Teams) passes `account: { loading, id }` from its own session,
   and that is followed instead.

5. **Key actions**: `track('puzzle finished', { result: 'solved' })`. Name
   them in the past tense with spaces. Properties describe the action, never
   the person.

6. **Before it goes live**: add the usage-data line to the app's privacy
   policy. If the app is on the App Store, add Usage Data → Product
   Interaction (analytics, linked to the user, not tracking) to its App
   Privacy answers.

## Server events

For what only the server sees. From server code, never a page:

```js
import { trackServer } from '@aspiro/analytics/server';
trackServer('db clients opened', { app: 'vocabularybuilder' });
```

Sent only on Vercel, never awaited, never throws. No person: the distinct id is
`server:<app>`. Each event carries `environment`, `region` and `deployment`.

`db clients opened` is sent once when a Vercel copy first connects to MongoDB,
from the app's `src/lib/mongodb.js`. It is how a MongoDB connection alert is
traced to an app (`Command_Center/docs/mongo-connection-alert.md`).

## Apps using it

Read the pins rather than trusting a list:

```bash
grep -h '"@aspiro/analytics"' ../*/package.json
```
