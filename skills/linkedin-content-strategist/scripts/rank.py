"""Rank a reviewed sample of LinkedIn and Reddit discussions. JSON in, JSON out. No network or storage."""
from datetime import date
from urllib.parse import urlsplit
import json
import re
import sys

PILLARS = ("Youth sports", "Housing development", "Affordable housing", "AI")
PLATFORMS = ("LinkedIn", "Reddit")


def thread_id(url, locator=""):
    p = urlsplit(url)
    if p.scheme != "https" or not p.hostname:
        return None
    if p.hostname in ("www.reddit.com", "old.reddit.com", "new.reddit.com", "reddit.com", "m.reddit.com"):
        match = re.match(r"^/(?:r/[\w]+/)?comments/([a-z0-9]+)(?:/|$)", p.path, re.I)
        return ("Reddit", match[1].lower()) if match else None
    if p.hostname == "redd.it":
        match = re.fullmatch(r"/([a-z0-9]+)/?", p.path, re.I)
        return ("Reddit", match[1].lower()) if match else None
    if p.hostname != "linkedin.com" and not p.hostname.endswith(".linkedin.com"):
        return None
    if p.path.startswith(("/in/", "/company/")) and locator.strip() and p.path.strip("/").count("/") >= 1:
        return "LinkedIn", p.path.rstrip("/").casefold() + "|" + " ".join(locator.casefold().split())
    if not p.path.startswith(("/posts/", "/feed/update/", "/pulse/")):
        return None
    path = p.path.rstrip("/")
    if path in ("/posts", "/feed/update", "/pulse"):
        return None
    activity = re.search(r"activity[:-](\d+)", path)
    return "LinkedIn", (activity.group(1) if activity else path.lower())


def rank(sample):
    day = date.fromisoformat(sample["as_of"])
    scanned = sample["scanned"]
    # Legacy input covered only LinkedIn. Never infer Reddit coverage from it.
    if set(scanned) in (set(PILLARS[:3]), set(PILLARS)) and all(type(n) is int for n in scanned.values()):
        scanned = {"LinkedIn": {p: scanned.get(p, 0) for p in PILLARS}, "Reddit": dict.fromkeys(PILLARS, 0)}
    if set(scanned) != set(PLATFORMS) or any(
        set(row) != set(PILLARS) or not all(type(v) is int and v >= 0 for v in row.values())
        for row in scanned.values()
    ):
        raise ValueError("Report inspected counts for each pillar on both platforms, including zeros.")
    results, excluded, owners = [], [], {}
    for topic in sample["topics"]:
        name, pillar = topic["topic"], topic["pillar"]
        if pillar not in PILLARS:
            raise ValueError("Use a supported pillar")
        ratings = [topic[f] for f in ("relevance", "originality", "support")]
        if not all(type(r) is int and 0 <= r <= 5 for r in ratings):
            raise ValueError("Use integer ratings from 0 to 5")
        authors, replies, threads, sources = set(), set(), set(), []
        ages, origins = [], set()
        by_platform = dict.fromkeys(PLATFORMS, 0)
        for post in sorted(topic["posts"], key=lambda p: p["date"], reverse=True):
            uid = thread_id(post["url"], post.get("locator", ""))
            age = (day - date.fromisoformat(post["date"])).days
            author = post["author_group"].strip().casefold()
            if not (uid and author and post.get("verified") is True and 0 <= age < 14):
                continue
            platform = uid[0]
            if post.get("platform", platform) != platform or not scanned[platform][pillar]:
                raise ValueError("Thread URL conflicts with platform or inspection counts.")
            origin = post.get("origin", "").strip().casefold() or uid
            if uid in threads or author in authors or origin in origins:
                continue
            if uid in owners:
                raise ValueError("Assign each thread to just one topic and merge duplicates")
            owners[uid] = name
            origins.add(origin)
            by_platform[platform] += 1
            authors.add(author)
            threads.add(uid)
            ages.append(age)
            replies.update(c.strip().casefold() for c in post.get("substantive", []) if c.strip())
            sources.append(dict(platform=platform, url=post["url"], locator=post.get("locator","")))
        n, m = len(authors), len(replies - authors)
        if not n or min(ages) >= 7 or not (n >= 2 or m >= 2):
            excluded.append([name, "insufficient current independent conversation"])
            continue
        if topic.get("repeat") is not False or min(ratings) < 2 or topic.get("safe") is not True:
            excluded.append([name, "repetition, safety or editorial fit"])
            continue
        breakdown = dict(breadth=5 * min(n, 5), discussion=3 * min(m, 5),
                         recency=15 if min(ages) <= 1 else 10 if min(ages) <= 3 else 5,
                         relevance=4 * ratings[0], originality=3 * ratings[1], support=2 * ratings[2])
        results.append(dict(topic=name, pillar=pillar, score=sum(breakdown.values()), points=breakdown,
                            by_platform=by_platform, authors=n, substantive_respondents=m, newest_days=min(ages), sources=sources))
    results.sort(key=lambda x: (-x["score"], -int(all(x["by_platform"].values())), -x["points"]["discussion"], -x["authors"],
                                x["newest_days"], -x["points"]["originality"], x["topic"]))
    return dict(as_of=sample["as_of"], scanned=scanned, ranked=results, held=excluded,
                winner=results[0]["topic"] if results else None,
                coverage_gaps=[f"{site} / {pillar}" for site in PLATFORMS for pillar in PILLARS if not scanned[site][pillar]])


if __name__ == "__main__":
    print(json.dumps(rank(json.load(sys.stdin)), indent=2))
