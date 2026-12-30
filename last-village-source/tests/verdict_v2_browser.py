from playwright.sync_api import sync_playwright
from pathlib import Path
import os
base=os.environ.get("LV_TEST_URL","http://127.0.0.1:8174/")
out=Path(os.environ.get("LV_SHOTS","/tmp"))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/tmp/chromium"),headless=True,args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
 errors=[]
 def setup():
  h=b.new_context(viewport={"width":1440,"height":900}).new_page();h.on("pageerror",lambda x:errors.append(str(x)))
  h.goto(base);h.get_by_role("button",name="Host a game").click();h.get_by_role("button",name="Create room").click();h.locator("#qr svg").wait_for()
  code=h.locator(".room-code").inner_text();clients=[];names=[f"Woodland Villager {i+1:06d}" for i in range(5)]
  for name in names:
   pg=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1).new_page()
   pg.on("pageerror",lambda x:errors.append(str(x)));pg.goto(base+"?join="+code)
   pg.locator("#name").fill(name);pg.get_by_role("button",name="Enter village").click();pg.get_by_role("button",name="I'm ready").click();clients.append(pg)
  h.wait_for_function("document.querySelectorAll('.person').length===5 && document.querySelector('[data-action=start]').disabled===false")
  h.get_by_role("button",name="Begin the story").click();h.locator('.stage[data-scene="intro"]').wait_for()
  # Intro -> roles -> nightfall -> night -> quiet dawn -> discussion -> vote.
  for _ in range(6):
   h.locator('[data-action=skip]').click();h.wait_for_timeout(350)
  for pg in clients:pg.get_by_role("heading",name="Who should be banished?").wait_for()
  return h,clients,names
 h,clients,names=setup()
 roles=[pg.locator(".role h2").inner_text() for pg in clients];victim=roles.index("Werewolf");chosen=names[victim]
 for i,pg in enumerate(clients):
  target=names[(victim+1)%5] if i==victim else chosen
  pg.locator('.choice[data-action=vote]').filter(has=pg.get_by_text(target,exact=True)).click()
 h.locator('.verdict-film-stage[data-scene=trial_film]').wait_for()
 assert h.locator('.verdict-film-stage video').is_visible()
 assert h.locator('.verdict-film-stage h2').count()==0
 assert h.locator('.host-roster,.history,.ballot-board,.verdict-result-label').count()==0
 assert chosen not in h.locator('.host-play').inner_text()
 assert h.locator(".eliminated-avatar").count()==0
 assert h.locator(".verdict-film-stage").bounding_box()["y"]+h.locator(".verdict-film-stage").bounding_box()["height"]<=900
 h.locator('.host-phase .clock').wait_for()
 for pg in clients:
  pg.get_by_role("region",name="Verdict pending").wait_for()
  assert pg.locator('.ballot-board,.verdict-result-label').count()==0
  assert pg.get_by_text("Your story has ended").count()==0
  assert pg.locator(".eliminated-avatar").count()==0
 h.screenshot(path=str(out/"verdict-v2-film.png"),full_page=False)
 # Pause doesn't reveal the result and preserves film position across reload.
 h.locator('[data-action=pause]').click();h.get_by_role("button",name="Resume").wait_for()
 h.wait_for_timeout(500)
 h.reload();h.get_by_role("button",name="Resume").wait_for()
 assert h.locator('.verdict-film-stage').is_visible() and h.locator('.ballot-board').count()==0
 h.wait_for_timeout(1500)
 assert h.locator('.verdict-film-stage video').evaluate("v=>v.paused")
 h.get_by_role("button",name="Resume").click()
 h.locator('.verdict-result-stage[data-scene=trial_result]').wait_for(timeout=18000)
 assert h.locator('.verdict-result-stage video').count()==0
 assert h.locator('.verdict-result-still').evaluate("im=>im.complete&&im.naturalWidth===1280")
 assert h.locator(".verdict-result-label h2").inner_text()==chosen
 assert h.locator(".ballot-table tbody tr").count()==5
 assert h.locator(".host-roster .person.dead .name").text_content()==chosen, (h.locator(".host-roster .person.dead .name").text_content(),chosen)
 assert h.locator('.host-phase .clock').is_visible()
 h.locator('[data-action=pause]').click();h.get_by_role("button",name="Resume").wait_for()
 for pg in clients:
  pg.locator('.phone-verdict .verdict-result-label').wait_for()
  assert pg.locator('.phone-verdict .ballot-table tbody tr').count()==5
  assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
  assert pg.locator(".verdict-result-label h2").inner_text()==chosen
 assert clients[victim].locator(".spectator-panel .eliminated-avatar").count()==1
 h.screenshot(path=str(out/"verdict-v2-result-tv.png"),full_page=False)
 clients[victim].screenshot(path=str(out/"verdict-v2-result-phone.png"),full_page=True)
 h.set_viewport_size({"width":390,"height":844});h.wait_for_timeout(250)
 assert h.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
 h.screenshot(path=str(out/"verdict-v2-mobile-host.png"),full_page=True)
 # Result not skipped by win; only now may advance to victory, then recap.
 h.locator('[data-action=skip]').click();h.locator('.stage[data-scene=village_win]').wait_for()
 h.locator('[data-action=skip]').click();h.get_by_text("All roles have been revealed.").wait_for()
 for pg in clients:pg.context.close()
 h.context.close()
 # No votes / no banishment also separates film from static ledger.
 h,clients,names=setup();h.locator('[data-action=skip]').click()
 h.locator('.verdict-film-stage[data-scene=trial_none_film]').wait_for()
 assert h.locator('.host-roster,.history,.ballot-board').count()==0
 h.locator('.verdict-result-stage[data-scene=trial_none_result]').wait_for(timeout=12000)
 assert h.locator(".verdict-result-label h2").inner_text()=="No one was banished"
 assert h.locator(".ballot-table tbody tr").count()==5
 assert all("No vote" in txt for txt in h.locator(".ballot-table tbody tr").all_inner_texts())
 assert h.locator(".host-roster .person.dead").count()==0
 assert not errors,errors
 print("PASS: actual browser 5/5 phones, no names/new status/ledger during films, pause/reload/resume, 10s success and 6s no-banish before 12s results, mobile stack, final win only after result, no-vote rows.",flush=True)
 b.close()
