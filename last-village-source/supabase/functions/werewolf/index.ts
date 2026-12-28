import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {handle} from "./protocol.mjs";
const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const store={
 async load(code:string){const {data,error}=await supabase.from("werewolf_rooms").select("state,version").eq("code",code).maybeSingle();if(error)throw Error("Room service unavailable.");return data},
 async create(code:string,state:unknown){const {error}=await supabase.from("werewolf_rooms").insert({code,state,version:0});if(error&&error.code!=="23505")throw Error("Room service unavailable.");return !error},
 async save(code:string,version:number,state:unknown){const {data,error}=await supabase.from("werewolf_rooms").update({state,version:version+1}).eq("code",code).eq("version",version).select("code");if(error)throw Error("Room service unavailable.");return data?.length===1}
};
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Content-Type":"application/json","X-Content-Type-Options":"nosniff"};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({ok:false,error:"POST required"}),{status:405,headers:cors});
 try{const text=await req.text();if(text.length>8192)throw Error();return new Response(JSON.stringify(await handle(JSON.parse(text),store)),{headers:cors})}
 catch{return new Response(JSON.stringify({ok:false,error:"Invalid request."}),{status:400,headers:cors})}
});
