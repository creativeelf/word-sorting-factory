"""Local-only browser QA for v11. Start server/local.mjs with fresh ROOM_DATA, PORT 8182."""
from pathlib import Path
import json, os, urllib.request
from playwright.sync_api import sync_playwright
BASE=os.environ.get("LV_QA_URL","http://127.0.0.1:8182/")
OUT=Path("night-phases-qa");OUT.mkdir(exist_ok=True)
def call(d):
    req=urllib.request.Request(BASE+"api",json.dumps(d).encode(),{"Content-Type":"application/json"})
    r=json.load(urllib.request.urlopen(req));assert r["ok"],r;return r
with sync_playwright() as p:
    args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]
    opts={"headless":True,"args":args}
    if os.environ.get("CHROMIUM_PATH"):opts["executable_path"]=os.environ["CHROMIUM_PATH"]
    b=p.chromium.launch(**opts)
    host=b.new_page(viewport={"width":1440,"height":900});host.goto(BASE)
    host.get_by_role("button",name="Host a game").click();host.get_by_role("button",name="Create room").click()
    host.locator("#qr svg").wait_for();code=host.locator(".room-code").inner_text()
    clients=[];errors=[];host.on("pageerror",lambda x:errors.append(str(x)))
    for i in range(10):
        page=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1).new_page()
        page.on("pageerror",lambda x:errors.append(str(x)))
        page.goto(BASE+"?join="+code);page.locator("#name").fill(f"Villager {i+1}");page.get_by_role("button",name="Enter village").click();page.get_by_role("button",name="I'm ready").click();clients.append(page)
    host.wait_for_function("document.querySelector('[data-action=start]')?.disabled===false && document.querySelectorAll('.person').length===10")
    host.get_by_role("button",name="Begin the story").click()
    for pg in clients:pg.locator(".role h2").wait_for()
    roles=[pg.locator(".role h2").inner_text() for pg in clients]
    witch=clients[roles.index("Witch")];villager=clients[roles.index("Villager")];dead=villager
    wolves=[pg for pg,r in zip(clients,roles) if r=="Werewolf"]
    names=[f"Villager {i+1}" for i in range(10)]
    witchname=names[roles.index("Witch")];deadname=names[roles.index("Villager")];prey=names[roles.index("Seer")]
    def skip(n=1):
        for _ in range(n):host.locator('[data-action=skip]').click();host.wait_for_timeout(200)
    def phase(num):
        expected=f"Phase {num} of 2"
        host.locator(".chapter-phase").filter(has_text=expected).wait_for()
        for pg in clients:
            pg.locator(".phone-night-label").filter(has_text=expected).wait_for(timeout=10000)
            assert pg.evaluate("document.body.dataset.theme==='dark' && document.body.dataset.phaseTone==='night' && document.documentElement.scrollWidth<=innerWidth")
        assert host.locator(".host-phase .clock").is_visible()
        assert host.locator(".witch-controls,.role-art,.pack-votes").count()==0
        assert host.locator(".chapter-plaque h2").inner_text().startswith("NIGHT")
        if num==2:
            for pg,r in zip(clients,roles):
                if r!="Witch":
                    assert pg.locator(".witch-controls,.pack-votes").count()==0
                    assert "potion cabinet" not in pg.locator("body").inner_text().lower()
    def choose(pg,name,act):
        pg.locator(f'.choice[data-action={act}]').filter(has=pg.get_by_text(name,exact=True)).click()
    skip();host.locator('video[data-cinematic="role-reveal-ambient"]').wait_for()
    assert host.locator("video[data-cinematic=role-reveal-ambient]").evaluate("v=>v.loop&&v.muted")
    assert host.get_by_text("Your fate is sealed",exact=True).is_visible()
    assert all(pg.locator('video[data-cinematic="role-reveal-ambient"]').count()==0 for pg in clients)
    host.wait_for_function("document.querySelector('video[data-cinematic=role-reveal-ambient]')?.readyState>=2")
    skip(2);phase(1)
    assert host.locator(".eliminated-avatar").count()==0
    assert all(pg.locator(".eliminated-avatar").count()==0 for pg in clients)
    host.screenshot(path=str(OUT/"01-night-phase1-tv.png"));wolves[0].screenshot(path=str(OUT/"02-night-phase1-phone.png"),full_page=True)
    host.evaluate("window.__nightLoop=document.querySelector('video[data-cinematic=night-ambient]')")
    for w in wolves:choose(w,prey,"night")
    skip();phase(2)
    assert host.evaluate("window.__nightLoop===document.querySelector('video[data-cinematic=night-ambient]')")
    witch.locator(".witch-controls").wait_for();assert prey in witch.locator(".witch-controls").inner_text()
    host.locator('[data-action=pause]').click();host.get_by_role("button",name="Resume").wait_for()
    witch.wait_for_function("document.querySelector('.witch-controls button')?.disabled");witch.reload();phase(2)
    assert witch.locator(".witch-controls button[disabled]").count()>0
    host.reload();phase(2);host.get_by_role("button",name="Resume").click()
    host.screenshot(path=str(OUT/"03-night-phase2-tv.png"));witch.screenshot(path=str(OUT/"04-night-phase2-witch.png"),full_page=True)
    clients[roles.index("Protector")].screenshot(path=str(OUT/"05-night-phase2-waiting.png"),full_page=True)
    witch.get_by_role("button",name="Rescue target",exact=True).click();witch.get_by_role("button",name=deadname,exact=True).click()
    skip();host.locator(".witch-stage").wait_for()
    assert host.locator(".eliminated-avatar,.witch-tag").count()==0
    assert dead.locator(".eliminated-avatar").count()==0
    host.locator('[data-action=pause]').click();host.get_by_role("button",name="Resume").wait_for();host.reload()
    host.locator(".witch-stage").wait_for();assert host.locator(".witch-tag").count()==0
    host.get_by_role("button",name="Resume").click()
    host.locator(".witch-tag").wait_for(state="visible",timeout=17000)
    assert host.locator(".witch-tag").text_content()==deadname
    # Keep the revealed scene available during subsequent screenshot assertions;
    # extension cannot rewind the active elapsed clock or conceal the name.
    host.locator('[data-action=extend]').click()
    host.wait_for_function("document.querySelector('.host-phase .clock')?.textContent.includes('0:3')")
    assert host.locator(".witch-tag").is_visible()
    assert host.locator('audio[data-narration=host]').count()<=1
    assert host.evaluate("!document.querySelector('audio[data-narration=host]')?.getAttribute('src')")
    dead.get_by_text("Your story has ended").wait_for()
    host.screenshot(path=str(OUT/"witch-nameplate-tv.png"))
    assert host.locator(".person.dead").count()==1
    assert host.locator(".person.dead .eliminated-avatar").count()==1
    assert dead.locator(".spectator-panel .eliminated-avatar").count()==1
    assert dead.locator(".role-art.eliminated-avatar").count()==0
    assert all(pg.locator(".eliminated-avatar").count()==0 for pg in clients if pg!=dead)
    ring=host.locator(".eliminated-avatar");assert ring.evaluate("e=>getComputedStyle(e,'::after').backgroundImage.includes('eliminated-ring.svg')")
    assert ring.locator("img").evaluate("e=>getComputedStyle(e).opacity")==".72" or ring.locator("img").evaluate("e=>getComputedStyle(e).opacity")=="0.72"
    host.screenshot(path=str(OUT/"06-eliminated-roster-tv.png"),full_page=True);dead.screenshot(path=str(OUT/"07-eliminated-phone.png"),full_page=True)
    host.set_viewport_size({"width":360,"height":800});assert host.evaluate("document.documentElement.scrollWidth<=innerWidth");host.screenshot(path=str(OUT/"08-roster-mobile-tv.png"),full_page=True);host.set_viewport_size({"width":1440,"height":900})
    # Day 1 skip without a banishment; enter next night.
    skip(6);phase(1);skip();phase(2)
    assert witch.locator(".witch-controls").inner_text().count("Spent")==2
    assert witch.get_by_role("button",name="Rescue target").is_disabled()
    assert "Spent" not in host.locator(".stage").inner_text()
    host.screenshot(path=str(OUT/"09-witch-spent-tv.png"));witch.screenshot(path=str(OUT/"10-witch-spent-phone.png"),full_page=True)
    # Morning, discussion, vote; one public vote for witch, host closes.
    skip(3);wolves[0].get_by_role("heading",name="Who should be banished?").wait_for();choose(wolves[0],witchname,"vote");skip()
    host.locator(".verdict-film-stage").wait_for()
    witch.get_by_role("region",name="Verdict pending").wait_for()
    assert host.locator(".eliminated-avatar,.ballot-board,.host-roster").count()==0
    assert witch.locator(".eliminated-avatar").count()==0
    skip()
    host.locator(".verdict-result-stage").wait_for()
    witch.get_by_text("Your story has ended").wait_for();assert host.locator(".eliminated-avatar").count()==2
    assert witch.locator(".spectator-panel .eliminated-avatar").count()==1
    skip(2);phase(1);skip();phase(2)
    assert witch.locator(".witch-controls").count()==0
    assert witch.locator(".spectator-panel .eliminated-avatar").count()==1
    assert host.locator(".chapter-phase").inner_text()=="Phase 2 of 2 — Witch’s window"
    host.screenshot(path=str(OUT/"11-dead-witch-tv.png"));witch.screenshot(path=str(OUT/"12-dead-witch-phone.png"),full_page=True)
    assert not errors,errors
    print("PASS: 10 independent phones, actual roles, phase 1/2 both displays, private actions, pause/reconnect, persistent night ambient, eliminated-only ring, spent Witch, dead Witch, responsive.",flush=True)
    # Build small and legacy rooms using same local authoritative API. Restore
    # actual browser sessions with their own generated seat tokens.
    for count,rv in [(5,2),(6,2),(7,2),(8,1),(10,1),(8,2),(9,2)]:
        common={"rulesVersion":rv,"cinematicVersion":2}
        seed=call({"op":"create",**common});hs=seed["session"];seats=[]
        for i in range(count):
            r=call({"op":"join","code":hs["code"],"name":f"Seat {i+1}",**common});ps=r["session"];seats.append(ps);call({"op":"action","action":"ready","data":{"ready":True},**ps,**common})
        call({"op":"action","action":"start","data":{},**hs,**common})
        for _ in range(3):call({"op":"action","action":"skip","data":{},**hs,**common})
        def restore(s,kind):
            pg=b.new_page(viewport={"width":390 if kind=="player" else 1440,"height":844 if kind=="player" else 900})
            pg.add_init_script("localStorage.setItem("+json.dumps("last-village-"+kind)+","+json.dumps(json.dumps(s))+");")
            pg.goto(BASE+"?"+("join" if kind=="player" else "host")+"="+s["code"])
            return pg
        hh=restore(hs,"host");phone=restore(seats[0],"player")
        hh.locator(".chapter-phase").wait_for();phone.locator(".phone-night-label").wait_for()
        modern=count>=8 and rv==2
        assert ("Phase 1 of 2" in hh.locator(".chapter-phase").inner_text())==modern
        assert ("Phase 1 of 2" in phone.locator(".phone-night-label").text_content())==modern
        call({"op":"action","action":"skip","data":{},**hs,**common})
        if modern:hh.locator(".chapter-phase").filter(has_text="Phase 2 of 2").wait_for()
        else:hh.locator(".stage[data-scene]").wait_for();assert "Phase 2" not in hh.locator(".chapter-phase").inner_text()
        hh.close();phone.close()
        print("PASS:",count,"seats, rules",rv,"two-phase=",modern,flush=True)
    b.close()
