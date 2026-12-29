from playwright.sync_api import sync_playwright
from pathlib import Path
import time
base="http://127.0.0.1:8173/"
with sync_playwright() as p:
 b=p.chromium.launch(executable_path="/tmp/chromium",headless=True,args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
 desktop=b.new_context(viewport={"width":1440,"height":900})
 h=desktop.new_page();errors=[];h.on("pageerror",lambda x:errors.append(str(x)))
 h.goto(base);h.get_by_role("button",name="Solo test lab").click();h.locator(".lab-phone").nth(7).wait_for()
 h.screenshot(path="/tmp/last-village-lab.png",full_page=False)
 h.get_by_role("button",name="Begin the story").click();h.locator(".stage video").wait_for()
 h.get_by_role("button",name="Bots OFF").click()
 for i in range(70):
  if h.get_by_role("button",name="Play again").is_visible():break
  h.get_by_role("button",name="Advance / skip",exact=True).click()
 assert h.get_by_role("button",name="Play again").is_visible()
 print("Solo lab completed through victory with bots")
 h.get_by_role("button",name="Main menu").click();h.get_by_role("button",name="Host a game").click();h.get_by_role("button",name="Create room").click();h.locator("#qr svg").wait_for()
 code=h.locator(".room-code").inner_text();print("Room created with QR",code);h.screenshot(path="/tmp/last-village-host.png")
 clients=[]
 for i in range(10):
  c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1)
  page=c.new_page();page.on("pageerror",lambda x:errors.append(str(x)));page.goto(base+"?join="+code)
  page.locator("#name").fill("Villager "+str(i+1));page.get_by_role("button",name="Enter village").click();page.get_by_role("button",name="I'm ready").click();clients.append(page)
 h.get_by_role("button",name="Begin the story").wait_for();h.wait_for_function("document.querySelectorAll('.person').length===10 && document.querySelector('[data-action=start]').disabled===false")
 assert h.locator(".person").count()==10
 h.get_by_role("button",name="Begin the story").click();h.locator(".stage video").wait_for();h.wait_for_timeout(1000)
 h.screenshot(path="/tmp/last-village-intro.png")
 for page in clients:page.locator(".role h2").wait_for(timeout=10000)
 roles=[page.locator(".role h2").inner_text() for page in clients];assert roles.count("Werewolf")==2 and roles.count("Witch")==1 and roles.count("Minion")==1
 assert all(r not in h.locator("body").inner_text() for r in ["Werewolf","Seer","Healer"])
 clients[0].reload();clients[0].locator(".role h2").wait_for();assert clients[0].locator(".role h2").inner_text()==roles[0]
 for i in range(3):
  h.locator('[data-action=skip]').click();h.wait_for_timeout(600)
 clients[0].wait_for_timeout(1700);clients[0].screenshot(path="/tmp/last-village-phone.png")
 for i,page in enumerate(clients):
  page.wait_for_timeout(10)
  if roles[i] in ("Villager","Witch","Minion"):page.get_by_role("button",name="Rest",exact=True).click()
  else:page.locator(".choice").first.click()
 h.locator('[data-action=skip]').click();h.wait_for_timeout(1800)
 witch=clients[roles.index("Witch")];minion=clients[roles.index("Minion")]
 witch.locator(".witch-controls").wait_for();witch.get_by_role("button",name="Don't poison").click();witch.reload();witch.locator(".witch-controls").wait_for()
 assert minion.locator(".witch-controls").count()==0 and h.locator(".witch-controls").count()==0
 assert minion.get_by_text("Known werewolves (keep secret)",exact=False).is_visible()
 assert witch.locator(".role-art").evaluate("(el)=>el.complete&&el.naturalWidth===640")
 witch.screenshot(path="/tmp/last-village-witch-phone.png",full_page=True)
 assert witch.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
 h.locator('[data-action=skip]').click();h.wait_for_timeout(1000)
 assert h.locator(".stage").get_attribute("data-scene") in ["dawn_attack","dawn_attack_wolf","dawn_horror","dawn_safe"]
 print("10 independent phone sessions, secret role distribution, reconnect, night resolution verified")
 print("Browser errors",errors);assert not errors
 b.close()
