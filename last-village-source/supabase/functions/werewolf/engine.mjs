// The authoritative game state is server-only in live mode. Solo lab imports this
// exact engine, so all phase and role rules are exercised without a backend.
export const ROLES = {
  wolf:{name:"Werewolf",icon:"✦",team:"Wolves",desc:"Choose a villager to hunt each night. Your faction wins when it equals or outnumbers the village, provided at least one werewolf survives."},
  seer:{name:"Seer",icon:"◉",team:"Village",desc:"Investigate one living player each night to learn whether they are a werewolf."},
  doctor:{name:"Protector",icon:"🛡",team:"Village",desc:"Protect one living player each night, including yourself, from the wolves’ attack. Poison bypasses your protection."},
  witch:{name:"Witch",icon:"✧",team:"Village",desc:"After the hunt, you alone learn the wolves’ target and may use one rescue potion and one poison potion per game. Both are optional."},
  minion:{name:"Minion",icon:"☽",team:"Wolves",desc:"You know the werewolves, but they do not know you. Mislead the village and help the pack win through voting. The seer sees you as not a werewolf."},
  villager:{name:"Villager",icon:"⚒",team:"Village",desc:"Discuss the day's events and vote to banish the werewolves. At night, rest."}
};
export const SCENES = {
  intro:{title:"The Last Village",line:"An ancient curse awakens. Among you, the wolves walk unseen.",duration:10,video:"intro"},
  nightfall:{title:"Night Falls",line:"Bolts slide shut. Somewhere in the forest, a howl answers the moon.",duration:10,video:"nightfall"},
  dawn_attack:{title:"The Morning Bell",line:"The village wakes to terrible news.",duration:8,video:"dawn_attack"},
  dawn_witch:{title:"The Morning Bell",line:"The village wakes to terrible news.",duration:14,video:"dawn_witch",still:"dawn_witch.png"},
  dawn_horror:{title:"The Morning Bell",line:"The village wakes to terrible news.",duration:14,video:"dawn_horror"},
  dawn_attack_wolf:{title:"The Morning Bell",line:"The village wakes to terrible news.",duration:8,video:"dawn_attack_wolf"},
  dawn_safe:{title:"A Quiet Dawn",line:"By fortune or vigilance, every villager has survived the night.",duration:7,video:"dawn_safe"},
  trial:{title:"The Village Has Spoken",line:"The verdict has been delivered.",duration:10,video:"trial"},
  trial_none:{title:"An Unsettled Verdict",line:"The village could not agree. No one is banished today.",duration:6,video:"trial_none"},
  trial_film:{title:"The village awaits",line:"The story unfolds.",duration:10,video:"trial_film"},
  trial_none_film:{title:"The village awaits",line:"The story unfolds.",duration:6,video:"trial_none"},
  trial_result:{title:"The Village Has Spoken",line:"The verdict has been delivered.",duration:12,video:"trial_film",still:"trial_result.png"},
  trial_none_result:{title:"An Unsettled Verdict",line:"No one is banished today.",duration:12,video:"trial_none",still:"trial_none_result.png"},
  village_win:{title:"The Curse is Broken",line:"The last werewolf has fallen. The village endures.",duration:10,video:"village_win"},
  wolves_win:{title:"The Wolves Prevail",line:"The last light fades. The forest claims the village.",duration:10,video:"wolves_win"}
};
export const DEFAULTS={night:60,discussion:150,vote:35,runoff:30,role:18,cinematic:true};
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const token=()=>crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
export function roomCode(){const a=crypto.getRandomValues(new Uint8Array(6));return Array.from(a,x=>alphabet[x%alphabet.length]).join("")}
export function publicSettings(x={}){const n=(v,d,min,max)=>Math.max(min,Math.min(max,Number.isFinite(+v)?Math.trunc(+v):d));return {night:n(x.night,60,15,180),discussion:n(x.discussion,150,30,600),vote:n(x.vote,35,15,120),runoff:30,role:18,cinematic:true}}
const fail=(message)=>{throw new Error(message)};
export function newRoom(code,hostToken,settings={},now=Date.now(),rulesVersion=2,cinematicVersion=2,verdictVersion=1,dawnWitchVersion=1,roleConfigVersion=0){
  return {code,hostToken,rulesVersion,cinematicVersion,verdictVersion,dawnWitchVersion,...(roleConfigVersion===1?{roleConfigVersion:1,roleCounts:null}:{}),created:now,updated:now,phase:"lobby",phaseId:1,round:0,deadline:null,paused:null,settings:publicSettings(settings),players:[],actions:{},votes:{},runoff:[],scene:null,sceneData:null,history:[],winner:null};
}
const alive=s=>s.players.filter(p=>p.alive);
const getPlayer=(s,id)=>s.players.find(p=>p.id===id);
const findToken=(s,t)=>s.players.find(p=>p.token===t);
export function join(s,name,t=token(),now=Date.now()){
  if(s.phase!=="lobby")fail("This game has already started.");
  name=String(name??"").trim().replace(/\s+/g," ").slice(0,24);
  if(!name)fail("Enter a nickname.");
  if(s.players.length>=10)fail("The village is full.");
  if(s.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))fail("That nickname is taken.");
  const p={id:crypto.randomUUID(),token:t,name,alive:true,ready:false,role:null,visions:[]};s.players.push(p);s.updated=now;return p;
}
function phase(s,p,seconds,now){s.phase=p;s.phaseId++;s.deadline=seconds?now+seconds*1000:null;s.paused=null;s.updated=now}
const verdictFilm=s=>s.phase==="cinematic"&&["trial_film","trial_none_film"].includes(s.scene);
const witchFilm=s=>s.phase==="cinematic"&&s.scene==="dawn_witch";
function filmClock(s){return verdictFilm(s)?s.verdictFilmClock:witchFilm(s)?s.witchFilmClock:null}
function revealWitch(s){if(!s.pendingWitchDawn)return false;const evt=s.pendingWitchDawn;s.pendingWitchDawn=null;s.sceneData=evt;s.history.push(evt);return true}
function cinematic(s,key,next,now,data=null){s.scene=key;s.sceneData=data;s.next=next;phase(s,"cinematic",SCENES[key].duration,now)}
export const ROLE_ORDER=["wolf","minion","seer","doctor","witch","villager"];
export function defaultRoleCounts(n,modern=false,v=2){
 n=Math.max(5,Math.min(10,n));const wolf=n>=7?2:1,witch=v>=2&&n>=8?1:0,minion=v>=2&&n>=(modern?8:9)?1:0;
 return {wolf,minion,seer:1,doctor:1,witch,villager:n-wolf-minion-2-witch};
}
export function validateRoleCounts(counts){
 if(!counts||typeof counts!=="object"||Array.isArray(counts)||Object.keys(counts).length!==ROLE_ORDER.length||Object.keys(counts).some(k=>!ROLE_ORDER.includes(k)))fail("Choose counts for all six roles.");
 for(const r of ROLE_ORDER){if(!Number.isInteger(counts[r])||counts[r]<0||counts[r]>10)fail("Role counts must be nonnegative whole numbers.");}
 if(counts.wolf<1)fail("Include at least one werewolf.");
 if(["seer","doctor","witch"].some(r=>counts[r]>1))fail("Seer, Protector and Witch are limited to one each.");
 const total=ROLE_ORDER.reduce((sum,r)=>sum+counts[r],0);
 if(total<5||total>10)fail("Deck must contain 5–10 roles.");
 if((counts.wolf+counts.minion)*2>=total)fail("The wolf team must start smaller than the village.");
 return Object.fromEntries(ROLE_ORDER.map(r=>[r,counts[r]]));
}
function plannedRoles(s){return s.roleConfigVersion===1&&s.roleCounts?s.roleCounts:defaultRoleCounts(s.players.length,s.roleConfigVersion===1,s.rulesVersion??1);}
function roleDeck(s){const counts=s.roleConfigVersion===1?validateRoleCounts(plannedRoles(s)):plannedRoles(s);
 if(ROLE_ORDER.reduce((sum,r)=>sum+counts[r],0)!==s.players.length)fail("Role deck must match the number of joined players.");
 return ROLE_ORDER.flatMap(r=>Array(counts[r]).fill(r));}
