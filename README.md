# LinkedIn Post Review

Open /review.html on a phone. The root opens this view and /week retains the previous calendar. Keep Vercel authentication enabled for every deployment. This app relies on the private host's access control. Never expose the Drive connector on a public deployment.

## Review flow

1. Read dated writing packages from the existing Drive working folder. Load the current document before acting. Review notes stay separate from the LinkedIn copy. Video is paused.
2. Edit and save the draft, pass, or approve its exact wording. A failed readback or changed timestamp blocks continuation. New device drafts and copies made with Revise stay in the current browser. Do not clear its storage while work is pending.
3. Check the approved copy and optionally attach a local graphic. Attachments and final confirmation last for this session only. Confirm the current saved version again before handoff.
4. Tap Share to Buffer, choose Buffer in the phone share sheet and verify the LinkedIn profile, text, attachment and time in Buffer. If the app is unavailable, copy text and open Buffer. Share completion is not proof of scheduling. Check Buffer before a repeat handoff.

There is no automatic publishing, queue sync or background write. Use the six instructions in skills/ for youth sports, housing development and affordable housing. Keep nonpublic drafts, credentials and photos out of this public project.

## Hosting

Use the existing server-only LINKEDIN_OS_CONNECTOR_URL and LINKEDIN_OS_API_SECRET for the Drive connector. Local development uses npm install, npm run dev and npm test. The optional private Sites Worker build uses Node 22.13 or newer. Run node scripts/build-review-worker.mjs /path/to/worker/index.js from this project in a separate owner-only Sites checkout. Configure the two server secrets there. The platform supplies identity headers. Never put secret values in the source or browser.
