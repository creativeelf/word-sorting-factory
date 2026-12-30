"""TV-only role reveal loop: launch local server on port 8183 with private QA ROOM_DATA."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get("LV_QA_URL","http://127.0.0.1:8183/")
out=Path("oracle-qa");out.mkdir(exist_ok=True)
with sync_playwright() as p:
 opts={"headless":True,"args":["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}
 if os.environ.get("CHROMIUM_PATH"):opts["executable_path"]=os.environ["CHROMIUM_PATH"]
 b=p.chromium.launch(**opts);h=b.new_page(viewport={"width":1440,"height":900})
 errors=[];h.on("pageerror",lambda e:errors.append(str(e)))
 h.goto(base);h.get_by_role("button",name="Host a game").click();h.get_by_role("button",name="Create room").click();h.locator("#qr svg").wait_for()
 code=h.locator(".room-code").inner_text();phones=[]
 for i in range(5):
  q=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True).new_page()
  q.on("pageerror",lambda e:errors.append(str(e)));q.goto(base+"?join="+code)
  q.locator("#name").fill(f"Test Seat {i+1}");q.get_by_role("button",name="Enter village").click();q.get_by_role("button",name="I'm ready").click();phones.append(q)
 h.wait_for_function("document.querySelectorAll('.person').length===5 && !document.querySelector('[data-action=start]').disabled")
 assert h.locator('video[data-cinematic="role-reveal-ambient"]').count()==0
 h.get_by_role("button",name="Begin the story").click()
 h.locator('[data-action=skip]').click()
 h.get_by_role("heading",name="Your fate is sealed").wait_for()
 h.locator('[data-action=pause]').click();h.get_by_role("button",name="Resume").wait_for()
 v=h.locator('video[data-cinematic="role-reveal-ambient"]');v.wait_for()
 h.wait_for_function("document.querySelector('video[data-cinematic=role-reveal-ambient]')?.readyState>=2")
 assert v.evaluate("e=>e.loop && e.muted && e.autoplay && e.playsInline && e.duration>=7.9 && e.duration<=8.1")
 assert v.evaluate("e=>e.src.endsWith('/media/role-reveal.mp4') && e.poster.endsWith('/media/role-reveal.jpg')")
 assert h.locator(".host-roster .person").count()==5 and h.locator(".host-phase .clock").is_visible()
 assert "Check your phone. Do not reveal your secret role." in h.locator(".stage").inner_text()
 assert h.locator(".role-art,.pack-votes,.witch-controls").count()==0
 for q in phones:
  q.locator(".role-art").wait_for()
  assert q.locator(".role-art").count()==1 and q.locator('video[data-cinematic="role-reveal-ambient"]').count()==0
  assert q.evaluate("document.body.dataset.theme==='dark' && document.documentElement.scrollWidth<=innerWidth")
 h.evaluate("window.__oracle=document.querySelector('video[data-cinematic=role-reveal-ambient]'); window.__oracle.currentTime=7.6")
 h.wait_for_function("window.__oracle.currentTime<2 && !window.__oracle.paused",timeout=7000)
 h.wait_for_timeout(1800);assert h.evaluate("window.__oracle===document.querySelector('video[data-cinematic=role-reveal-ambient]')")
 h.screenshot(path=str(out/"01-oracle-live-tv.png"));phones[0].screenshot(path=str(out/"02-private-phone.png"),full_page=True)
 h.route("**/media/role-reveal.mp4",lambda r:r.abort())
 h.reload();h.get_by_role("heading",name="Your fate is sealed").wait_for()
 h.locator('video[data-cinematic="role-reveal-ambient"]').wait_for(state="hidden",timeout=8000)
 assert "role-reveal.jpg" in h.locator(".ambient-stage").evaluate("e=>getComputedStyle(e).backgroundImage")
 assert h.locator(".host-roster .person").count()==5 and h.locator(".host-phase .clock").is_visible()
 h.screenshot(path=str(out/"03-oracle-poster-fallback.png"))
 h.set_viewport_size({"width":390,"height":844});assert h.evaluate("document.documentElement.scrollWidth<=innerWidth")
 h.screenshot(path=str(out/"04-oracle-poster-mobile.png"),full_page=True)
 h.unroute("**/media/role-reveal.mp4");h.locator('[data-action=skip]').click()
 h.locator('[data-scene=nightfall]').wait_for();assert h.locator('video[data-cinematic="role-reveal-ambient"]').count()==0
 assert not errors,errors
 print("PASS: actual local 5 independent phone role cards unchanged, public TV loop only during role deal, decode/play/wrap, stable loop through polling, legacy poster fallback on forced media failure, timer/roster, responsive host, no role leaks, nightfall transition.")
 b.close()
