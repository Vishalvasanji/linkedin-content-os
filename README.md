# LinkedIn Post Review

Open /review.html on a phone. The root opens this view and /week retains the calendar. Keep Vercel authentication enabled for every deployment. The routes rely on the private host's access control. Never expose the connector or delivery routes on a public deployment.

## Data flow

1. For a new post without an assigned subject start with [Content Strategist](skills/linkedin-content-strategist/SKILL.md). It ranks LinkedIn and Reddit conversations across youth sports, housing development, affordable housing and AI. It checks for repeats across both platforms and passes one brief to [Post Writer](skills/linkedin-post-writer/SKILL.md). The daily task prepares one text draft for each Central calendar date, including weekends. Every pillar is eligible every day. Check for existing drafts by date before saving. Keep status at Ready for Review until the author approves. A specific subject or revision goes directly to the writer. Test the offline ranking with `python3 -B skills/linkedin-content-strategist/scripts/test_rank.py`. Video is paused. GitHub holds code and instructions. Keep private content out of this repository.
2. The Next.js server calls the Apps Script connector for dated Drive documents in Working Assets. It passes the Content Index to the connector. The review page reads the current document before opening it. Review notes stay separate from the LinkedIn text.
3. Edit, pass or approve copy. Drive updates check the timestamp and read the result back. New posts and revisions created on the device stay in browser storage. Device approvals are checked locally. They never update Drive.
4. Add an optional JPEG or PNG up to 4 MB. The selected file lasts only for this session. Send to Buffer opens final confirmation. Approve & send rechecks the saved copy. The server rechecks Drive approval, content and timestamp for Drive posts. The server trusts the authenticated browser for local posts.
5. The server checks the configured LinkedIn profile and compares the text with pending Buffer posts. It uploads the graphic to Buffer, creates an unscheduled draft and checks the returned post ID, channel, text, draft status and media. Each send requires an explicit action. There is no scheduling endpoint.
6. The receipt stays in that browser for that saved version. Open Buffer to schedule and check publication. Buffer is the source of truth for delivery. No schedule or analytics are written back to Drive.

The server checks up to 250 pending posts, then stops if more remain. Browser receipts and an in-process lock reduce duplicate sends. Concurrent requests to separate server instances can still race. If delivery is uncertain, check Buffer drafts and queue before retrying. Manual share options remain available if the connection is unavailable.

## Hosting

Production secrets are LINKEDIN_OS_CONNECTOR_URL and LINKEDIN_OS_API_SECRET for Drive, plus BUFFER_API_KEY and BUFFER_CHANNEL_ID for the dedicated LinkedIn profile. Use Buffer Settings → API to rotate the key before expiration. Grant account read, posts read/write and assets read/write. Save it in Vercel production secrets and redeploy. GET /api/buffer checks the profile without sending a post.

Local development uses npm install, npm run dev and npm test. The optional Sites Worker build uses Node 22.13 or newer. Build with node scripts/build-review-worker.mjs /path/to/worker/index.js in a separate owner-only Sites checkout. That build uses the two Drive secrets and manual sharing only. Direct Buffer delivery runs on the protected Next.js deployment.
