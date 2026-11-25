// For next.config: route /ingest on the app's own domain to PostHog's EU
// cloud. Kept apart from ./index.js so next.config never imports React or
// posthog-js.

export const analyticsRewrites = [
  { source: '/ingest/static/:path*', destination: 'https://eu-assets.i.posthog.com/static/:path*' },
  { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*' },
];

/**
 * Wrap the app's Next config. Adds the two rewrites ahead of any the app has,
 * and `skipTrailingSlashRedirect`, because PostHog's paths end in a slash and
 * Next would otherwise redirect them away.
 */
export function withAnalytics(config = {}) {
  const own = config.rewrites;
  return {
    ...config,
    skipTrailingSlashRedirect: true,
    async rewrites() {
      const theirs = own ? await own() : [];
      if (Array.isArray(theirs)) return [...analyticsRewrites, ...theirs];
      return { ...theirs, beforeFiles: [...analyticsRewrites, ...(theirs.beforeFiles || [])] };
    },
  };
}
