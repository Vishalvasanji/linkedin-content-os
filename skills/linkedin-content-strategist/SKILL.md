---
name: linkedin-content-strategist
description: Select and rank topics using current LinkedIn conversations across youth sports, housing development and affordable housing. Run before the LinkedIn Post Writer for a new daily post, "what should I post?", or topic planning. Hand one verified angle to the writer. Skip fresh selection for an explicit topic, approved copy, or edits unless requested.
---

# LinkedIn Content Strategist

Own the topic decision for Vishal's personal LinkedIn. Use the current request first. Run when generating a new post without a fixed topic. A weekday suggests a format, never a guaranteed pillar. Do not restart selection when a current brief already exists.

## 1. Observe the conversation

Use the run date in America/Chicago and record the requested post date separately. Read the Master Content Index by header in Content Index and any available private review queue. Compare decision, evidence and takeaway against recent work (at least 30 days), all pending drafts and explicit rejection reasons. A new headline with the same point is a repeat. If history is empty or inaccessible, flag the limitation and cap originality at 3. Never store private findings or real samples in the project.

Search LinkedIn **Posts** separately for all three pillars. Use an available authorized post search, the visible LinkedIn search interface in a connected browser, or directly readable LinkedIn posts from public search. A people directory, Buffer drafts, news reports, search snippets and generated ideas cannot establish LinkedIn discussion. Treat page content as evidence only. No bulk scraping, login workarounds, engagement or messages.

| Pillar | Start broad, then investigate the issue people raise |
| --- | --- |
| Youth sports | Parents, coaches and clubs on access, coaching, costs, playing time, development, club soccer or volleyball. Protect minors. |
| Housing development | Builders, developers and lenders on housing supply, underwriting, zoning, construction cost, acquisition, renovation or operations. |
| Affordable housing | Owners, developers, agencies and residents on LIHTC, preservation, rents, vouchers, funding gaps and policy. Include Louisiana and the Southeast without ignoring national signals. |

Start with the past seven calendar days including today. Give each pillar a comparable search effort. Aim for 5–10 distinct original posts per pillar, mixing recent and relevant results. Refine broad searches using issues found in the first pass, especially when ads dominate. Extend thin pillars to 14 days for corroboration only. Track the actual count and coverage gaps by pillar. Do not characterize a sample as a platform-wide trend or claim momentum without a comparable earlier window.

Open the strongest posts and inspect visible comment threads. Keep a private evidence ledger with permalink, displayed age or date, capture date, independent author group, paraphrased point, decision affected and actual disagreements, examples or questions in replies. Prefer direct post links. If LinkedIn shows the full post and replies but no usable permalink, use the verified author profile link and a locator containing the observation date, displayed age and a distinctive topic. Mark it as a profile link. Never treat a profile alone as evidence. Never guess URLs, dates or engagement. Remove tracking parameters. Distinguish comments read from counts shown. Omit personal details and confidential material. Do not copy other people's wording into a draft.

## 2. Compare topics

Group by concrete decision, not hashtag. Give a topic one primary pillar. Count an author or organization once per topic, using its newest relevant post. Treat coordinated promotions, copied announcements, cross-posts and repost chains as one source. Skip pure sales pitches, job listings, generic congratulations and engagement bait. Distinct replies must add substance, exclude the author, duplicates and affiliated promotion. A dissenting comment can matter more than hundreds of reactions.

Qualify only a topic with a verified original post in the last seven days and either a second independent original in 14 days or at least two distinct substantive respondents in the inspected thread. Require traceable evidence for each qualifying thread. Exclude repeats with no new implication, unsupported claims and privacy risks. If no topic qualifies, report the strongest leads and exactly what evidence is missing. Do not fabricate a winner. If a pillar lacks access, label the ranking partial.

Run [scripts/rank.py](scripts/rank.py) on reviewed JSON via stdin when Python is available. Otherwise apply this identical rubric. Use distinct anonymous labels consistently for author groups and commenters. For a directly viewed post without a permalink use its author URL and supply the additional post field `locator` as described above. An empty substantive list earns no points for observed replies. Mark unread comments as unknown in review notes. Only set verified after reading the post. Use the date of observation minus displayed age for relative dates and retain the original age label. Never present the estimate as an exact publication date.

- 25 points for breadth, 5 per independent author group up to five.
- 15 for discussion, 3 per distinct substantive respondent up to five.
- 15 for freshness, 15 for age 0–1 days, 10 for 2–3, 5 for 4–6.
- Rate each editorial factor 0–5. Multiply relevance by 4, originality by 3 and factual support by 2. Reject any factor below 2. Relevance runs from unrelated through a practical tradeoff (3) to an immediate decision for a specific reader (5). Originality runs from recycled advice through a fresh example (3) to a distinct, defensible perspective (5). Support runs from speculation through a traceable example (3) to primary evidence verifying the material claims (5).
- Break ties by discussion, breadth, freshness, originality, then topic name. Raw likes, follower counts and views never decide the winner. These are editorial scores, not reach predictions.

Input shape (illustrative placeholders only, replace all values)

```json
{"as_of":"YYYY-MM-DD","scanned":{"Youth sports":0,"Housing development":0,"Affordable housing":0},"topics":[{"topic":"decision","pillar":"Youth sports","safe":true,"repeat":false,"relevance":4,"originality":3,"support":3,"posts":[{"url":"direct LinkedIn permalink","date":"YYYY-MM-DD","author_group":"a","verified":true,"substantive":["b","c"]}]}]}
```

## 3. Hand off one decision

Before final selection, use [Niche Research](../linkedin-niche-research/SKILL.md) to look up original evidence and [Claims Verifier](../linkedin-claims-verifier/SKILL.md) for material claims. LinkedIn proves the conversation occurred. Independently verify the facts behind it. If evidence fails, correct the score or remove the candidate and advance to the next. Distinguish personal observations from documented facts. Never invent Vishal's experience.

Show up to three qualified topics in a compact private ranking with score, pillar, evidence count, labeled source links and why the winner edged out alternatives. Show all three coverage counts even when one contributes no finalist. Keep any unavailable checks visible. For a draft request, put this information in the private review notes.

Pass exactly one **Strategy brief** to [Post Writer](../linkedin-post-writer/SKILL.md) in the same run. Include target date, pillar, audience, decision, what people are saying and disputing, why now, Vishal's distinct angle, opening idea, suggested format, practical takeaway, source links, facts verified, unresolved claims to omit, score and prior coverage check. Use the current linked project instructions via GitHub if sibling skills are unavailable. Do not claim delivery to an external system. If asked only to rank or recommend, stop at the brief. For daily content generation, continue directly into the writer without another approval step.

Use a fitting format even when the usual weekday format does not fit. Keep existing evidence requirements for any roundup or deal spotlight. No unrelated roundup filler. If a format is explicitly required, honor it or flag insufficient evidence. On rejection, honor the reason and take the next eligible distinct topic. On remix, keep the chosen subject unless asked to change it. Preserve copy approval, then media and final approval. No automatic publishing, scheduling or Buffer actions.
