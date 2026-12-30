import unittest
from rank import PILLARS, PLATFORMS, rank

def post(i,who,day=20,answers=None):
    return dict(url=f"https://www.linkedin.com/posts/example-activity-{i}-example", date=f"2026-01-{day:02d}",
                author_group=who, verified=True, substantive=answers or [])

def entry(i=0):
    return dict(topic=f"Option {i}", pillar=PILLARS[i], safe=True, repeat=False,
                relevance=4, originality=3, support=4, posts=[post(10*i+1,"a"), post(10*i+2,"b")])

def reddit(i, who, **kwargs):
    p = post(i,who,**kwargs)
    p["url"] = f"https://www.reddit.com/r/example/comments/abc{i}/thread/"
    return p

def sample(*topics):
    return dict(as_of="2026-01-20", scanned={s:dict.fromkeys(PILLARS,10) for s in PLATFORMS}, topics=topics)

def score(*topics):
    return rank(sample(*topics))

class Ranking(unittest.TestCase):
    def test_reddit_ai(self):
        ai = entry(3)
        ai["posts"]=[reddit(1,"op",answers=["op","b","b","c"])]
        result=score(ai)
        self.assertEqual(result["winner"],"Option 3")
        self.assertEqual(result["ranked"][0]["by_platform"],{"LinkedIn":0,"Reddit":1})
        self.assertEqual(result["ranked"][0]["substantive_respondents"],2)
        self.assertEqual(result["coverage_gaps"],[])

    def test_four_pillars_and_tie(self):
        a,b,c,d=map(entry,range(4))
        d["posts"][1]=reddit(1,"b")
        result=score(a,b,c,d)
        self.assertEqual(result["winner"],"Option 3")
        self.assertEqual(len(result["ranked"]),4)
        self.assertEqual(result["ranked"][0]["score"],58)
        a["relevance"]=5
        self.assertEqual(score(a,b,c,d)["winner"],"Option 0")

    def test_reddit_permalink_dedup(self):
        t=entry(3)
        for url in ("https://old.reddit.com/r/Example/comments/abc1/title/comment/?x=1",
                    "https://redd.it/abc1","https://reddit.com/comments/ABC1/",
                    "https://www.reddit.com/r/example/","https://reddit.com.bad.example/comments/abc2",
                    "https://reddit.com/r/example/s/unresolved"):
            t["posts"]=[reddit(1,"a"),dict(reddit(2,"b"),url=url)]
            self.assertIsNone(score(t)["winner"])

    def test_shared_origin(self):
        t=entry()
        t["posts"]=[dict(reddit(1,"r"),origin="announcement"),dict(post(2,"l"),origin="Announcement")]
        self.assertIsNone(score(t)["winner"])
        t["posts"]=[reddit(1,"a"),post(2,"a")]
        self.assertIsNone(score(t)["winner"])

    def test_partial_and_invalid_coverage(self):
        data=sample(entry(3))
        data["scanned"]["Reddit"]["AI"]=0
        self.assertEqual(rank(data)["coverage_gaps"],["Reddit / AI"])
        data["topics"][0]["posts"][0]=reddit(1,"a")
        with self.assertRaises(ValueError):
            rank(data)
        data=sample(entry())
        data["scanned"]=dict.fromkeys(PILLARS[:3],3)
        self.assertEqual(len(rank(data)["coverage_gaps"]),5)
        with self.assertRaises(ValueError):
            rank(sample(dict(entry(),posts=[dict(reddit(1,"a"),platform="LinkedIn")])))

    def test_older_three_pillars(self):
        a,b,c=map(entry,range(3))
        b["posts"][0]["substantive"]=["a","c","c","d"]
        c["posts"][0]["date"]="2026-01-17"
        c["posts"][1]["date"]="2026-01-17"
        result=score(a,b,c)
        self.assertEqual(result["winner"],"Option 1")
        self.assertEqual([t["score"] for t in result["ranked"]],[64,58,53])

    def test_single_thread(self):
        a=entry()
        a["posts"]=[post(1,"a",answers=["b","c"])]
        self.assertTrue(score(a)["winner"])
        a["posts"][0]["substantive"]=["a","b","b"]
        self.assertIsNone(score(a)["winner"])

    def test_fail_closed(self):
        for key,value in [("repeat",True),("safe",False),("support",1),("originality",1),("relevance",1)]:
            t=entry()
            t[key]=value
            self.assertIsNone(score(t)["winner"])
        for key,value in [("verified",False),("author_group","a"),("url","https://example.net/posts/test"),("url","https://www.linkedin.com/in/x"),("url","https://www.linkedin.com/feed/update/urn:li:activity:1/"),("date","2026-01-21"),("date","2026-01-06")]:
            t=entry()
            t["posts"][1][key]=value
            self.assertIsNone(score(t)["winner"])

    def test_window(self):
        t=entry()
        t["posts"]=[post(1,"a",13),post(2,"b",10)]
        self.assertIsNone(score(t)["winner"])
        t["posts"][0]=post(1,"a",14)
        self.assertTrue(score(t)["winner"])

    def test_source_fallback(self):
        t=entry()
        t["posts"][0].update(url="https://www.linkedin.com/in/example/")
        self.assertIsNone(score(t)["winner"])
        t["posts"][0].update(locator="Jan 20, 5h, club fees")
        self.assertTrue(score(t)["winner"])
        t["posts"][0].update(verified=False)
        self.assertIsNone(score(t)["winner"])

    def test_limits(self):
        t=entry()
        t.update(relevance=5,originality=5,support=5)
        t["posts"]=[post(i,str(i),answers=list("abcdef")) for i in range(10)]
        self.assertEqual(score(t)["ranked"][0]["score"],100)
        self.assertIsNone(score()["winner"])
        with self.assertRaises(ValueError):
            score(entry(),entry())
        with self.assertRaises(ValueError):
            rank({"as_of":"2026-01-20","scanned":{},"topics":[]})

if __name__=="__main__":
    unittest.main()
