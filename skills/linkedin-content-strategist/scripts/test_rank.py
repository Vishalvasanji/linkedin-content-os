import unittest
from rank import PILLARS, rank

def post(i,who,day=20,answers=None):
    return dict(url=f"https://www.linkedin.com/posts/example-activity-{i}-example", date=f"2026-01-{day:02d}",
                author_group=who, verified=True, substantive=answers or [])

def entry(i=0):
    return dict(topic=f"Option {i}", pillar=PILLARS[i], safe=True, repeat=False,
                relevance=4, originality=3, support=4, posts=[post(10*i+1,"a"), post(10*i+2,"b")])

def score(*topics):
    return rank(dict(as_of="2026-01-20", scanned=dict.fromkeys(PILLARS,6), topics=topics))

class Ranking(unittest.TestCase):
    def test_three_pillars(self):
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
