// The authoritative game state is server-only in live mode. Solo lab imports this
// exact engine, so all phase and role rules are exercised without a backend.
export const ROLES = {
  wolf:{name:"Werewolf",icon:"✦",team:"Wolves",desc:"Choose a villager to hunt each night. Your pack wins when it equals or outnumbers the village."},
  seer:{name:"Seer",icon:"◉",team:"Village",desc:"Investigate one living player each night to learn whether they are a werewolf."},
  doctor:{name:"Healer",icon:"✚",team:"Village",desc:"Protect one living player each night, including yourself. A protected victim survives."},
  villager:{name:"Villager",icon:"⚒",team:"Village",desc:"Discuss the day's events and vote to banish the werewolves. At night, rest."}
};
export const SCENES = {
  intro:{title:"The Last Village",line:"An ancient curse awakens. Among you, the wolves walk unseen.",duration:10,video:"intro"},
  nightfall:{title:"Night Falls",line:"Bolts slide shut. Somewhere in the forest, a howl answers the moon.",duration:6,video:"nightfall"},
  dawn_attack:{title:"The Morning Bell",line:"The village wakes to terrible news.",duration:8,video:"dawn_attack"},
  dawn_safe:{title:"A Quiet Dawn",line:"By fortune or vigilance, every villager has survived the night.",duration:7,video:"dawn_safe"},
  trial:{title:"The Village Has Spoken",line:"The verdict has been delivered.",duration:7,video:"trial"},
  trial_none:{title:"An Unsettled Verdict",line:"The village could not agree. No one is banished today.",duration:6,video:"trial_none"},
  village_win:{title:"The Curse is Broken",line:"The last werewolf has fallen. The village endures.",duration:10,video:"village_win"},
  wolves_win:{title:"The Wolves Prevail",line:"The last light fades. The forest claims the village.",duration:10,video:"wolves_win"}
};
export const DEFAULTS={night:60,discussion:150,vote:35,runoff:30,role:18,cinematic:true};
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const token=()=>crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
export function roomCode(){const a=crypto.getRandomValues(new Uint8Array(6));return Array.from(a,x=>alphabet[x%alphabet.length]).join("")}
export function publicSettings(x={}){const n=(v,d,min,max)=>Math.max(min,Math.min(max,Number.isFinite(+v)?Math.trunc(+v):d));return {night:n(x.night,60,15,180),discussion:n(x.discussion,150,30,600),vote:n(x.vote,35,15,120),runoff:30,role:18,cinematic:true}}
const fail=(message)=>{throw new Error(message)};
export function newRoom(code,hostToken,settings={},now=Date.now()){
  return {code,hostToken,created:now,updated:now,phase:"lobby",phaseId:1,round:0,deadline:null,paused:null,settings:publicSettings(settings),players:[],actions:{},votes:{},runoff:[],scene:null,sceneData:null,history:[],winner:null};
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
function cinematic(s,key,next,now,data=null){s.scene=key;s.sceneData=data;s.next=next;phase(s,"cinematic",SCENES[key].duration,now)}
function roleDeck(n){const wolves=n>=7?2:1;return [...Array(wolves).fill("wolf"),"seer","doctor",...Array(n-wolves-2).fill("villager")]}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function start(s,now){if(s.players.length<5||s.players.length>10)fail("Need 5–10 players.");if(!s.players.every(p=>p.ready))fail("Wait until everyone is ready.");
  const deck=shuffle(roleDeck(s.players.length));s.players.forEach((p,i)=>{p.role=deck[i];p.alive=true;p.visions=[]});s.round=1;s.winner=null;s.history=[];s.actions={};s.votes={};cinematic(s,"intro","roles",now)
}
function winner(s){const living=alive(s),w=living.filter(p=>p.role==="wolf").length;return w===0?"village":w>=living.length-w?"wolves":null}
function conclude(s,now){const w=winner(s);if(!w)return false;s.winner=w;cinematic(s,w==="village"?"village_win":"wolves_win","finished",now);return true}
function nightfall(s,now){s.actions={};s.votes={};s.runoff=[];cinematic(s,"nightfall","night",now)}
function enter(s,p,now){s.scene=null;s.sceneData=null;s.next=null;if(p==="roles")phase(s,p,s.settings.role,now);
 else if(p==="night"){s.actions={};phase(s,p,s.settings.night,now)}
 else if(p==="discussion"){if(!conclude(s,now))phase(s,p,s.settings.discussion,now)}
 else if(p==="vote"){s.votes={};phase(s,p,s.settings.vote,now)}
 else if(p==="runoff"){s.votes={};phase(s,p,s.settings.runoff,now)}
 else if(p==="nextnight"){if(!conclude(s,now)){s.round++;nightfall(s,now)}}
 else if(p==="finished")phase(s,"finished",null,now);
 else fail("Invalid transition");
}
const tally=ids=>{const scores={};for(const id of ids)if(id)scores[id]=(scores[id]||0)+1;const sorted=Object.entries(scores).sort((a,b)=>b[1]-a[1]);return {scores,top:sorted.length?sorted.filter(x=>x[1]===sorted[0][1]).map(x=>x[0]):[]}}
function resolveNight(s,now){
  const living=alive(s),wolves=living.filter(p=>p.role==="wolf"),doctor=living.find(p=>p.role==="doctor"),seer=living.find(p=>p.role==="seer");
  const target=tally(wolves.map(p=>s.actions[p.id])).top;
  const victim=target.length===1?getPlayer(s,target[0]):null,protectedId=doctor?s.actions[doctor.id]:null;
  if(seer){const inspected=getPlayer(s,s.actions[seer.id]);if(inspected?.alive)seer.visions.push({round:s.round,name:inspected.name,wolf:inspected.role==="wolf"})}
  const killed=victim&&victim.alive&&victim.id!==protectedId?victim:null;
  if(killed)killed.alive=false;
  const evt={round:s.round,type:"night",person:killed?{id:killed.id,name:killed.name,role:killed.role}:null};s.history.push(evt);
  cinematic(s,killed?"dawn_attack":"dawn_safe","discussion",now,evt)
}
function resolveVote(s,now){
  const {scores,top}=tally(Object.values(s.votes));
  if(top.length>1&&s.phase==="vote"){s.runoff=top;s.history.push({round:s.round,type:"tie",scores});enter(s,"runoff",now);return}
  const killed=top.length===1?getPlayer(s,top[0]):null;
  if(killed)killed.alive=false;
  const evt={round:s.round,type:"vote",person:killed?{id:killed.id,name:killed.name,role:killed.role}:null,scores};s.history.push(evt);
  cinematic(s,killed?"trial":"trial_none","nextnight",now,evt)
}
function forward(s,now){
  switch(s.phase){case "cinematic":enter(s,s.next,now);break;
    case "roles":nightfall(s,now);break;case "night":resolveNight(s,now);break;
    case "discussion":enter(s,"vote",now);break;case "vote":case "runoff":resolveVote(s,now);break;
    default:fail("No phase to advance.");
  }
}
export function tick(s,now=Date.now()){if(s.deadline&&s.paused===null&&now>=s.deadline){forward(s,now);return true}return false}
export function command(s,t,op,data={},now=Date.now()){
  const isHost=t===s.hostToken,p=findToken(s,t);if(!isHost&&!p)fail("Your seat is not recognized. Rejoin with your saved seat.");
  // Never accept an old submission after a deadline or state transition.
  if(op!=="poll"&&data.phaseId!==undefined&&data.phaseId!==s.phaseId)fail("The phase has changed. Please try again.");
  if(s.deadline&&now>=s.deadline&&s.paused===null&&op!=="poll")fail("Time is up. Wait for the next phase.");
  if(isHost){
    if(op==="start"&&s.phase==="lobby")start(s,now);
    else if(op==="skip"&&s.phase!=="lobby"&&s.phase!=="finished")forward(s,now);
    else if(op==="pause"&&s.deadline&&s.paused===null){s.paused=Math.max(0,s.deadline-now);s.deadline=null}
    else if(op==="resume"&&s.paused!==null){s.deadline=now+s.paused;s.paused=null}
    else if(op==="extend"&&s.deadline){s.deadline+=30_000}
    else if(op==="remove"&&s.phase==="lobby"){s.players=s.players.filter(x=>x.id!==data.id)}
    else if(op==="settings"&&s.phase==="lobby"){s.settings=publicSettings(data)}
    else if(op==="reset"&&s.phase==="finished"){s.players.forEach(p=>{p.role=null;p.alive=true;p.ready=false;p.visions=[]});s.round=0;s.history=[];s.winner=null;s.scene=null;s.sceneData=null;s.actions={};s.votes={};s.runoff=[];phase(s,"lobby",null,now)}
    else fail("This host action isn't available.");
  }else{
    if(op==="ready"&&s.phase==="lobby"){p.ready=Boolean(data.ready)}
    else if(op==="night"&&s.phase==="night"&&p.alive&&s.paused===null){
      const target=getPlayer(s,data.target);if(p.role==="villager"){s.actions[p.id]="rest"}
      else{if(!target?.alive)fail("Choose a living player");if(p.role==="wolf"&&target.role==="wolf")fail("Wolves cannot hunt their own pack.");if(p.role==="seer"&&target.id===p.id)fail("Choose another player.");s.actions[p.id]=target.id}
    }
    else if(op==="vote"&&["vote","runoff"].includes(s.phase)&&p.alive&&s.paused===null){const target=getPlayer(s,data.target);if(!target?.alive||target.id===p.id)fail("Choose another living player.");if(s.phase==="runoff"&&!s.runoff.includes(target.id))fail("Choose a runoff candidate.");s.votes[p.id]=target.id}
    else fail("This player action isn't available.");
  }
  s.updated=now;
  // Fixed night phase length prevents the number of special-role actions leaking.
  if(["vote","runoff"].includes(s.phase)&&alive(s).every(x=>s.votes[x.id]))forward(s,now);
}
export function view(s,t){
  const host=t===s.hostToken,p=findToken(s,t);if(!host&&!p)fail("Unknown seat.");
  const players=s.players.map(x=>({id:x.id,name:x.name,alive:x.alive,ready:x.ready,...((s.phase==="finished"||(!x.alive&&x.role))?{role:x.role}:{})}));
  const own=p?{id:p.id,name:p.name,role:p.role,alive:p.alive,ready:p.ready,visions:p.visions,action:s.actions[p.id]??null,vote:s.votes[p.id]??null,pack:p.role==="wolf"?s.players.filter(x=>x.role==="wolf").map(x=>x.id):[]}:null;
  return {code:s.code,host,own,phase:s.phase,phaseId:s.phaseId,round:s.round,deadline:s.deadline,paused:s.paused,settings:s.settings,players,scene:s.scene,sceneData:s.sceneData,history:s.history,winner:s.winner,runoff:s.runoff,voted:Object.keys(s.votes).length};
}
export function botAct(s,p,now=Date.now()){
  if(!p.alive)return;
  if(s.phase==="night"&&!s.actions[p.id]){let targets=alive(s).filter(x=>p.role==="wolf"?x.role!=="wolf":p.role==="seer"?x.id!==p.id:true);const choice=targets[Math.floor(Math.random()*targets.length)];command(s,p.token,"night",{target:choice?.id,phaseId:s.phaseId},now)}
  else if(["vote","runoff"].includes(s.phase)&&!s.votes[p.id]){let targets=alive(s).filter(x=>x.id!==p.id&&(s.phase!=="runoff"||s.runoff.includes(x.id)));if(targets.length){const target=targets[Math.floor(Math.random()*targets.length)];command(s,p.token,"vote",{target:target.id,phaseId:s.phaseId},now)}}
}
