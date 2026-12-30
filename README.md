# LinkedIn reader

This branch is an isolated, read-only viewer of the current Drive review queue. Keep deployment protection on and use a revocable Vercel share link only for this reader. Do not merge this branch into main or add management routes here. The original app handles device drafts, edits, approvals and delivery. The reader requires the same Drive connector settings in Preview. It never needs Buffer credentials.
