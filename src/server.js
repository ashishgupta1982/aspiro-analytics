// Events sent from an app's server, not a browser: things only the server
// sees, such as a Vercel copy connecting to the database. Kept apart from
// ./index.js so server code never imports React or posthog-js.
//
// They carry no person: the distinct id is the app ("server:<app>") and
// PostHog is told not to make a person profile, so the settled decisions in
// index.js's header (no email or name, nothing on the device) are untouched.
//
// Sent only on Vercel (VERCEL set), so localhost, which talks to the live
// database, never counts. Never awaited by the caller and never throws: an
// event lost is better than a request slowed or broken. `timestamp` is the
// moment of the event, so one delivered late (Vercel froze the copy before the
// request finished) still lands at the right time.

import { SUITE_KEY } from './keys.js';

const CAPTURE_URL = 'https://eu.i.posthog.com/i/v0/e/';

/**
 * trackServer('db clients opened', { app: 'vocabularybuilder' }).
 * `app` is the project id, as the browser events carry it.
 */
export function trackServer(event, { app, key = SUITE_KEY, ...properties } = {}) {
  try {
    if (!process.env.VERCEL || !app || !event || !key) return;
    fetch(CAPTURE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        event,
        distinct_id: `server:${app}`,
        timestamp: new Date().toISOString(),
        properties: {
          app,
          platform: 'server',
          environment: process.env.VERCEL_ENV,
          region: process.env.VERCEL_REGION,
          deployment: process.env.VERCEL_DEPLOYMENT_ID,
          ...properties,
          $process_person_profile: false,
        },
      }),
    }).catch(() => {});
  } catch {
    // Never let analytics break the caller.
  }
}
