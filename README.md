# @aspiro/analytics

Product analytics for the Aspiro apps on PostHog's EU cloud. It records page
views and tab changes, when people leave a page (so time spent can be worked
out), each app's key actions, and the account id after sign-in. All the apps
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
   `isAdmin`.

5. **Key actions**: `track('puzzle finished', { result: 'solved' })`. Name
   them in the past tense with spaces. Properties describe the action, never
   the person.

6. **Before it goes live**: add the usage-data line to the app's privacy
   policy. If the app is on the App Store, add Usage Data → Product
   Interaction (analytics, linked to the user, not tracking) to its App
   Privacy answers.

## Apps using it

Read the pins rather than trusting a list:

```bash
grep -h '"@aspiro/analytics"' ../*/package.json
```
