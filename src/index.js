import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import posthog from 'posthog-js';

// Product analytics for the suite, on PostHog's EU cloud. The vault's
// Foundations-Architecture → Analytics is the record of why it is shaped like
// this; README.md is how to wire an app.
//
// What it does: page views (including tab changes, which are URL changes),
// time on each page (`page time`, below), the app's own key actions through
// track(), and the account id after sign-in.
//
// What it does not, by decision (2026-11-25, Ash):
// - store anything on the device. `persistence: 'memory'` keeps PostHog's ids
//   in the page only, so there is no cookie or local storage and no consent
//   screen. A reload starts a new anonymous id; signing in links them again.
// - record sessions. No replay, heatmaps, dead clicks or rage clicks.
// - send the email or name. The account id is the only thing that ties events
//   to a person.
// - click autocapture. It would send the text of whatever was tapped, which
//   can be a person's content; key actions are named in each app instead.
// - load anything else from PostHog (surveys, toolbar, flags), which also
//   keeps the apps' Content-Security-Policy at 'self'.
//
// Events go to the app's own domain under /ingest (see ./next.js), which
// PostHog forwards; ad blockers drop requests to posthog.com itself.

export const INGEST_PATH = '/ingest';

// The suite's one PostHog project key (./keys.js). An app can still pass its own `key`.
import { SUITE_KEY } from './keys.js';
export { SUITE_KEY };

let started = false;

function platform() {
  try {
    // The App Store apps are this website inside a Capacitor shell, which
    // injects its bridge; on the open web there is none.
    return window.Capacitor?.getPlatform?.() || 'web';
  } catch {
    return 'web';
  }
}

function isLocalhost() {
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost');
}

// ── time on a page ──────────────────────────────────────────────────────────
// `page time` { path, seconds }: the seconds a page was on screen, sent when
// the path changes and whenever the page is hidden (the iPhone app going to
// the background, a tab switched away). PostHog's own `$pageleave` rarely
// fires in the iPhone app, which is closed or backgrounded rather than left,
// so it can't give time on a page. Only time on screen counts, and one
// stretch counts at most MAX_STRETCH_MS, so a page left open overnight does
// not read as hours of use. Nothing is stored: the clock lives in memory.
const MAX_STRETCH_MS = 30 * 60_000;
const timer = { path: null, ms: 0, since: null };

function clockIn() {
  timer.since = document.visibilityState === 'visible' ? Date.now() : null;
}

function clockOut() {
  if (timer.since != null) timer.ms += Math.min(Date.now() - timer.since, MAX_STRETCH_MS);
  timer.since = null;
}

function sendPageTime(hiding) {
  clockOut();
  const seconds = Math.round(timer.ms / 1000);
  if (timer.path && seconds >= 1) {
    posthog.capture('page time', { path: timer.path, seconds }, hiding ? { send_instantly: true, transport: 'sendBeacon' } : undefined);
  }
  timer.ms = 0;
}

function startPageTimer() {
  timer.path = window.location.pathname;
  clockIn();
  const onPath = () => {
    const path = window.location.pathname;
    if (path === timer.path) return;
    sendPageTime(false);
    timer.path = path;
    clockIn();
  };
  // Next's router moves with pushState/replaceState, which fire no event.
  for (const fn of ['pushState', 'replaceState']) {
    const original = window.history[fn];
    window.history[fn] = function patched(...args) {
      const out = original.apply(this, args);
      onPath();
      return out;
    };
  }
  window.addEventListener('popstate', onPath);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sendPageTime(true);
    else clockIn();
  });
  window.addEventListener('pagehide', () => sendPageTime(true));
}

function registerBase(app) {
  posthog.register({ app, platform: platform() });
}

/**
 * Start PostHog once. Does nothing without an app name, on the
 * server, or on localhost unless `allowLocalhost` (local dev talks to the live
 * database, and its clicks would read as real use). Returns whether it is on.
 */
export function startAnalytics({ app, key = SUITE_KEY, allowLocalhost = false }) {
  if (started) return true;
  if (typeof window === 'undefined' || !key || !app) return false;
  if (isLocalhost() && !allowLocalhost) return false;

  posthog.init(key, {
    api_host: INGEST_PATH,
    ui_host: 'https://eu.posthog.com',
    defaults: '2026-01-30',
    persistence: 'memory',
    person_profiles: 'identified_only',
    capture_pageview: 'history_change',
    capture_pageleave: true,
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    disable_session_recording: true,
    capture_performance: false,
    capture_exceptions: false,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
  });
  registerBase(app);
  startPageTimer();
  started = true;
  return true;
}

/**
 * Call once in _app, inside <SessionProvider>. Starts PostHog, then follows
 * the session: the account id after sign-in, a fresh anonymous id after
 * sign-out. `internal` marks Ash's own use so it can be filtered out; it
 * defaults to the session's `isAdmin`. `properties` ride on every event while
 * signed in, e.g. { role: 'teacher' }: categories only, never a name, email or
 * anything a person typed. They go on sign-out.
 *
 * `account` is for an app whose sign-in isn't only NextAuth (Vocabulary
 * Builder's Teams sign-in has its own cookie): `{ loading, id }`, with `id`
 * null when signed out. Given, it is followed instead of the NextAuth session.
 */
export function useAnalytics({ app, key = SUITE_KEY, internal, properties, account, allowLocalhost = false } = {}) {
  const { data: session, status: sessionStatus } = useSession();
  const identified = useRef(null);
  const extraKeys = useRef([]);
  const extra = JSON.stringify(properties || {});

  useEffect(() => {
    startAnalytics({ app, key, allowLocalhost });
  }, [app, key, allowLocalhost]);

  const own = account !== undefined;
  const status = own ? (account?.loading ? 'loading' : 'known') : sessionStatus;
  const userId = own ? (account?.id || null) : (session?.user?.id || null);
  const isInternal = typeof internal === 'boolean' ? internal : Boolean(session?.user?.isAdmin);

  useEffect(() => {
    if (!started || status === 'loading') return;
    if (userId) {
      if (identified.current !== userId) {
        posthog.identify(userId, { internal: isInternal });
        identified.current = userId;
      }
      const props = Object.fromEntries(Object.entries(JSON.parse(extra)).filter(([, v]) => v != null));
      const gone = extraKeys.current.filter((k) => !(k in props));
      gone.forEach((k) => posthog.unregister(k));
      extraKeys.current = Object.keys(props);
      posthog.register({ internal: isInternal, ...props });
    } else if (identified.current) {
      // Signed out: forget the person. reset() also drops the base
      // properties (and any `properties`), so only the base go back on.
      posthog.reset();
      registerBase(app);
      identified.current = null;
      extraKeys.current = [];
    }
  }, [status, userId, isInternal, app, extra]);
}

/**
 * One of the app's key actions, named in the past tense with spaces, e.g.
 * track('puzzle finished', { result: 'solved' }). Properties describe the
 * action, never the person: no names, emails or free text a user typed.
 */
export function track(event, properties) {
  if (!started) return;
  posthog.capture(event, properties);
}
