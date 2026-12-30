"""Rank a reviewed sample of LinkedIn discussions. JSON in, JSON out. No network or storage."""
from datetime import date
from urllib.parse import urlsplit
import json
import re
import sys

PILLARS = ("Youth sports", "Housing development", "Affordable housing")


def thread_id(url, locator=""):
    p = urlsplit(url)
    if p.scheme != "https" or not (p.hostname == "linkedin.com" or (p.hostname or "").endswith(".linkedin.com")):
        return None
    if p.path.startswith(("/in/", "/company/")) and locator.strip() and p.path.strip("/").count("/") >= 1:
        return p.path.rstrip("/").casefold() + "|" + " ".join(locator.casefold().split())
    if not p.path.startswith(("/posts/", "/feed/update/", "/pulse/")):
        return None
    path = p.path.rstrip("/")
    if path in ("/posts", "/feed/update", "/pulse"):
        return None
    activity = re.search(r"activity[:-](\d+)", path)
    return activity.group(1) if activity else path.lower()


def rank(sample):
    day = date.fromisoformat(sample["as_of"])
    scanned = sample["scanned"]
    if set(scanned) != set(PILLARS) or not all(type(v) is int and v >= 0 for v in scanned.values()):
        raise ValueError("Report inspected post counts for all three pillars, including zero.")
    results, excluded, owners = [], [], {}
    for topic in sample["topics"]:
        name, pillar = topic["topic"], topic["pillar"]
        if pillar not in PILLARS:
            raise ValueError("Use a supported pillar")
        ratings = [topic[f] for f in ("relevance", "originality", "support")]
        if not all(type(r) is int and 0 <= r <= 5 for r in ratings):
            raise ValueError("Use integer ratings from 0 to 5")
        authors, replies, threads, sources = set(), set(), set(), []
        ages = []
        for post in topic["posts"]:
            uid = thread_id(post["url"], post.get("locator", ""))
            age = (day - date.fromisoformat(post["date"])).days
            author = post["author_group"].strip().casefold()
            if not (uid and author and post.get("verified") is True and 0 <= age < 14):
                continue
            if uid in threads or author in authors:
                continue
            if uid in owners:
                raise ValueError("Assign each thread to just one topic and merge duplicates")
            owners[uid] = name
            authors.add(author)
            threads.add(uid)
            ages.append(age)
            replies.update(c.strip().casefold() for c in post.get("substantive", []) if c.strip())
            sources.append(dict(url=post["url"], locator=post.get("locator","")))
        n, m = len(authors), len(replies - authors)
        if not n or not scanned[pillar] or min(ages) >= 7 or not (n >= 2 or m >= 2):
            excluded.append([name, "insufficient current independent conversation"])
            continue
        if topic.get("repeat") is not False or min(ratings) < 2 or topic.get("safe") is not True:
            excluded.append([name, "repetition, safety or editorial fit"])
            continue
        breakdown = dict(breadth=5 * min(n, 5), discussion=3 * min(m, 5),
                         recency=15 if min(ages) <= 1 else 10 if min(ages) <= 3 else 5,
                         relevance=4 * ratings[0], originality=3 * ratings[1], support=2 * ratings[2])
        results.append(dict(topic=name, pillar=pillar, score=sum(breakdown.values()), points=breakdown,
                            authors=n, substantive_respondents=m, newest_days=min(ages), sources=sources))
    results.sort(key=lambda x: (-x["score"], -x["points"]["discussion"], -x["authors"],
                                x["newest_days"], -x["points"]["originality"], x["topic"]))
    return dict(as_of=sample["as_of"], scanned=scanned, ranked=results, held=excluded,
                winner=results[0]["topic"] if results else None,
                coverage_gaps=[k for k in scanned if not scanned[k]])


if __name__ == "__main__":
    print(json.dumps(rank(json.load(sys.stdin)), indent=2))
