import {newRoom,join,command,view,botAct,tick,ROLES,SCENES,token,wolfFaction,ROLE_ORDER,validateRoleCounts} from "./engine.mjs?v=18";
import {createNarrator} from "./narration.mjs?v=1";
const app=document.querySelector("#app"),toastEl=document.querySelector("#toast");
const cfg=window.WEREWOLF_CONFIG||{}, endpoint=["localhost","127.0.0.1"].includes(location.hostname)?"/api":cfg.endpoint||"/api", online=!!cfg.endpoint||["localhost","127.0.0.1"].includes(location.hostname)||!location.hostname.endsWith("github.io");
let screen="home",session=null,current=null,lab=null,autoBots=false,preview=null,loading=false,lastSignature="",pollBusy=false,pollTimer=null,toastTimer=null,actionSerial=0;
const esc=(x)=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const path=(s)=>new URL(s,document.baseURI).href;
let labNarrationRun=0,skipNarrationRestore=false;
const getNarrationPreference=()=>{try{return localStorage.getItem("last-village-narration")!=="off"}catch{return true}};
const narrator=createNarrator({initialEnabled:getNarrationPreference(),makeAudio:()=>{const a=document.createElement("audio");a.hidden=true;a.dataset.narration="host";document.body.appendChild(a);return a},mediaURL:file=>path("media/narration/"+file),onStatus:()=>paintNarrationControl()});
function narrationControl(){const state=narrator.status(),label=state.blocked?"Enable narration":state.enabled?"Narration on":"Narration off";return button(label,"narration","ghost",`aria-pressed="${state.enabled&&!state.blocked}" aria-label="${label}"`)}
function paintNarrationControl(){const el=app.querySelector('[data-action="narration"]');if(!el)return;const state=narrator.status(),label=state.blocked?"Enable narration":state.enabled?"Narration on":"Narration off";el.textContent=label;el.setAttribute("aria-label",label);el.setAttribute("aria-pressed",String(state.enabled&&!state.blocked))}
function syncNarration(){
 if(screen==="host"&&current)narrator.sync(current,"host:"+current.code,{skipCurrent:skipNarrationRestore});
 else if(screen==="lab"&&lab)narrator.sync(view(lab,lab.hostToken),"lab:"+labNarrationRun,{skipCurrent:skipNarrationRestore});
 else narrator.sync(null,null);
 skipNarrationRestore=false;
 paintNarrationControl()
}

