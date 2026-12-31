import {newRoom,roomCode,token,join,tick,command,view} from "./engine.mjs";
// Store interface: create(code,state): boolean; load(code): {state,version}|null;
// save(code,version,state): boolean. CAS prevents double resolution.
// Only projected views and the caller's own session token leave the server.
function compatibleView(s,t,cinematicVersion,verdictVersion,dawnWitchVersion){
 const v=view(s,t);
 // Older host bundles do not know the new scene identifiers. Give them
 // the neutral existing dawn result; never expose additional private data.
 if(cinematicVersion!==2&&["dawn_horror","dawn_attack_wolf"].includes(v.scene))v.scene="dawn_attack";
 if(dawnWitchVersion!==2&&v.scene==="dawn_witch"){v.scene="dawn_attack";delete v.witchFilmClock}
 if(verdictVersion!==2&&["trial_film","trial_result","trial_none_film","trial_none_result"].includes(v.scene))v.scene=v.scene.startsWith("trial_none")?"trial_none":"trial";
 return v;
}
export async function handle(body,store){
  try{
    const now=Date.now(),op=body?.op;
    if(op==="create"){
      for(let i=0;i<8;i++){const code=roomCode(),host=token(),s=newRoom(code,host,body.settings,now,body.rulesVersion===2?2:1,body.cinematicVersion===2?2:1,body.verdictVersion===2?2:1,body.dawnWitchVersion===2?2:1,body.rulesVersion===2&&body.roleConfigVersion===1?1:0);
        if(await store.create(code,s))return {ok:true,session:{code,token:host},view:compatibleView(s,host,body.cinematicVersion,body.verdictVersion,body.dawnWitchVersion)}}
      throw Error("Could not allocate a room. Retry.");
    }
    const code=String(body?.code??"").trim().toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(code))throw Error("Enter a valid six-character room code.");
    for(let tryNo=0;tryNo<24;tryNo++){
      const record=await store.load(code);if(!record)throw Error("Room not found. Check the room code.");
      const s=record.state;if(s.rulesVersion>=2&&body.rulesVersion!==2)throw Error("Please reload to the latest version of the game.");if(s.roleConfigVersion===1&&body.roleConfigVersion!==1)throw Error("Please reload to the latest version of the game.");if(now-s.created>86400000)throw Error("This room has expired.");
      let session=null;const t=String(body.token??"");
      if(op==="join"){
        // An existing token should resume the same seat. A player cannot
        // create a second seat by replaying a join with a valid token.
        const existing=s.players.find(x=>x.token===t);
        if(existing){
          // Reconnecting during a new Witch dawn must see an up-to-date
          // reveal, even if nobody has polled since the plate became visible.
          if(s.scene==="dawn_witch"&&tick(s,now)&&!await store.save(code,record.version,s))continue;
          return {ok:true,session:{code,token:t},view:compatibleView(s,t,body.cinematicVersion,body.verdictVersion,body.dawnWitchVersion)};
        }
        const p=join(s,body.name,token(),now);session={code,token:p.token};
        if(await store.save(code,record.version,s))return {ok:true,session,view:compatibleView(s,p.token,body.cinematicVersion,body.verdictVersion,body.dawnWitchVersion)};
      }else{
        // Check caller before allowing poll-driven clock advancement.
        view(s,t);
        const changed=tick(s,now);
        if(op==="poll"){if(!changed||await store.save(code,record.version,s))return {ok:true,view:compatibleView(s,t,body.cinematicVersion,body.verdictVersion,body.dawnWitchVersion)};continue}
        if(op!=="action")throw Error("Unknown operation.");
        if(changed){if(await store.save(code,record.version,s))return {ok:false,error:"The phase has changed.",view:compatibleView(s,t,body.cinematicVersion,body.verdictVersion,body.dawnWitchVersion)};continue}
        command(s,t,String(body.action??""),body.data??{},now);
        if(await store.save(code,record.version,s))return {ok:true,view:compatibleView(s,t,body.cinematicVersion,body.verdictVersion,body.dawnWitchVersion)};
      }
    }
    throw Error("Room is busy. Please retry.");
  }catch(e){return {ok:false,error:e instanceof Error?e.message:"Request failed."}}
}
