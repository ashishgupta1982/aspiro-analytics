# @aspiro/analytics

Shared product analytics (PostHog, EU cloud) for the suite. Made on
2026-11-25, before a second app used it, by Ash's decision: it was always going
to be suite-wide.

## Read this first

| You are doing | Read |
|---|---|
| Deciding what analytics should do, or why it is shaped this way | vault `40-Areas/Indie-Dev/10-Foundations/Foundations-Architecture.md` → Analytics |
| Wiring it into an app | `README.md` |
| Changing this package | this file and `src/index.js`'s header |

## Settled decisions — don't turn them into options

These were chosen so the apps need no consent screen and no new App Store
declaration beyond usage data. Turning any one on changes the privacy policy,
the App Store answers and possibly the law that applies, so it is Ash's call,
not a config flag:

- **Nothing stored on the device** (`persistence: 'memory'`). Not cookieless
  mode: that one cannot identify people, and sign-in is how visits link up.
- **No session replay**, heatmaps, dead clicks or rage clicks.
- **No email or name.** Only the account id.
- **No click autocapture.** It sends the tapped element's text.
- **Nothing else loaded from PostHog** (surveys, flags, toolbar).

## Releasing

Apps pin a tagged tarball, so a change reaches an app only when a tag is cut
and that app's pin is bumped: bump `version`, commit, `git tag vX.Y.Z`, push
with tags, then bump each app's pin and `npm install` there.