function hasWitchWindow(s){return s.roleConfigVersion===1?plannedRoles(s).witch>0:s.rulesVersion>=2&&s.players.length>=8}
function witchSeconds(s){return Math.max(5,Math.floor(s.settings.night/3))}
function clearNight(s){s.actions={};s.hunt=null;s.witchAction=null}
export const wolfFaction=role=>role==="wolf"||role==="minion";

function shuffle(a){for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function start(s,now){if(s.players.length<5||s.players.length>10)fail("Need 5–10 players.");if(!s.players.every(p=>p.ready))fail("Wait until everyone is ready.");
  const deck=shuffle(roleDeck(s));s.players.forEach((p,i)=>{p.role=deck[i];p.alive=true;p.visions=[];p.potions=p.role==="witch"?{rescue:true,poison:true}:null});s.round=1;s.winner=null;s.history=[];clearNight(s);s.votes={};cinematic(s,"intro","roles",now)
}
function winner(s){const living=alive(s),w=living.filter(p=>p.role==="wolf").length,faction=living.filter(p=>wolfFaction(p.role)).length;return w===0?"village":faction>=living.length-faction?"wolves":null}
function conclude(s,now){const w=winner(s);if(!w)return false;s.winner=w;cinematic(s,w==="village"?"village_win":"wolves_win","finished",now);return true}
function nightfall(s,now){clearNight(s);s.pendingDayBallot=null;s.votes={};s.runoff=[];cinematic(s,"nightfall","night",now)}
function enter(s,p,now){s.scene=null;s.sceneData=null;s.next=null;if(p==="roles")phase(s,p,s.settings.role,now);
 else if(p==="night"){clearNight(s);phase(s,p,s.settings.night-(hasWitchWindow(s)?witchSeconds(s):0),now)}
 else if(p==="discussion"){if(!conclude(s,now))phase(s,p,s.settings.discussion,now)}
 else if(p==="vote"){s.pendingDayBallot=null;s.votes={};phase(s,p,s.settings.vote,now)}
 else if(p==="runoff"){s.votes={};phase(s,p,s.settings.runoff,now)}
 else if(p==="verdictresult"){
   const evt=s.pendingVerdict;s.pendingVerdict=null;s.verdictFilmClock=null;
   if(!evt)fail("Missing verdict");
   s.history.push(evt);
   cinematic(s,evt.person?"trial_result":"trial_none_result","nextnight",now,evt)
 }
 else if(p==="nextnight"){if(!conclude(s,now)){s.round++;nightfall(s,now)}}
 else if(p==="finished")phase(s,"finished",null,now);
 else fail("Invalid transition");
}
const tally=ids=>{const scores={};for(const id of ids)if(id)scores[id]=(scores[id]||0)+1;const sorted=Object.entries(scores).sort((a,b)=>b[1]-a[1]);return {scores,top:sorted.length?sorted.filter(x=>x[1]===sorted[0][1]).map(x=>x[0]):[]}}
function lockHunt(s){
  const living=alive(s),wolves=living.filter(p=>p.role==="wolf"),doctor=living.find(p=>p.role==="doctor"),seer=living.find(p=>p.role==="seer");
  const target=tally(wolves.map(p=>s.actions[p.id]).filter(id=>id&&id!=="abstain")).top;
  const victim=target.length===1?getPlayer(s,target[0]):null,protectedId=doctor?s.actions[doctor.id]:null;
  if(seer){const inspected=getPlayer(s,s.actions[seer.id]);if(inspected?.alive)seer.visions.push({round:s.round,name:inspected.name,wolf:inspected.role==="wolf"})}
  s.hunt={victim:victim?.alive?victim.id:null,protectedId:protectedId??null};
}
function resolveNight(s,now){
  if(!s.hunt)lockHunt(s);
  const victim=getPlayer(s,s.hunt.victim),witch=alive(s).find(p=>p.role==="witch"),choice=s.witchAction??{};
  let wolfKill=victim?.alive&&victim.id!==s.hunt.protectedId?victim:null;
  if(witch?.potions?.rescue&&choice.rescue&&victim?.alive){witch.potions.rescue=false;wolfKill=null}
  let poison=null;
  if(witch?.potions?.poison&&choice.poison){const target=getPlayer(s,choice.poison);if(target?.alive&&target.id!==witch.id){witch.potions.poison=false;poison=target}}
  const victims=[...new Map([wolfKill,poison].filter(Boolean).map(p=>[p.id,p])).values()];
  victims.forEach(p=>p.alive=false);
  const people=victims.map(p=>({id:p.id,name:p.name})),evt={round:s.round,type:"night",person:people[0]??null,people};
  clearNight(s);
  // Only a single, certain successful wolf attack gets the personalized horror
  // montage. Personalize a poison-only death only in explicitly opted-in rooms,
  // excluding overlapping target/cause cases and all ambiguous/legacy cases.
  const scene=!people.length?"dawn_safe":s.cinematicVersion>=2&&wolfKill&&!poison?"dawn_horror":s.cinematicVersion>=2&&wolfKill&&poison&&wolfKill.id!==poison.id?"dawn_attack_wolf":s.dawnWitchVersion===2&&s.cinematicVersion===2&&poison&&!wolfKill&&people.length===1&&victim?.id!==poison.id?"dawn_witch":"dawn_attack";
  if(scene==="dawn_witch"){
    s.pendingWitchDawn=evt;s.witchFilmClock={startedAt:now,elapsedMs:0};
    cinematic(s,scene,"discussion",now,null);
  }else{s.history.push(evt);cinematic(s,scene,"discussion",now,evt)}
}
// Snapshot only the closed daytime ballot, before the banished seat becomes dead.
function closeBallot(s){
  const person=p=>p?{id:p.id,name:p.name}:null;
  return {kind:s.phase==="runoff"?"runoff":"vote",rows:alive(s).map(p=>({voter:person(p),target:person(getPlayer(s,s.votes[p.id]))}))};
}
function resolveVote(s,now){
  const {scores,top}=tally(Object.values(s.votes)),closed=closeBallot(s);
  if(top.length>1&&s.phase==="vote"){
    s.pendingDayBallot=closed; // private until the final verdict, never shown during live runoff
    s.runoff=top;s.history.push({round:s.round,type:"tie",scores});enter(s,"runoff",now);return
  }
  const ballots=s.phase==="runoff"&&s.pendingDayBallot?[s.pendingDayBallot,closed]:[closed];
  s.pendingDayBallot=null;
  const killed=top.length===1?getPlayer(s,top[0]):null;
  if(killed)killed.alive=false;
  const evt={round:s.round,type:"vote",person:killed?{id:killed.id,name:killed.name}:null,scores,ballots};
  if(s.verdictVersion>=2){
    // Settlement is authoritative now; publish neither the event nor the new
    // eliminated status until the film advances to its separate result hold.
    s.pendingVerdict=evt;s.verdictFilmClock={startedAt:now,elapsedMs:0};
    cinematic(s,killed?"trial_film":"trial_none_film","verdictresult",now)
  }else{
    s.history.push(evt);cinematic(s,killed?"trial":"trial_none","nextnight",now,evt)
  }
}
function forward(s,now){
  switch(s.phase){case "cinematic":if(witchFilm(s)){revealWitch(s);s.witchFilmClock=null}enter(s,s.next,now);break;
    case "roles":nightfall(s,now);break;case "night":if(hasWitchWindow(s)){lockHunt(s);phase(s,"night_witch",witchSeconds(s),now)}else resolveNight(s,now);break;case "night_witch":resolveNight(s,now);break;
    case "discussion":enter(s,"vote",now);break;case "vote":case "runoff":resolveVote(s,now);break;
    default:fail("No phase to advance.");
  }
}
export function tick(s,now=Date.now()){if(s.deadline&&s.paused===null&&now>=s.deadline){forward(s,now);return true}if(witchFilm(s)&&s.pendingWitchDawn&&s.witchFilmClock){const c=s.witchFilmClock;if(c.elapsedMs+(c.startedAt==null?0:Math.max(0,now-c.startedAt))>=10850){revealWitch(s);s.updated=now;return true}}return false}
export function command(s,t,op,data={},now=Date.now()){
  const isHost=t===s.hostToken,p=findToken(s,t);if(!isHost&&!p)fail("Your seat is not recognized. Rejoin with your saved seat.");
  // Never accept an old submission after a deadline or state transition.
  if(op!=="poll"&&data.phaseId!==undefined&&data.phaseId!==s.phaseId)fail("The phase has changed. Please try again.");
  if(s.deadline&&now>=s.deadline&&s.paused===null&&op!=="poll")fail("Time is up. Wait for the next phase.");
  if(isHost){
    if(op==="start"&&s.phase==="lobby")start(s,now);
    else if(op==="skip"&&s.phase!=="lobby"&&s.phase!=="finished")forward(s,now);
    else if(op==="pause"&&s.deadline&&s.paused===null){s.paused=Math.max(0,s.deadline-now);s.deadline=null;if(filmClock(s)){const c=filmClock(s);c.elapsedMs+=Math.max(0,now-c.startedAt);c.startedAt=null}}
    else if(op==="resume"&&s.paused!==null){s.deadline=now+s.paused;s.paused=null;if(filmClock(s))filmClock(s).startedAt=now}
    else if(op==="extend"&&s.deadline){s.deadline+=30_000}
    else if(op==="remove"&&s.phase==="lobby"){s.players=s.players.filter(x=>x.id!==data.id)}
    else if(op==="settings"&&s.phase==="lobby"){s.settings=publicSettings(data)}
    else if(op==="role-config"&&s.phase==="lobby"&&s.roleConfigVersion===1){s.roleCounts=data.auto===true?null:validateRoleCounts(data.counts)}
    else if(op==="reset"&&s.phase==="finished"){s.players.forEach(p=>{p.role=null;p.alive=true;p.ready=false;p.visions=[];p.potions=null});s.round=0;s.history=[];s.winner=null;s.scene=null;s.sceneData=null;clearNight(s);s.votes={};s.pendingDayBallot=null;s.pendingVerdict=null;s.verdictFilmClock=null;s.pendingWitchDawn=null;s.witchFilmClock=null;s.runoff=[];phase(s,"lobby",null,now)}
    else fail("This host action isn't available.");
  }else{
    if(op==="ready"&&s.phase==="lobby"){p.ready=Boolean(data.ready)}
    else if(op==="night"&&s.phase==="night"&&p.alive&&s.paused===null){
      const target=getPlayer(s,data.target);
      if(data.abstain===true){if(p.role!=="wolf")fail("Only a werewolf can abstain from the hunt.");s.actions[p.id]="abstain"}
      else if(["villager","minion","witch"].includes(p.role)){s.actions[p.id]="rest"}
      else{if(!target?.alive)fail("Choose a living player");if(p.role==="wolf"&&target.role==="wolf")fail("Wolves cannot hunt their own pack.");if(p.role==="seer"&&target.id===p.id)fail("Choose another player.");s.actions[p.id]=target.id}
    }
    else if(op==="witch"&&s.phase==="night_witch"&&p.alive&&p.role==="witch"&&s.paused===null){
      if(typeof data.rescue!=="boolean")fail("Choose whether to rescue.");
      const poison=data.poison??null;
      if(data.rescue&&(!p.potions?.rescue||!s.hunt?.victim))fail("Rescue is not available.");
      if(poison!==null&&(!p.potions?.poison||!getPlayer(s,poison)?.alive||poison===p.id))fail("Choose another living player for poison.");
      s.witchAction={rescue:data.rescue,poison};
    }
    else if(op==="vote"&&["vote","runoff"].includes(s.phase)&&p.alive&&s.paused===null){const target=getPlayer(s,data.target);if(!target?.alive||target.id===p.id)fail("Choose another living player.");if(s.phase==="runoff"&&!s.runoff.includes(target.id))fail("Choose a runoff candidate.");s.votes[p.id]=target.id}
    else fail("This player action isn't available.");
  }
  s.updated=now;
  // Fixed night phase length prevents the number of special-role actions leaking.
  if(["vote","runoff"].includes(s.phase)&&alive(s).every(x=>s.votes[x.id]))forward(s,now);
}
// Project every public elimination from its safe fields; persisted v1/v2 rooms
// can contain historic role fields, so never return the raw event object.
function publicEvent(e){
  if(!e)return null;
  const person=x=>x?{id:x.id,name:x.name}:null;
  const out={round:e.round,type:e.type};
  if("person" in e)out.person=person(e.person);
  if(Array.isArray(e.people))out.people=e.people.map(person).filter(Boolean);
  if(e.scores)out.scores={...e.scores};
  // Only finalized verdict events can expose closed daytime ballots. Explicit
  // allowlist prevents stored role/token/night-action fields from leaking.
  if(e.type==="vote"&&Array.isArray(e.ballots))out.ballots=e.ballots.filter(b=>b&&["vote","runoff"].includes(b.kind)&&Array.isArray(b.rows)).map(b=>({kind:b.kind,rows:b.rows.filter(r=>r?.voter).map(r=>({voter:person(r.voter),target:person(r.target)}))}));
  return out;
}
function privatePackVotes(s,p){
  return alive(s).filter(x=>x.role==="wolf"&&x.id!==p.id).map(x=>{
    const cast=s.actions[x.id],target=getPlayer(s,cast);
    return {id:x.id,status:cast==="abstain"?"abstained":target?.alive?"target":"pending",targetId:target?.alive?target.id:null};
  });
}
export function view(s,t){
  const host=t===s.hostToken,p=findToken(s,t);if(!host&&!p)fail("Unknown seat.");
  const hidden=verdictFilm(s)?s.pendingVerdict?.person?.id:witchFilm(s)?s.pendingWitchDawn?.person?.id:null;
  const publicAlive=x=>x.alive||x.id===hidden;
  const players=s.players.map(x=>({id:x.id,name:x.name,alive:publicAlive(x),ready:x.ready,...(s.phase==="finished"?{role:x.role}:{})}));
  const own=p?{id:p.id,name:p.name,role:p.role,alive:publicAlive(p),ready:p.ready,visions:p.visions,action:s.actions[p.id]??null,vote:s.votes[p.id]??null,pack:wolfFaction(p.role)?s.players.filter(x=>x.role==="wolf").map(x=>x.id):[],...(p.role==="wolf"&&p.alive&&s.phase==="night"?{packVotes:privatePackVotes(s,p)}:{}),...(p.role==="witch"?{potions:p.potions??{rescue:false,poison:false},...(s.phase==="night_witch"&&p.alive?{huntVictim:s.hunt?.victim??null,witchAction:s.witchAction??{rescue:false,poison:null}}:{})}:{})}:null;
  return {code:s.code,...(s.roleConfigVersion===1?{roleConfigVersion:1,witchWindow:hasWitchWindow(s),nightRoles:ROLE_ORDER.filter(r=>["wolf","seer","doctor"].includes(r)&&plannedRoles(s)[r]>0),...(host?{rolePlan:{custom:!!s.roleCounts,counts:{...plannedRoles(s)}}}:{})}:{}),rulesVersion:s.rulesVersion??1,verdictVersion:s.verdictVersion??1,host,own,phase:s.phase,phaseId:s.phaseId,round:s.round,deadline:s.deadline,paused:s.paused,settings:s.settings,players,scene:s.scene,sceneData:publicEvent(s.sceneData),history:s.history.map(publicEvent),winner:s.winner,runoff:s.runoff,voted:Object.keys(s.votes).length,...(verdictFilm(s)&&s.verdictFilmClock?{verdictFilmClock:{...s.verdictFilmClock}}:{}),...(witchFilm(s)&&s.witchFilmClock?{witchFilmClock:{...s.witchFilmClock}}:{})};
}
export function botAct(s,p,now=Date.now()){
  if(!p.alive)return;
  if(s.phase==="night"&&!s.actions[p.id]){let targets=alive(s).filter(x=>p.role==="wolf"?x.role!=="wolf":p.role==="seer"?x.id!==p.id:true);const choice=targets[Math.floor(Math.random()*targets.length)];command(s,p.token,"night",{target:choice?.id,phaseId:s.phaseId},now)}
  else if(s.phase==="night_witch"&&p.role==="witch"&&!s.witchAction){
    const targets=alive(s).filter(x=>x.id!==p.id&&x.id!==s.hunt?.victim);
    const poison=p.potions?.poison&&targets.length&&Math.random()<.55?targets[Math.floor(Math.random()*targets.length)].id:null;
    command(s,p.token,"witch",{rescue:!!(p.potions?.rescue&&s.hunt?.victim&&Math.random()<.75),poison,phaseId:s.phaseId},now)
  }
  else if(["vote","runoff"].includes(s.phase)&&!s.votes[p.id]){let targets=alive(s).filter(x=>x.id!==p.id&&(s.phase!=="runoff"||s.runoff.includes(x.id)));if(wolfFaction(p.role)&&targets.some(x=>x.role!=="wolf"))targets=targets.filter(x=>x.role!=="wolf");if(targets.length){const target=targets[Math.floor(Math.random()*targets.length)];command(s,p.token,"vote",{target:target.id,phaseId:s.phaseId},now)}}
}