const media=k=>path("media/"+(k==="intro"?"intro-painterly-loop.jpg":k+".jpg"));
const isVerdictFilm=v=>v?.phase==="cinematic"&&["trial_film","trial_none_film"].includes(v.scene);
const isVerdictResult=v=>v?.phase==="cinematic"&&["trial_result","trial_none_result"].includes(v.scene);
function scenePoster(key){return SCENES[key]?.still?path("media/"+SCENES[key].still):key==="nightfall"?path("media/nightfall-transition.jpg"):key==="trial_none_film"?media("trial_none"):media(key)}
const names=["Rowan","Elara","Silas","Mira","Alden","Lyra","Bram","Iris","Finn","Wren"];
function notify(text){toastEl.textContent=text==="Seer, Healer and Witch are limited to one each."?"Seer, Protector and Witch are limited to one each.":text;toastEl.style.display="block";clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.style.display="none",3500)}
function nav(extra=""){return `<header class="nav"><div class="brand"><span class="crest">☾</span><span>THE LAST VILLAGE</span></div>${["host","lab"].includes(screen)?`<div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap">${extra}${narrationControl()}</div>`:extra||'<button class="ghost" data-action="home">Main menu</button>'}</header>`}
function button(name,act,style="",attrs=""){return `<button class="${style}" data-action="${act}" ${attrs}>${esc(name)}</button>`}
// Public appearances are deterministic by join order, never by secret role or team.
function avatar(p,v){const seat=Math.max(0,v?.players?.findIndex(q=>q.id===p.id)??0)%10+1;return `<span class="avatar${p.alive===false?" eliminated-avatar":""}" data-avatar-seat="${seat}"><span>${esc(p.name.slice(0,1).toUpperCase())}</span><img src="${path("ui/avatar-"+String(seat).padStart(2,"0")+".webp")}" alt="" aria-hidden="true" width="192" height="192" onerror="this.hidden=true"></span>`}
function chapterTone(v){return !v?"day":(["roles","night","night_witch"].includes(v.phase)||v.phase==="cinematic"&&["nightfall","wolves_win"].includes(v.scene)||v.phase==="finished"&&v.winner==="wolves")?"night":"day"}
// Both labels come exclusively from the public rule version, original seat count
// and current phase; never depend on individual role, survival or potion state.
function publicNightStep(v){
 if(!v||!(v.rulesVersion>=2)||!(v.roleConfigVersion===1?v.witchWindow:v.players.length>=8))return null;
 if(v.phase==="night")return {number:1,label:"Night actions",detail:v.roleConfigVersion===1?v.nightRoles.map(r=>ROLES[r].name).join(", "):"Werewolf, Seer, Protector"};
 if(v.phase==="night_witch")return {number:2,label:"Witch’s window",detail:""};
 return null;
}
function nightStepText(v){const step=publicNightStep(v);return step?`Phase ${step.number} of 2 — ${step.label}`:null}
function hostPhase(v,inLab){const night=chapterTone(v)==="night";return `<div class="host-phase ${inLab?"lab-host-phase":""}"><div class="host-phase-inner"><div class="phase-emblem"><span class="phase-emblem-icon" aria-hidden="true">${night?"☾":"☀"}</span><span>${night?"Lantern Watch":"Village Chronicle"}</span></div><div class="chapter-plaque"><div class="chapter-brand">THE LAST VILLAGE</div><h2>${v.round?(night?"NIGHT ":"DAY ")+v.round:"PROLOGUE"}</h2><div class="chapter-phase">${nightStepText(v)||phaseLabels[v.phase]||v.phase}</div></div><div class="clock-plaque">${v.deadline||v.paused!==null?`<div class="clock-label"><span aria-hidden="true">⌛</span> REMAINING</div>${timer(v)}`:""}</div></div></div>`}

function timer(v){return v.deadline||v.paused!==null?`<div class="clock" data-timer="${v.deadline||0}" data-paused="${v.paused??-1}">--:--</div>`:""}
const phaseLabels={lobby:"Gather the village",roles:"Discover your fate",night:"The village sleeps",night_witch:"The village sleeps",discussion:"The council speaks",vote:"Cast your verdict",runoff:"A final verdict",finished:"The tale is told",cinematic:"The story unfolds"};
function phaseInfo(v){return `<div class="phase-info"><div><div class="kicker">${v.round?"DAY "+v.round:"LOBBY"}</div><h3>${phaseLabels[v.phase]||v.phase}</h3></div>${timer(v)}</div>`}
function rolePanel(v){
 if(v.roleConfigVersion!==1||!v.rolePlan)return "";
 const c=v.rolePlan.counts,total=ROLE_ORDER.reduce((n,r)=>n+c[r],0),joined=v.players.length,balanced=total===joined,canEdit=joined>=5&&balanced;
 const tryChange=(r,d)=>{const next={...c,[r]:c[r]+d,villager:c.villager-d};try{validateRoleCounts(next);return true}catch{return false}};
 const cards=ROLE_ORDER.map(r=>`<div class="role-count-card ${wolfFaction(r)?"wolf-count":""}"><span>${esc(ROLES[r].name)}</span><div class="role-stepper">${r==="villager"?"":button("−","role-adjust","ghost",`aria-label="Remove ${ROLES[r].name}" data-role="${r}" data-delta="-1" ${canEdit&&tryChange(r,-1)?"":"disabled"}`)}<strong>${c[r]}</strong>${r==="villager"?"":button("+","role-adjust","ghost",`aria-label="Add ${ROLES[r].name}" data-role="${r}" data-delta="1" ${canEdit&&tryChange(r,1)?"":"disabled"}`)}</div></div>`).join("");
 return `<section class="panel role-config"><div class="kicker">Host controls · no assignments revealed</div><h3>Role setup <span class="pill">${v.rolePlan.custom?"CUSTOM":"AUTO"}</span></h3><p>${joined<5?"Default preview for 5 players. Adjust once at least 5 have joined.":balanced?`${total} roles · ${c.wolf+c.minion} Wolf team / ${total-c.wolf-c.minion} Village team`:`<strong>Deck has ${total} roles but ${joined} players joined. Reset to Auto to match.</strong>`}</p><div class="role-count-grid">${cards}</div><p class="note">Use + or − to swap a special role for an ordinary villager. Seer, Protector and Witch: maximum one each. The wolf team must start smaller than the village.</p>${button("Reset to automatic roles","role-auto","ghost")}</section>`;
}
function roster(v){return `<div class="roster">${v.players.map(p=>`<div class="person ${p.alive?"":"dead"} ${v.phase==="lobby"&&p.ready?"ready":""}">${avatar(p,v)}<span class="name">${esc(p.name)}</span><span class="status">${!p.alive?"Eliminated":v.phase==="lobby"?(p.ready?"Ready":"Joining"):"Alive"}${v.phase==="finished"&&p.role?" · "+esc(ROLES[p.role]?.name):""}</span>${v.host&&v.phase==="lobby"?button("Remove","remove","ghost",`data-id="${p.id}"`):""}</div>`).join("")}</div>`}
function roleCard(p,large=false){if(!p.role)return "";const r=ROLES[p.role];return `<section class="role ${p.role}${large?" role-reveal":""}"><div class="kicker">${esc(r.team)} allegiance</div><img class="role-art" src="${path("roles/"+(p.role==="doctor"?"protector":p.role)+".webp")}" alt="${esc(r.name)} portrait" width="640" height="640"><h2>${r.name}</h2><p>${r.desc}</p></section>`}
function summary(e){if(!e)return "";const people=e.people?.length?e.people:e.person?[e.person]:[];if(people.length)return people.map(p=>esc(p.name)).join(" · ")+(e.type==="night"?" — eliminated":" — banished");return e.type==="night"?"All villagers survived":e.type==="tie"?"The vote is tied":"No one was banished"}
function eventLog(v){return v.history?.length?`<div class="panel history"><div class="kicker">Village chronicle</div>${v.history.slice(-8).reverse().map(e=>`<div class="event">Day ${e.round} · ${e.type==="night"?"Dawn":e.type==="tie"?"Runoff":"Trial"} · ${summary(e)}</div>`).join("")}</div>`:""}
const integratedScenes=new Set(["intro","nightfall","dawn_safe","dawn_horror","dawn_witch","dawn_attack_wolf","trial","trial_none","village_win","wolves_win"]);
const loopScenes=new Set(["intro","dawn_safe"]);
function renderHorror(data,round){
 const name=String(data?.person?.name??"").slice(0,24);
 const size=Math.min(4.2,80/Math.max(1,Array.from(name).length));
 return `<section class="stage horror-stage" data-scene="dawn_horror" data-personalized="${Boolean(name)}" style="background-image:url('${media("dawn_horror")}')"><video data-cinematic="dawn_horror" src="${path("media/dawn_horror.mp4")}" poster="${media("dawn_horror")}" muted autoplay playsinline preload="auto"></video>${name?`<div class="horror-tag" hidden style="--name-size:${size}cqw">${esc(name)}</div><div class="horror-fallback" hidden><div class="kicker">THE MORNING BELL</div><h2>${esc(name)} — eliminated</h2></div>`:""}</section>`;
}
function renderWitch(data){
 const name=String(data?.person?.name??"").slice(0,24),size=Math.min(3.8,58/Math.max(1,Array.from(name).length)),poster=scenePoster("dawn_witch");
 return `<section class="stage horror-stage witch-stage" data-scene="dawn_witch" data-personalized="${Boolean(name)}" style="background-image:url('${poster}')"><video data-cinematic="dawn_witch" src="${path("media/dawn_witch.mp4")}" poster="${poster}" muted autoplay playsinline preload="auto"></video>${name?`<div class="horror-tag witch-tag" hidden style="--name-size:${size}cqw">${esc(name)}</div><div class="horror-fallback" hidden><div class="kicker">THE MORNING BELL</div><h2>${esc(name)} — eliminated</h2></div>`:""}</section>`;
}
function renderVerdictFilm(key){
 const video=SCENES[key].video,poster=scenePoster(key);
 return `<section class="stage verdict-film-stage" data-scene="${key}" aria-label="Verdict cinematic"><video data-cinematic="${key}" src="${path("media/"+video+".mp4")}" poster="${poster}" muted autoplay playsinline preload="auto"></video></section>`
}
function renderVerdictResult(key,data){
 const name=data?.person?.name,none=key==="trial_none_result";
 return `<section class="stage verdict-result-stage" data-scene="${key}"><img class="verdict-result-still" src="${scenePoster(key)}" alt="Final frame of the verdict film"><div class="verdict-result-label"><div class="verdict-result-kicker">${none?"THE VERDICT":"THE VILLAGE HAS SPOKEN"}</div><h2>${none?"No one was banished":name?esc(name):"Banishment verdict"}</h2>${!none&&name?'<p>Banished</p>':""}</div></section>`
}
function renderScene(key,data,round){if(["trial_film","trial_none_film"].includes(key))return renderVerdictFilm(key);if(["trial_result","trial_none_result"].includes(key))return renderVerdictResult(key,data);if(key==="dawn_horror")return renderHorror(data,round);if(key==="dawn_witch")return renderWitch(data);const s=SCENES[key];const poster=key==="nightfall"?path("media/nightfall-transition.jpg"):media(key);return `<section class="stage" data-scene="${key}" style="background-image:url('${poster}');background-size:cover;background-position:center"><video data-cinematic="${key}" src="${path("media/"+(key==="intro"?"intro-painterly-loop.mp4":key==="nightfall"?"nightfall-transition.mp4":s.video+".mp4"))}" poster="${poster}" muted autoplay playsinline preload="auto"${loopScenes.has(key)?" loop":""}></video><div class="kicker">${round?"CHAPTER "+round:"PROLOGUE"} · THE LAST VILLAGE</div><h2>${s.title}</h2><p>${s.line}</p>${data?.person?`<h3>${summary(data)}</h3>`:""}${integratedScenes.has(key)?"":`<div class="pill">Cinematic placeholder</div>`}</section>`}
function ballotBoard(data){
 const rounds=data?.ballots||[];
 if(!rounds.length)return "";
 const voters=[...new Map(rounds.flatMap(r=>r.rows.map(x=>[x.voter.id,x.voter]))).values()];
 return `<section class="panel ballot-board" aria-label="Closed daytime ballots"><div class="kicker">Public verdict · voting closed</div><h3>Who voted for whom</h3><div class="ballot-table-wrap"><table class="ballot-table"><thead><tr><th scope="col">Villager</th>${rounds.map(r=>`<th scope="col">${r.kind==="runoff"?"Runoff":rounds.length>1?"First vote":"Voted for"}</th>`).join("")}</tr></thead><tbody>${voters.map(p=>`<tr><th scope="row">${esc(p.name)}</th>${rounds.map(r=>{const row=r.rows.find(x=>x.voter.id===p.id);return `<td class="${row?.target?"cast":"no-vote"}">${row?row.target?esc(row.target.name):"No vote":"—"}</td>`}).join("")}</tr>`).join("")}</tbody></table></div></section>`;
}
function hostStage(v){
 const board=v.phase==="cinematic"&&["trial","trial_none","trial_result","trial_none_result"].includes(v.scene)?ballotBoard(v.sceneData):"";
 return board?`<div class="verdict-layout">${stage(v)}${board}</div>`:stage(v)
}
function stage(v){if(v.phase==="cinematic")return renderScene(v.scene,v.sceneData,v.round);const backdrop=v.phase==="roles"?media("role-reveal"):v.phase==="finished"?media(v.winner==="village"?"village_win":"wolves_win"):v.phase==="discussion"?media("council"):["vote","runoff"].includes(v.phase)?media("vote-ballots"):path("ui/"+chapterTone(v)+"-village.webp");
  const lines={roles:["Your fate is sealed","Check your phone. Do not reveal your secret role."],night:["The village sleeps","All players look at their phones and quietly complete the night phase."],night_witch:["The village sleeps","All players look at their phones and quietly complete the night phase."],discussion:["The council speaks","Discuss the night’s events. Who among you is the werewolf?"],vote:["Cast your verdict","Vote privately on your phone. The verdict is revealed once voting closes."],runoff:["A final verdict","The vote was tied. Choose from the remaining nominees on your phone."],finished:[v.winner==="village"?"The Village Wins":"The Wolves Win","The story has ended. Reveal your true allegiances."]};
  const step=publicNightStep(v);const [title,line]=step?[step.number===1?"Night actions":"Witch’s window",step.number===1?`${step.detail}: quietly make your choices on your phones. Everyone else, stay silent.`:"Keep your phone private and stay silent until dawn."]:(lines[v.phase]||["The Last Village","Gather your villagers."]);
  return `<section class="stage ambient-stage" style="background-image:url('${backdrop}');background-size:cover;background-position:center">${v.phase==="roles"?`<video data-cinematic="role-reveal-ambient" src="${path("media/role-reveal.mp4")}" poster="${media("role-reveal")}" muted autoplay playsinline loop preload="auto" onerror="this.hidden=true"></video>`:["night","night_witch"].includes(v.phase)?`<video data-cinematic="night-ambient" src="${path("media/nightfall.mp4")}" poster="${media("nightfall")}" muted autoplay playsinline loop preload="auto"></video>`:v.phase==="discussion"?`<video data-cinematic="council-ambient" src="${path("media/council.mp4")}" poster="${media("council")}" muted autoplay playsinline loop preload="auto"></video>`:["vote","runoff"].includes(v.phase)?`<video data-cinematic="vote-ambient" src="${path("media/vote-ballots.mp4")}" poster="${media("vote-ballots")}" muted autoplay playsinline loop preload="auto" onerror="this.hidden=true"></video>`:""}<div class="kicker">CHAPTER ${v.round}</div><h2>${title}</h2><p>${line}</p>${["vote","runoff"].includes(v.phase)?`<span class="pill">${v.voted} / ${v.players.filter(p=>p.alive).length} votes received</span>`:""}</section>`
}
function host(v,inLab=false){const count=v.players.length,ready=v.players.filter(x=>x.ready).length,joinURL=new URL(location.href);joinURL.search="";joinURL.hash="";joinURL.searchParams.set("join",v.code);
 if(v.phase==="lobby")return `<div class="lobby-layout"><section class="panel center"><div class="kicker">Gather your villagers</div><h2>Scan to join</h2><div class="room-code">${v.code}</div>${inLab?'<p>Simulation room • no network</p>':`<div class="qr" id="qr" data-url="${esc(joinURL.href)}"></div><p>Point your phone camera at the QR code</p>${button("Copy join link","copy","ghost",`data-url="${esc(joinURL.href)}"`)}`}</section><section class="panel"><div class="kicker">Before the moon rises</div><h2>${count} / 10 villagers</h2><p>${ready} ready. At least five players required.</p>${roster(v)}<div class="actions">${button("Begin the story","start","primary",count<5||!v.players.every(x=>x.ready)||(v.rolePlan&&ROLE_ORDER.reduce((sum,r)=>sum+v.rolePlan.counts[r],0)!==count)?"disabled":"")}</div></section></div>${rolePanel(v)}${inLab?"":`<div class="panel"><h3>Round timing</h3><div class="grid"><div><label>Night (seconds)</label><input data-setting="night" type="number" min="15" max="180" value="${v.settings.night}"></div><div><label>Discussion (seconds)</label><input data-setting="discussion" type="number" min="30" max="600" value="${v.settings.discussion}"></div><div><label>Voting (seconds)</label><input data-setting="vote" type="number" min="15" max="120" value="${v.settings.vote}"></div></div><p>${button("Save timing","settings","ghost")}</p></div>`}`;
 return `<div class="host-play">${hostPhase(v,inLab)}${hostStage(v)}${isVerdictFilm(v)?"":`<div class="host-roster">${roster(v)}</div>`}<div class="actions" style="margin:14px 0">${v.phase!=="finished"?`${v.paused!==null?button("Resume","resume"):button("Pause","pause")}${button("+30 sec","extend","ghost",v.paused!==null?"disabled":"")}${button(v.phase==="cinematic"?"Skip cinematic":"Advance phase","skip","primary")}`:button("Play again","reset","primary")}</div>${v.phase==="finished"?'<div class="panel center"><h3>All roles have been revealed.</h3><p>Start a new game with the same villagers.</p></div>':""}${isVerdictFilm(v)?"":eventLog(v)}</div>`
}
function choices(v,p,kind){const isNight=kind==="night";let list=v.players.filter(x=>x.alive&&(isNight?(p.role==="wolf"?!p.pack.includes(x.id):p.role==="seer"?x.id!==p.id:true):x.id!==p.id&&(v.phase!=="runoff"||v.runoff.includes(x.id))));
 const selected=isNight?p.action:p.vote;
 return `<div class="choices">${list.map(x=>`<button class="choice ${selected===x.id?"selected":""}" data-action="${kind}" data-target="${x.id}" data-player="${p.id}" ${v.paused!==null?"disabled":""}>${avatar(x,v)}<span>${esc(x.name)}${selected===x.id?" ✓":""}</span></button>`).join("")}${isNight&&p.role==="wolf"?`<button class="choice ${selected==="abstain"?"selected":""}" data-action="night" data-abstain="true" data-player="${p.id}" ${v.paused!==null?"disabled":""}><span>Abstain from hunt${selected==="abstain"?" ✓":""}</span></button>`:""}</div>${selected?'<p class="success">Choice received. You can change it until time expires.</p>':"<small>Tap a name to confirm your choice.</small>"}`
}
function packVotes(v,p){
 const votes=p.packVotes||[];
 if(p.role!=="wolf"||!p.alive||v.phase!=="night"||!votes.length)return "";
 return `<div class="pack-votes" aria-live="polite"><div class="kicker">Pack only · live choices</div><div class="pack-vote-list">${votes.map(x=>{
 const mate=v.players.find(q=>q.id===x.id),target=v.players.find(q=>q.id===x.targetId);
 const label=x.status==="abstained"?"Abstained":x.status==="target"&&target?target.name:"Not yet voted";
 return `<div class="pack-vote-row" data-packmate="${esc(x.id)}"><span>${esc(mate?.name||"Packmate")}</span><strong class="pack-vote-status ${x.status==="target"?"cast":""}">${esc(label)}</strong></div>`
 }).join("")}</div></div>`;
}
function witchChoices(v,p){
 const action=p.witchAction||{rescue:false,poison:null},potions=p.potions||{},victim=v.players.find(x=>x.id===p.huntVictim),disabled=v.paused!==null?"disabled":"";
 const ctl=(label,rescue,poison,active=false,extra="")=>button(label,"witch",active?"choice selected":"choice",`data-player="${p.id}" data-rescue="${rescue}" data-poison="${poison??""}" ${disabled} ${extra}`);
 return `<section class="panel witch-controls"><div class="kicker">Your eyes only</div><h3>The potion cabinet</h3><p>${victim?`The wolves targeted <strong>${esc(victim.name)}</strong>.`:"The wolves did not agree on a target."} You may use either, both, or neither potion. Choices lock at dawn.</p>
 <h4>Rescue · ${potions.rescue?"1 remaining":"Spent"}</h4><p>Save the wolves’ target, even yourself. A potion is spent if used, including if the target was already protected.</p><div class="choices">${ctl("Don't rescue",false,action.poison,!action.rescue)}${ctl("Rescue target",true,action.poison,action.rescue,potions.rescue&&victim?"":"disabled")}</div>
 <h4>Poison · ${potions.poison?"1 remaining":"Spent"}</h4><p>Poison another living player. The protector cannot block it.</p><div class="choices">${ctl("Don't poison",action.rescue,null,!action.poison)}${potions.poison?v.players.filter(x=>x.alive&&x.id!==p.id).map(x=>ctl(x.name,action.rescue,x.id,action.poison===x.id)).join(""):""}</div><p class="success">Selected choices are saved automatically.</p></section>`;
}
function player(v,inLab=false){const p=v.own;if(!p)return "";
 const step=publicNightStep(v);const night=["night","night_witch"].includes(v.phase);
 const head=`<div class="phase-info${night?" night-phase-info":""}"><div class="phone-phase-copy"><div class="kicker">ROOM ${v.code}</div><h3>${esc(p.name)}</h3>${night?`<div class="phone-night-label">Night ${v.round}${step?` · Phase ${step.number} of 2`:""}</div><div class="phone-night-title">${step?step.label:"Night actions"}</div>${step?.detail?`<div class="phone-night-detail">${step.detail}</div>`:""}`:""}</div>${timer(v)}</div>`;
 if(v.phase==="lobby")return head+`<section class="panel center"><div class="kicker">The village gathers</div><h2>Hello, ${esc(p.name)}</h2><p>Wait for everyone to join. Your role will appear when the story begins.</p>${button(p.ready?"✓ Ready — tap to undo":"I'm ready","ready",p.ready?"ghost":"primary",`data-player="${p.id}" data-ready="${!p.ready}"`)}</section>`;
 if(v.phase==="finished")return head+`<section class="panel center"><h2>${v.winner==="village"?"The village wins":"The wolves win"}</h2><p>${wolfFaction(p.role)===(v.winner==="wolves")?"Your team won!":"Your team was defeated."}</p></section>${roleCard(p)}`;
 if(isVerdictFilm(v))return head+`<section class="panel center" aria-label="Verdict pending"><h2>The story unfolds</h2><p>Watch the shared screen. The verdict will be revealed shortly.</p></section>`;
 if(isVerdictResult(v))return head+`<div class="phone-verdict">${hostStage(v)}</div>`+(!p.alive?`<section class="panel center spectator-panel">${avatar(v.players.find(x=>x.id===p.id)||p,v)}<h2>Your story has ended</h2><p>Keep your secrets and watch the shared screen.</p></section>`:"");
 if(!p.alive)return head+`<section class="panel center spectator-panel">${avatar(v.players.find(x=>x.id===p.id)||p,v)}<div class="kicker">Spectator</div><h2>Your story has ended</h2><p>You're out of the game. Watch the TV, but keep secret information to yourself.</p></section>${roleCard(p)}`;
 let input="";
 if(v.phase==="night"){
  if(["villager","minion","witch"].includes(p.role))input=`<section class="panel center"><h3>Rest until dawn</h3><p>Stay silent. The night will pass on its own.</p>${button(p.action?"✓ Resting":"Rest","night",p.action?"ghost":"primary",`data-player="${p.id}" ${p.action||v.paused!==null?"disabled":""}`)}</section>`;
  else input=`<section class="panel night-panel"><div class="kicker">Lantern watch</div><h3>${p.role==="wolf"?"Choose your prey":p.role==="seer"?"Who do you investigate?":"Who do you protect?"}</h3>${p.role==="wolf"?packVotes(v,p):""}${choices(v,p,"night")}</section>`;
 }else if(v.phase==="night_witch"){
  if(p.role==="witch")input=witchChoices(v,p);
  else input=`<section class="panel center"><h3>Rest until dawn</h3><p>Stay silent. The night will pass on its own.</p></section>`;
 }else if(["vote","runoff"].includes(v.phase)){input=`<section class="panel vote-panel"><div class="kicker">Village chronicle</div><h3>${v.phase==="runoff"?"Break the tie":"Who should be banished?"}</h3>${choices(v,p,"vote")}</section>`}
 else if(v.phase==="discussion")input=`<section class="panel center"><h3>Talk to your village</h3><p>Accuse, defend and deliberate in person. Voting begins when the timer ends.</p></section>`;
 else input=`<section class="panel center"><h3>${phaseLabels[v.phase]}</h3><p>${v.phase==="roles"?"Read your role and keep it secret.":"Look at the shared screen."}</p></section>`;
 const pack=wolfFaction(p.role)&&p.pack.some(id=>id!==p.id)?`<p class="note">${p.role==="minion"?"Known werewolves (keep secret)":"Your pack"}: ${v.players.filter(x=>p.pack.includes(x.id)&&x.id!==p.id).map(x=>esc(x.name)).join(", ")}</p>`:"";
 const visions=p.visions.length?`<section class="panel"><h3>Private visions</h3>${p.visions.map(x=>`<p>Night ${x.round}: <strong>${esc(x.name)}</strong> is ${x.wolf?"a werewolf":"not a werewolf"}.</p>`).join("")}</section>`:"";
 return head+roleCard(p,v.phase==="roles"||v.scene==="intro")+pack+input+visions;
}
function home(){return nav('<span class="pill">5–10 players · 20–30 min</span>')+`<section class="hero"><div class="hero-inner"><div class="kicker">A cinematic social deduction game</div><h1>THE LAST<br>VILLAGE</h1><div class="subtitle">Trust no one. Survive the night.</div><p>A curse haunts the kingdom. One screen tells the story. Every phone holds a secret.</p><div class="actions">${button("Host a game","host-form","primary")}${button("Join a village","join-form")}${button("Solo test lab","lab","ghost")}</div></div></section><main class="container"><div class="grid"><article class="panel"><div class="kicker">I · The night</div><h3>Hidden allegiances</h3><p>Wolves hunt, the protector protects, the seer investigates. In larger villages, the witch and minion join the secret struggle.</p></article><article class="panel"><div class="kicker">II · The day</div><h3>Speak and suspect</h3><p>Discuss what happened, decide whom to trust, and cast your verdict.</p></article><article class="panel"><div class="kicker">III · The story</div><h3>A cinematic reckoning</h3><p>Your choices change the next scene. Only one faction inherits the village.</p></article></div></main><div class="footer">THE LAST VILLAGE · PARTY EDITION</div>`}
function form(k){const joinCode=new URLSearchParams(location.search).get("join")||"";return nav()+`<main class="container"><section class="panel form"><div class="kicker">${k==="host-form"?"Host screen":"Player controller"}</div><h2>${k==="host-form"?"Create a village":"Join a village"}</h2>${k==="host-form"?'<p>Open this screen on a TV or laptop, then scan its QR code with each player’s phone.</p>':`<label for="code">Room code</label><input id="code" maxlength="6" autocapitalize="characters" autocomplete="off" value="${esc(joinCode)}" placeholder="ABC234"><label for="name">Your nickname</label><input id="name" maxlength="24" autocomplete="nickname" placeholder="Name"> `}<div class="actions">${button(k==="host-form"?"Create room":"Enter village",k==="host-form"?"create":"join","primary",loading?"disabled":"")}${button("Back","home","ghost")}</div>${!online?'<p class="note">Live server is not configured on this deployment. Solo lab works offline.</p>':""}</section></main>`}
function labView(){if(!lab)return "";const hv=view(lab,lab.hostToken);return nav('<span class="pill">SOLO LAB · SECRETS VISIBLE</span>')+`<main class="container"><div class="lab-controls"><label style="margin:0">Villagers</label><select id="sim-count">${[5,6,7,8,9,10].map(n=>`<option ${n===lab.players.length?"selected":""}>${n}</option>`).join("")}</select>${button("New simulation","lab-reset")}${button(autoBots?"Bots ON":"Bots OFF","bots",autoBots?"primary":"ghost")}${button("Fill choices","fill")}${button("Advance / skip","skip","primary",hv.phase==="lobby"||hv.phase==="finished"?"disabled":"")}${button("Main menu","home","ghost")}</div><div class="kicker">Shared display</div>${host(hv,true)}<div class="lab-heading"><h2>Simulated phones</h2><span class="pill">All roles visible only here</span></div><div class="lab-grid">${lab.players.map(p=>`<article class="lab-phone">${player(view(lab,p.token),true)}</article>`).join("")}</div><div class="lab-heading"><h2>Cinematic previews</h2></div><p>Preview any cinematic without advancing the game.</p><div class="scene-gallery">${Object.entries(SCENES).map(([k,s])=>`<button data-action="preview" data-key="${k}"><img src="${scenePoster(k)}" alt=""><span>${esc(s.title)}</span></button>`).join("")}</div>${preview?`<div class="panel" id="scene-preview">${renderScene(preview,null,0)}${button("Close preview","close-preview","ghost")}</div>`:""}</main>`}
function render(force=false){
 let content,signature=JSON.stringify([screen,current,lab,autoBots,preview,loading]);if(!force&&signature===lastSignature){updateTimers();return}lastSignature=signature;
 // Preserve playback across unrelated state updates within the same cinematic.
 const oldVideo=app.querySelector(".stage video"),oldKey=oldVideo?.dataset.cinematic;
 document.body.dataset.phaseTone=chapterTone(screen==="lab"?lab:current);document.body.dataset.screen=screen;
 if(screen==="home")content=home();else if(screen.endsWith("-form"))content=form(screen);else if(screen==="lab")content=labView();else if(screen==="host"&&current)content=nav(`<span class="pill">ROOM ${esc(current.code)}</span>`)+`<main class="container">${host(current)}</main>`;else if(screen==="player"&&current)content=nav('<span class="pill">PRIVATE CONTROLLER</span>')+`<main class="phone">${player(current)}</main>`;else content=home();
 app.innerHTML=content;
 const newVideo=app.querySelector(".stage video");if(newVideo&&oldVideo&&newVideo.dataset.cinematic===oldKey&&(oldVideo.currentTime<oldVideo.duration||integratedScenes.has(oldKey)||["trial_film","trial_none_film"].includes(oldKey)||oldVideo.loop)){newVideo.replaceWith(oldVideo)}
 const qr=app.querySelector("#qr");if(qr){try{const q=window.qrcode(0,"M");q.addData(qr.dataset.url);q.make();qr.innerHTML=q.createSvgTag({cellSize:5,margin:3,scalable:true})}catch{qr.textContent="Use the room code above";}}
 // Settings inputs should not be re-rendered while the user is editing.
 updateTimers();
}
// Playback is only presentation. Server/solo phase clock still advances if
// autoplay fails, the browser reconnects late, or a host skips the scene.
function updateHorror(){
 const stage=app.querySelector('.horror-stage:not(.witch-stage)[data-personalized="true"]');
 if(!stage)return;
 const video=stage.querySelector("video"),tag=stage.querySelector(".horror-tag"),fallback=stage.querySelector(".horror-fallback");
 const clock=app.querySelector(".host-phase [data-timer]");
 if(!video||!tag||!fallback||!clock)return;
 if(!video.dataset.mounted)video.dataset.mounted=String(Date.now());
 const paused=+clock.dataset.paused,remaining=paused>=0?paused:Math.max(0,+clock.dataset.timer-Date.now());
 if(video.readyState>=1&&Number.isFinite(video.duration)){
  const elapsed=Math.max(0,SCENES.dawn_horror.duration-remaining/1000);
  if(elapsed>video.currentTime+1.5&&!video.ended)video.currentTime=Math.min(elapsed,video.duration-.05);
 }
 if(paused>=0){if(!video.paused)video.pause()}
 else if(video.paused&&!video.ended&&!video.error&&!video.dataset.playBlocked&&!video.dataset.playPending){
  video.dataset.playPending="1";video.play().catch(()=>{video.dataset.playBlocked="1"}).finally(()=>{delete video.dataset.playPending});
 }
 const visible=video.readyState>=2&&video.currentTime>=9.583;
 tag.hidden=!visible;
 if(visible&&tag.clientWidth&&tag.dataset.fitWidth!==String(tag.clientWidth)){
  tag.style.fontSize="";tag.dataset.fitWidth=String(tag.clientWidth);
  if(tag.scrollWidth>tag.clientWidth){const px=parseFloat(getComputedStyle(tag).fontSize);tag.style.fontSize=Math.max(7,px*(tag.clientWidth-5)/tag.scrollWidth)+"px"}
 }
 fallback.hidden=visible||!(video.error||video.dataset.playBlocked||Date.now()-Number(video.dataset.mounted)>1700&&video.readyState<2||remaining<1800&&video.currentTime<9.583);
}
// Synchronize the film with its authoritative, pause-aware elapsed clock.
function updateVerdictFilm(){
 const v=screen==="lab"?lab:current;
 if(!isVerdictFilm(v)||!v.verdictFilmClock)return;
 const video=app.querySelector(".verdict-film-stage video");
 if(!video)return;
 const c=v.verdictFilmClock,elapsed=(c.elapsedMs+(c.startedAt==null?0:Math.max(0,Date.now()-c.startedAt)))/1000;
 if(video.readyState>=1&&Number.isFinite(video.duration)){
  const t=Math.min(Math.max(0,video.duration-.04),elapsed);
  if(Math.abs(t-video.currentTime)>.75&&!video.seeking&&!video.ended)video.currentTime=t;
 }
 if(v.paused!==null){if(!video.paused)video.pause()}
 else if(video.paused&&!video.ended&&!video.error&&!video.dataset.playBlocked&&!video.dataset.playPending){
  video.dataset.playPending="1";video.play().catch(()=>{video.dataset.playBlocked="1"}).finally(()=>{delete video.dataset.playPending});
 }
}
function updateWitch(){
 const v=screen==="lab"?lab:current,stage=app.querySelector(".witch-stage");
 if(!stage||v?.scene!=="dawn_witch"||!v.witchFilmClock)return;
 const video=stage.querySelector("video"),tag=stage.querySelector(".witch-tag"),fallback=stage.querySelector(".horror-fallback"),c=v.witchFilmClock;
 if(!video.dataset.mounted)video.dataset.mounted=String(Date.now());
 const elapsed=(c.elapsedMs+(c.startedAt==null?0:Math.max(0,Date.now()-c.startedAt)))/1000;
 if(video.readyState>=1&&Number.isFinite(video.duration)){
   const t=Math.min(Math.max(0,video.duration-.04),elapsed);
   if(Math.abs(t-video.currentTime)>.75&&!video.seeking&&!video.ended)video.currentTime=t;
 }
 if(v.paused!==null){if(!video.paused)video.pause()}
 else if(video.paused&&!video.ended&&!video.error&&!video.dataset.playBlocked&&!video.dataset.playPending){
   video.dataset.playPending="1";video.play().catch(()=>{video.dataset.playBlocked="1"}).finally(()=>{delete video.dataset.playPending});
 }
 if(!tag&&screen==="host"&&elapsed>=10.85&&Date.now()-Number(video.dataset.revealPoll||0)>600){
   video.dataset.revealPoll=String(Date.now());poll();
 }
 if(!tag||!fallback)return;
 const visible=elapsed>=10.85&&video.readyState>=2&&video.currentTime>=7.667&&!video.error;
 tag.hidden=!visible;
 if(visible&&tag.clientWidth&&tag.dataset.fitWidth!==String(tag.clientWidth)){
   tag.style.fontSize="";tag.dataset.fitWidth=String(tag.clientWidth);
   if(tag.scrollWidth>tag.clientWidth){const px=parseFloat(getComputedStyle(tag).fontSize);tag.style.fontSize=Math.max(7,px*(tag.clientWidth-5)/tag.scrollWidth)+"px"}
 }
 fallback.hidden=visible||elapsed<10.85;
}
function updateTimers(){document.querySelectorAll("[data-timer]").forEach(el=>{const paused=+el.dataset.paused,ms=paused>=0?paused:Math.max(0,+el.dataset.timer-Date.now()),n=Math.ceil(ms/1000);el.textContent=(paused>=0?"Ⅱ ":"")+Math.floor(n/60)+":"+String(n%60).padStart(2,"0")});updateHorror();updateVerdictFilm();updateWitch();syncNarration()}
async function request(body){const headers={"content-type":"application/json"};if(cfg.publishableKey){headers.apikey=cfg.publishableKey;headers.authorization="Bearer "+cfg.publishableKey}const r=await fetch(endpoint,{method:"POST",headers,body:JSON.stringify({...body,rulesVersion:2,cinematicVersion:2,verdictVersion:2,dawnWitchVersion:2,roleConfigVersion:1}),cache:"no-store"});return await r.json()}
function saveSession(s,kind){session=s;localStorage.setItem("last-village-"+kind,JSON.stringify(s));localStorage.setItem("last-village-active",kind)}
function restore(kind){try{return JSON.parse(localStorage.getItem("last-village-"+kind)||"null")}catch{return null}}
function stopPolling(){clearInterval(pollTimer);pollTimer=null}
function startPolling(){stopPolling();pollTimer=setInterval(poll,1600)}
async function poll(){if(pollBusy||loading||!session||!["host","player"].includes(screen))return;pollBusy=true;const serial=actionSerial;try{const result=await request({op:"poll",...session});if(result.ok){if(serial===actionSerial&&(!current||result.view.phaseId>=current.phaseId)){current=result.view;render()}}else{notify(result.error);if(/expired|unknown seat|not found/i.test(result.error)){stopPolling();screen="home";session=null;render(true)}}}catch{notify("Connecting… check your internet connection.")}finally{pollBusy=false}}
async function liveAction(op,data){if(!session||loading)return;loading=true;actionSerial++;
 try{const r=await request({op:"action",...session,action:op,data:{...data,phaseId:current.phaseId}});if(r.view)current=r.view;if(!r.ok)notify(r.error);render(true)}catch{notify("Connection lost. Try again.")}finally{loading=false}}
function newLab(n=8){labNarrationRun++;lab=newRoom("DEMO23",token(),{night:60,discussion:150,vote:35},Date.now(),2,2,2,2,1);for(let i=0;i<n;i++){const p=join(lab,names[i]);p.ready=true}preview=null;screen="lab";autoBots=false;render(true)}
function fillBots(){if(!lab)return;const phase=lab.phase,phaseId=lab.phaseId;for(const p of lab.players){if(lab.phaseId!==phaseId)break;try{botAct(lab,p)}catch{}}}
async function dispatch(el){let action=el.dataset.action;
 if(action==="narration"){const enabled=narrator.toggle();try{localStorage.setItem("last-village-narration",enabled?"on":"off")}catch{}paintNarrationControl();return}
 if(action==="home"){screen="home";stopPolling();current=null;session=null;lab=null;preview=null;history.replaceState(null,"",location.pathname);render(true);return}
 if(action==="host-form"||action==="join-form"){screen=action;render(true);return}
 if(action==="lab"){stopPolling();newLab();return}
 if(action==="lab-reset"){newLab(+(document.getElementById("sim-count")?.value||8));return}
 if(action==="bots"){autoBots=!autoBots;if(autoBots)fillBots();render(true);return}
 if(action==="fill"){fillBots();render(true);return}
 if(action==="preview"){preview=el.dataset.key;render(true);document.getElementById("scene-preview")?.scrollIntoView({behavior:"smooth"});return}
 if(action==="close-preview"){preview=null;render(true);return}
 if(action==="copy"){try{await navigator.clipboard.writeText(el.dataset.url);notify("Join link copied.")}catch{notify(el.dataset.url)}return}
 if(action==="create"||action==="join"){
   if(loading)return;if(!online){notify("Live backend is not configured. Use solo lab.");return}
   loading=true;el.disabled=true;
   try{
    let result;if(action==="create")result=await request({op:"create"});
    else{const code=document.getElementById("code").value.toUpperCase().trim(),name=document.getElementById("name").value,old=restore("player");
      result=await request({op:"join",code,name,token:old?.code===code?old.token:undefined})}
    if(!result.ok)throw Error(result.error);const kind=action==="create"?"host":"player";saveSession(result.session,kind);current=result.view;screen=kind;history.replaceState(null,"",location.pathname+(kind==="player"?"?join="+session.code:"?host="+session.code));startPolling();render(true);
   }catch(e){notify(e.message||"Could not connect.");el.disabled=false}finally{loading=false}return;
 }
 const data={target:el.dataset.target,id:el.dataset.id,ready:el.dataset.ready==="true",abstain:el.dataset.abstain==="true",...(action==="witch"?{rescue:el.dataset.rescue==="true",poison:el.dataset.poison||null}:{})};
 if(action==="role-auto"){action="role-config";data.auto=true}
 if(action==="role-adjust"){const v=screen==="lab"?view(lab,lab.hostToken):current,r=el.dataset.role,d=Number(el.dataset.delta);if(!v?.rolePlan||!ROLE_ORDER.includes(r)||r==="villager"||![1,-1].includes(d))return;const c=v.rolePlan.counts;try{data.counts=validateRoleCounts({...c,[r]:c[r]+d,villager:c.villager-d})}catch(e){notify(e.message);return}action="role-config"}
 if(action==="settings"){document.querySelectorAll("[data-setting]").forEach(x=>data[x.dataset.setting]=+x.value)}
 if(screen==="lab"){try{const t=el.dataset.player?lab.players.find(p=>p.id===el.dataset.player)?.token:lab.hostToken;command(lab,t,action,{...data,phaseId:lab.phaseId});if(autoBots)fillBots();render(true)}catch(e){notify(e.message)}}
 else await liveAction(action,data);
}
app.addEventListener("click",e=>{const el=e.target.closest("[data-action]");if(el&&!el.disabled)dispatch(el)});
app.addEventListener("keydown",e=>{if(e.key==="Enter"&&screen==="join-form"&&e.target.tagName==="INPUT"){e.preventDefault();const b=app.querySelector('[data-action="join"]');if(b)dispatch(b)}});
setInterval(()=>{updateTimers();if(screen==="lab"&&lab){try{if(tick(lab)){if(autoBots)fillBots();render(true)}}catch(e){notify(e.message)}}},250);
(async()=>{const q=new URLSearchParams(location.search),joinCode=q.get("join"),hostCode=q.get("host");if(joinCode||hostCode){const kind=joinCode?"player":"host",old=restore(kind);if(old?.code===(joinCode||hostCode)){try{const r=await request({op:"poll",...old});if(r.ok){session=old;current=r.view;screen=kind;skipNarrationRestore=kind==="host";startPolling();render(true);return}}catch{}}screen=joinCode?"join-form":"host-form"}render(true)})();
