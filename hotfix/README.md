# Hotfix: guest orders failing with "Failed to fetch"

Built on top of `main` (commit `3e7290d`), not on this branch's code.

| File | Use |
|---|---|
| `OrderSystem.gs` | Paste over the whole Apps Script file, then Deploy → Manage deployments → Edit → **New version** (keep the same URL) |
| `app.js` | Replacement for `js/app.js` on `main` (adds automatic retry when sending an order) |
| `0001-fix-order-failed-to-fetch.patch` | Same change as a git patch: `git checkout main && git am hotfix/0001-fix-order-failed-to-fetch.patch` |

Cause: every request rewrote ~14 header cells while holding the script lock; KDS and printer-bridge polling
kept the lock busy, and `waitLock()` sat outside `try`, so a timeout returned Google's HTML error page, which
browsers report as "Failed to fetch". Fix details are in the patch commit message.
