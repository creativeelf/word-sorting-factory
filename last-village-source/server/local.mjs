import http from "node:http";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {handle} from "../web/protocol.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../web");
const dataDir=process.env.ROOM_DATA||path.resolve(root,"../.rooms");
await mkdir(dataDir,{recursive:true});
const rooms=new Map();
const get=async code=>{if(rooms.has(code))return rooms.get(code);try{const val=JSON.parse(await readFile(path.join(dataDir,code+".json"),"utf8"));rooms.set(code,val);return val}catch{return null}};
let queue=Promise.resolve();const serialize=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p};
const store={
 load:async code=>{const r=await get(code);return r?structuredClone(r):null},
 create:(code,state)=>serialize(async()=>{if(await get(code))return false;const r={state,version:0};await writeFile(path.join(dataDir,code+".json"),JSON.stringify(r));rooms.set(code,structuredClone(r));return true}),
 save:(code,version,state)=>serialize(async()=>{const r=await get(code);if(!r||r.version!==version)return false;const v={state,version:version+1};await writeFile(path.join(dataDir,code+".json"),JSON.stringify(v));rooms.set(code,structuredClone(v));return true})
};
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".mp4":"video/mp4",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".json":"application/json"};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,"http://localhost");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");
  if(url.pathname==="/api"&&req.method==="POST"){try{let b="";for await(const chunk of req){b+=chunk;if(b.length>8192)throw Error("Too large")}const result=await handle(JSON.parse(b),store);res.writeHead(200,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify(result))}catch{res.writeHead(400);res.end('{"ok":false,"error":"Invalid request."}')};return}
  try{const rel=decodeURIComponent(url.pathname).replace(/^\/+/, "")||"index.html",f=path.resolve(root,rel);if(!f.startsWith(root+path.sep))throw Error("forbidden");const buf=await readFile(f);const type=mime[path.extname(f)]||"application/octet-stream";const range=req.headers.range;
    if(range&&type==="video/mp4"){const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(m){const start=Number(m[1]),end=Math.min(buf.length-1,m[2]?Number(m[2]):buf.length-1);if(start<=end){res.writeHead(206,{"Content-Type":type,"Content-Range":`bytes ${start}-${end}/${buf.length}`,"Accept-Ranges":"bytes","Content-Length":end-start+1});res.end(buf.subarray(start,end+1));return}}}
    res.writeHead(200,{"content-type":type,"cache-control":"no-cache","content-length":buf.length});res.end(buf)
  }catch{res.writeHead(404);res.end("Not found")}
});
server.listen(Number(process.env.PORT||8080),process.env.HOST||"0.0.0.0",()=>console.log("The Last Village running on port",server.address().port));
