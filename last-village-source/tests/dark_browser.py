from playwright.sync_api import sync_playwright
import os
from pathlib import Path
Path("dark-qa").mkdir(exist_ok=True)
base="http://127.0.0.1:8181/"
with sync_playwright() as p:
 b=p.chromium.launch(executable_path="/tmp/chromium",headless=True,args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
 desktop=b.new_context(viewport={"width":1440,"height":900});h=desktop.new_page();errors=[];h.on("pageerror",lambda x:errors.append(str(x)))
 h.goto(base)
 def dark(pg):
  assert pg.evaluate("document.body.dataset.theme")=="dark"
  assert pg.evaluate("getComputedStyle(document.body).colorScheme")=="dark"
  assert pg.evaluate("getComputedStyle(document.body).backgroundColor") in ("rgba(0, 0, 0, 0)","rgb(14, 23, 26)")
  assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
 dark(h);h.screenshot(path="dark-qa/home-tv.png")
 h.get_by_role("button",name="Join a village").click()
 dark(h);assert h.locator("#name").evaluate("e=>getComputedStyle(e).colorScheme")=="dark"
 assert h.locator("#name").evaluate("e=>getComputedStyle(e).backgroundColor")=="rgb(20, 35, 32)"
 h.screenshot(path="dark-qa/join-form-tv.png");h.get_by_role("button",name="Back").click()
 h.get_by_role("button",name="Solo test lab").click();dark(h)
 assert h.locator(".lab-phone").count()>0
 h.screenshot(path="dark-qa/solo-lobby.png");h.get_by_role("button",name="Main menu").click()
 h.get_by_role("button",name="Host a game").click();dark(h)
 h.get_by_role("button",name="Create room").click();h.locator("#qr svg").wait_for()
 assert h.locator("#qr").evaluate("el=>getComputedStyle(el).backgroundColor")=="rgb(255, 253, 246)"
 code=h.locator(".room-code").inner_text();print("Isolated room QR",code,flush=True)
 clients=[]
 for i in range(10):
  c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1)
  page=c.new_page();page.on("pageerror",lambda x:errors.append(str(x)));page.goto(base+"?join="+code)
  page.locator("#name").fill(f"Woodland Villager {i+1:06d}");page.get_by_role("button",name="Enter village").click();page.get_by_role("button",name="I'm ready").click();clients.append(page)
 h.wait_for_function("document.querySelectorAll('.person').length===10 && document.querySelector('[data-action=start]').disabled===false")
 assert h.evaluate("document.body.dataset.phaseTone")== "day";dark(h);[dark(q) for q in clients]
 h.screenshot(path="dark-qa/last-village-woodland-lobby.png",full_page=False)
 seats=h.locator(".roster .avatar").evaluate_all("(els)=>els.map(e=>[e.dataset.avatarSeat,e.querySelector('img')?.src])")
 assert len(seats)==10 and len(set(x[0] for x in seats))==10
 h.get_by_role("button",name="Begin the story").click();h.locator(".stage video").wait_for()
 for pg in clients:pg.locator(".role h2").wait_for(timeout=10000)
 roles=[pg.locator(".role h2").inner_text() for pg in clients];assert roles.count("Werewolf")==2 and "Minion" in roles
 assert h.locator(".roster .avatar").evaluate_all("(els)=>els.map(e=>[e.dataset.avatarSeat,e.querySelector('img')?.src])")==seats
 assert h.locator(".role-art").count()==0
 names=[f"Woodland Villager {i+1:06d}" for i in range(10)]
 w1,w2=[pg for pg,r in zip(clients,roles) if r=="Werewolf"]
 wolves=[i for i,r in enumerate(roles) if r=="Werewolf"]
 minion=clients[roles.index("Minion")];witch=clients[roles.index("Witch")];seer=clients[roles.index("Seer")];doctor=clients[roles.index("Healer")]
 prey=names[roles.index("Seer")];alternative=names[roles.index("Healer")]
 for i in range(3):
  h.locator('[data-action=skip]').click();h.wait_for_timeout(400)
 w1.locator(".pack-votes").wait_for();w2.locator(".pack-votes").wait_for()
 assert h.evaluate("document.body.dataset.phaseTone")=="night" and w1.evaluate("document.body.dataset.phaseTone")=="night";dark(h);dark(w1)
 assert h.locator(".chapter-plaque h2").inner_text()=="NIGHT 1"
 assert h.locator(".host-roster .avatar").evaluate_all("(els)=>els.map(e=>[e.dataset.avatarSeat,e.querySelector('img')?.src])")==seats
 assert h.locator(".role-art").count()==0
 h.screenshot(path="dark-qa/last-village-woodland-night-tv.png",full_page=False)
 w1.screenshot(path="dark-qa/last-village-woodland-night-phone.png",full_page=True)
 assert w1.locator(".pack-vote-status").inner_text()=="Not yet voted"
 def choose(pg,name,action="night"):
  pg.locator(f'.choice[data-action={action}]').filter(has=pg.get_by_text(name,exact=True)).click()
 def wait_status(pg,label):
  pg.wait_for_function("(label)=>document.querySelector('.pack-vote-status')?.textContent===label",arg=label,timeout=10000)
 choose(w2,prey);wait_status(w1,prey)
 choose(w2,alternative);wait_status(w1,alternative)
 w2.get_by_role("button",name="Abstain from hunt").click();wait_status(w1,"Abstained")
 w1.reload();wait_status(w1,"Abstained")
 assert minion.locator(".pack-votes").count()==0 and h.locator(".pack-votes").count()==0
 for pg,r in zip(clients,roles):
  if r!="Werewolf":assert pg.locator(".pack-votes").count()==0
 assert w1.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
 w1.screenshot(path="dark-qa/last-village-private-wolf-ballot.png",full_page=True)
 choose(w1,prey);wait_status(w2,prey);choose(doctor,alternative)
 h.locator('[data-action=skip]').click();witch.locator(".witch-controls").wait_for()
 assert prey in witch.locator(".witch-controls").inner_text()
 w1.locator(".pack-votes").wait_for(state="hidden");w2.locator(".pack-votes").wait_for(state="hidden")
 h.locator('[data-action=skip]').click()
 h.locator(".horror-stage").wait_for()
 assert h.evaluate("document.body.dataset.phaseTone")=="day";dark(h)
 assert h.locator(".horror-tag").text_content()==prey and len(prey)==24
 assert h.locator(".horror-tag").is_hidden()
 h.wait_for_timeout(2200);h.reload();h.locator(".horror-stage").wait_for()
 h.wait_for_function("!document.querySelector('.horror-tag').hidden || !document.querySelector('.horror-fallback').hidden",timeout=12500)
 media_status=h.locator(".horror-stage video").evaluate("v=>({time:v.currentTime,ready:v.readyState,error:v.error?.code||null,muted:v.muted})")
 assert media_status["muted"]
 if h.locator(".horror-tag").is_visible():
  assert media_status["time"]>=9.583
  assert h.locator(".horror-tag").evaluate("e=>e.scrollWidth<=e.clientWidth+2"), "24-character name overflow"
  print("Horror nameplate playing at",media_status,flush=True)
 else:
  assert h.locator(".horror-fallback").is_visible()
  print("Horror fallback visible; media status",media_status,flush=True)
 assert h.locator(".horror-stage").inner_text().find(prey)>=0
 h.screenshot(path="dark-qa/last-village-woodland-horror-nameplate.png",full_page=False)
 # The deterministic phase clock remains paused while verifying a failed asset
 # on a reconnected host. Rendering of the public result must still succeed.
 h.locator('[data-action=pause]').click();h.get_by_role("button",name="Resume").wait_for()
 h.route("**/media/dawn_horror.mp4",lambda route:route.abort())
 h.reload();h.locator(".horror-fallback").wait_for(state="visible",timeout=8000)
 assert prey in h.locator(".horror-fallback").inner_text()
 h.unroute("**/media/dawn_horror.mp4")
 print("Horror load failure fallback and paused reconnect passed",flush=True)
 seer.get_by_text("Your story has ended").wait_for()
 assert seer.locator(".role h2").inner_text()=="Seer"
 assert "Seer" not in h.locator(".stage").inner_text()
 assert h.locator(".person.dead").count()==1 and "Seer" not in h.locator(".person.dead").inner_text()
 assert "Seer" not in h.locator(".history").inner_text()
 h.screenshot(path="dark-qa/last-village-secret-dawn.png",full_page=True)
 h.locator('[data-action=skip]').click();h.locator('video[data-cinematic="council-ambient"]').wait_for()
 h.wait_for_function("document.querySelector('video[data-cinematic=council-ambient]').readyState>=2")
 assert h.locator('video[data-cinematic="council-ambient"]').evaluate("v=>v.loop&&v.muted")
 assert h.locator(".host-phase .clock").is_visible() and h.locator(".host-roster .person").count()==10
 h.screenshot(path="dark-qa/last-village-council-tv.png",full_page=False)
 h.locator('[data-action=skip]').click();w1.get_by_role("heading",name="Who should be banished?").wait_for()
 assert w1.evaluate("document.body.dataset.phaseTone")=="day";dark(h);dark(w1)
 assert h.locator(".chapter-plaque h2").inner_text()=="DAY 1"
 vote_video=h.locator('video[data-cinematic="vote-ambient"]')
 vote_video.wait_for();h.wait_for_function("document.querySelector('video[data-cinematic=vote-ambient]').readyState>=2")
 assert vote_video.evaluate("v=>v.loop&&v.muted&&v.duration>=12.9&&v.duration<13.1")
 assert vote_video.evaluate("v=>v.getAttribute('poster').endsWith('/media/vote-ballots.jpg')")
 assert h.locator(".host-phase .clock").is_visible() and h.locator(".host-roster .person").count()==10
 assert w1.locator('video[data-cinematic="vote-ambient"]').count()==0
 h.evaluate("""()=>{window.__voteVideo=document.querySelector('video[data-cinematic=vote-ambient]'); window.__voteVideo.currentTime=12.5}""")
 h.wait_for_function("window.__voteVideo.currentTime<1.5 && !window.__voteVideo.paused",timeout=6000)
 print("Vote loop playback and wrap passed",flush=True)
 w1.screenshot(path="dark-qa/last-village-woodland-day-phone.png",full_page=True)
 h.screenshot(path="dark-qa/last-village-woodland-day-tv.png",full_page=False)
 wolf1name=names[wolves[0]]
 # Force a 4-4-1 first-ballot tie; video DOM element must survive the runoff.
 alive=[(pg,name) for pg,r,name in zip(clients,roles,names) if r!="Seer"]
 others=[(pg,name) for pg,name in alive if name not in (wolf1name,alternative)]
 third=others[-1][1]
 targets={wolf1name:alternative,alternative:wolf1name}
 for n,(pg,name) in enumerate(others):
  targets[name]=wolf1name if n<3 else alternative if n<6 else others[0][1]
 for pg,name in alive:choose(pg,targets[name],"vote")
 h.get_by_role("heading",name="A final verdict").wait_for(timeout=15000)
 assert h.evaluate("window.__voteVideo===document.querySelector('video[data-cinematic=vote-ambient]')")
 assert h.locator(".host-phase .clock").is_visible()
 # Force media load failure while paused; static approved poster remains.
 h.locator('[data-action=pause]').click();h.get_by_role("button",name="Resume").wait_for()
 h.route("**/media/vote-ballots.mp4",lambda route:route.abort());h.reload()
 h.locator('video[data-cinematic="vote-ambient"]').wait_for(state="hidden",timeout=8000)
 assert 'vote-ballots.jpg' in h.locator(".ambient-stage").evaluate("e=>getComputedStyle(e).backgroundImage")
 assert h.locator(".host-phase .clock").is_visible() and h.locator(".host-roster .person").count()==10
 h.unroute("**/media/vote-ballots.mp4");h.reload();h.locator('video[data-cinematic="vote-ambient"]').wait_for();h.get_by_role("button",name="Resume").click()
 print("Runoff continuity, static vote poster, clock and roster on failure passed",flush=True)
 for pg,name in alive:choose(pg,alternative if name==wolf1name else wolf1name,"vote")
 h.get_by_role("heading",name="The Village Has Spoken").wait_for(timeout=15000)
 assert h.locator(".ballot-table tbody tr").count()==9;dark(h)
 assert "RUNOFF" in h.locator(".ballot-table").inner_text().upper()
 assert h.locator(".ballot-table").get_by_role("row").filter(has_text=wolf1name).count()>=8
 assert h.locator(".host-phase .clock").is_visible()
 assert 0 < int(h.locator(".host-phase .clock").inner_text().split(":")[1]) <= 10
 assert h.locator(".host-phase .clock").evaluate("el=>parseFloat(getComputedStyle(el).fontSize)")>=48
 h.locator('[data-action=pause]').click()
 h.locator(".host-phase .clock").wait_for()
 h.screenshot(path="dark-qa/last-village-woodland-verdict-tv.png",full_page=False)
 h.evaluate("scrollTo(0,document.body.scrollHeight)")
 assert h.locator(".host-phase").bounding_box()["y"]>=-2
 assert h.locator(".host-phase").bounding_box()["y"]<=2
 h.set_viewport_size({"width":390,"height":844});h.evaluate("scrollTo(0,0)")
 assert h.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
 assert h.locator(".host-phase .clock").is_visible()
 h.screenshot(path="dark-qa/last-village-woodland-verdict-mobile.png",full_page=True)
 h.set_viewport_size({"width":1440,"height":900})
 assert h.locator(".ballot-table").is_visible()
 assert "Werewolf" not in h.locator(".stage").inner_text() and wolf1name in h.locator(".stage").inner_text()
 assert "Werewolf" not in h.locator(".history").inner_text()
 assert all("Werewolf" not in x for x in h.locator(".person.dead").all_inner_texts())
 w1.get_by_text("Your story has ended").wait_for()
 assert w1.locator(".role h2").inner_text()=="Werewolf" and w1.locator(".pack-votes").count()==0
 assert not errors,errors
 assert h.locator(".roster .avatar img").evaluate_all("(els)=>els.every(e=>e.complete&&e.naturalWidth>0)"), "All neutral portraits must load"
 assert h.locator(".role-art").count()==0
 # Actual final-screen visual coverage is tested in solo mode below.
 solo=b.new_page(viewport={"width":1440,"height":900})
 solo.goto(base);solo.get_by_role("button",name="Solo test lab").click()
 solo.get_by_role("button",name="Begin the story").click();solo.get_by_role("button",name="Bots OFF").click()
 for _ in range(120):
  dark(solo)
  if solo.get_by_text("All roles have been revealed.").count():break
  solo.get_by_role("button",name="Fill choices").click()
  btn=solo.get_by_role("button",name="Advance / skip")
  if btn.is_enabled():btn.click()
 else:raise AssertionError("Solo simulation did not finish")
 dark(solo);solo.screenshot(path="dark-qa/final-solo.png")
 print("PASS: 10 mobile seats, current private teammate target changes + abstention/reconnect, no minion/host/dead leakage, night and trial role secrecy, own roles retained, 9 closed ballot rows, large sticky timer, desktop/mobile responsive; cinematic nameplate/fallback and reconnect.",flush=True)
 b.close()
