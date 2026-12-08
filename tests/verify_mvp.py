#!/usr/bin/env python3
"""BL-043 MVP verification (TC-01..TC-06 + extras). Runs app.js logic via node."""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
passed = failed = 0
def check(name, cond, detail=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, detail)
def js(expr):
    code = "const a=require(%s);console.log(JSON.stringify(%s))" % (json.dumps(os.path.join(ROOT, "app.js")), expr)
    return json.loads(subprocess.check_output(["node", "-e", code], text=True))
BASE = "{trip:'round',age:'u25',jalcard:'no',airline:'peach',fareA:6980,fareB:21000/2,kindC:'skymate',fareC:13420,bag:'both',seat:'want',accLcc:1500,accLeg:600,bagFee:2000,seatFee:800}"
def run(over): return js("a.compare(Object.assign(%s,%s))" % (BASE, over))
# TC-01
r = run("{}")
# explicit: fare 13960 + issue 1280 + bag 4000 + seat 1600 + access 3000 = 23840; legacy 21000+1200 = 22200; gap 1640
check("TC-01 LCC total 23840", r["lcc"]["total"] == 23840, r["lcc"]["total"])
check("TC-01 legacy total 22200", r["legacy"]["total"] == 22200, r["legacy"]["total"])
check("TC-01 diff 1640 (access diff 1800 included)", r["gap"] == 1640, r["gap"])
check("TC-01 LCC excl. access 20840 vs 21000 base; legacy cheaper", r["gap"] > 0 and r["trap"] and r["reversed"])
check("TC-01 best is not LCC", not r["best"].startswith("A"), r["best"])
# TC-02
r = run("{airline:'jetstar',fareA:4980,bag:'none',seat:'any',accLcc:0,accLeg:0,age:'o26'}")
check("TC-02 Jetstar total 11340", r["lcc"]["total"] == 11340, r["lcc"]["total"])
check("TC-02 LCC cheapest", r["best"].startswith("A"), r["best"])
# TC-03
legs = js("[a.bagLegs('return','round'),a.bagLegs('return','oneway'),a.bagLegs('both','round'),a.bagLegs('none','round')]")
check("TC-03 bag legs return-only=1", legs == [1, 0, 2, 0], legs)
r = run("{bag:'return',seat:'any',accLcc:0,accLeg:0}")
bag = [i["v"] for i in r["lcc"]["items"] if i["k"] == "受託手荷物"][0]
check("TC-03 return-only adds 2000 only", bag == 2000, bag)
# TC-04
r = run("{jalcard:'yes',kindC:'jalcard',fareC:14520}")
c = [i["v"] for i in r["youth"]["items"] if i["k"] == "基本運賃"][0]
check("TC-04 JAL card skymate -1100/leg (2 legs)", r["youth"]["available"] and c == (14520 - 1100) * 2, c)
r = run("{jalcard:'no',kindC:'jalcard'}")
check("TC-04 JALカード無しは対象外", not r["youth"]["available"])
# TC-05
r = run("{age:'o26'}")
check("TC-05 26+ route C unavailable", not r["youth"]["available"] and r["youth"]["total"] is None)
check("TC-05 best never C", not r["best"].startswith("C"))
# TC-06
html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
check("TC-06 参考目安 badge in HTML", html.count("参考目安（2026年12月時点）") >= 2)
check("TC-06 disclaimer in HTML", "免責" in html)
check("TC-06 REF constant", js("a.REF") == "参考目安（2026年12月時点）")
# extras
for f in ("index.html", "style.css", "app.js"):
    check("file exists " + f, os.path.exists(os.path.join(ROOT, f)))
src = open(os.path.join(ROOT, "app.js"), encoding="utf-8").read()
check("localStorage key", "flight_lcc_vs_legacy_checker_v1" in src)
check("no external CDN/http in html", "http://" not in html and "https://" not in html and "cdn" not in html.lower())
check("no ASP links", "a8.net" not in html.lower() and "afi" not in html.lower())
r = run("{trip:'oneway'}")
check("oneway halves fare", r["legacy"]["total"] == 10500 + 600, r["legacy"]["total"])
r = run("{bag:'none'}")
check("7kg risk estimated (peach 3100-2000=1100)", r["risk"] and r["risk"]["diff"] == 1100, r["risk"])
print("\n%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)
