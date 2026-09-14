# LinkedIn Content OS

Private Next.js control and review layer for the canonical Google Drive content workflow.

## Architecture

Browser requests stay on the Next.js origin. App Router route handlers authenticate to the Google Apps Script connector with server-only environment variables. The connector reads and writes Google Drive and the Master Content Index. The application stores no second canonical content database.

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `LINKEDIN_OS_CONNECTOR_URL` and `LINKEDIN_OS_API_SECRET`.
3. Run `npm install`, then `npm run dev`.

## Required Vercel configuration

Set both environment variables for Production, Preview, and Development. Keep deployment access restricted to the owner/team using Vercel Authentication or an equivalent Vercel Deployment Protection policy.

## Safety properties

- Connector authentication exists only in server modules.
- Every mutation includes `expectedUpdatedAt`.
- Mutations are followed by a canonical Drive file readback.
- Unapproved records never enter the Approved page.
- No social-network publishing operation is implemented.
