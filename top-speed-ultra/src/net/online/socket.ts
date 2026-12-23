// Test-bundle bridge to the approved Worker. No default URL, credentials,
// session storage, public feature switch or network work at import time.
import type { Game } from '../../game/Game';
import { DriveAdapter, type Command } from './adapter';
import type { Joined, Vehicle } from './session';
import { words } from './words';

interface PrivateOptions {
  enabled:boolean;
  // The private build supplies its configured Worker origin and retrieves
  // the current account session in memory. The socket only sees a ticket.
  origin:string;
  bearer:()=>Promise<string>;
  code?:string;
  /** why online said no or ended, with the sentence for the player. Free Drive goes on either way */
  ended?:(reason:string,sentence:string)=>void;
}

export async function connectOwnerDrive(game:Game,vehicle:Vehicle,options:PrivateOptions) {
  if (options.enabled!==true) return;
  const url=new URL(options.origin);
  const local=url.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if ((!local && url.protocol!=='https:') || url.username || url.password || url.pathname!=='/' || url.search || url.hash) return;
  let socket:WebSocket|undefined;
  const send=(message:Command|{type:'ping';sent:number})=>{
    if(socket?.readyState===WebSocket.OPEN) socket.send(JSON.stringify(message));
  };
  const adapter=new DriveAdapter(game,vehicle,send);
  let told=false;
  const ended=(reason:string)=>{ if (!told) { told=true; options.ended?.(reason,words(reason)); } };
  let animation=0,previous=performance.now(),ping=-Infinity;
  const shutdown=(leave=false)=>{
    cancelAnimationFrame(animation);
    adapter.close(leave);
    socket?.close();
  };
  try {
    const accepted=await adapter.join(async(code)=>{
      const token=await options.bearer();
      if (!token) { ended('signin'); return {ok:false}; }
      const response=await fetch(new URL('/drive/join',url),{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(code?{code}:{}),cache:'no-store',credentials:'omit',redirect:'error',
        signal:AbortSignal.timeout(15000)
      });
      const {ok,ticket,ws,reason}=await response.json().catch(()=>({}));
      if(!response.ok) { ended(typeof reason==='string'?reason:'server'); return {ok:false}; }
      const target=(local?'ws://':'wss://')+url.host+'/drive/ws';
      if(ok!==true || ws!==target || typeof ticket!=='string' || !ticket || ticket.length>256) return {ok:false};
      const link=socket=new WebSocket(target+'?t='+encodeURIComponent(ticket));
      return new Promise<Joined|{ok:false}>(resolve=>{
        const timer=setTimeout(()=>{resolve({ok:false});shutdown();},15000);
        link.onclose=link.onerror=e=>{
          clearTimeout(timer);
          ended((e as CloseEvent|undefined)?.reason||'closed');
          resolve({ok:false});shutdown();
        };
        link.onmessage=({data})=>{
          if(typeof data!=='string'||data.length>4096) return;
          let message;
          try { message=JSON.parse(data); } catch { return; }
          if(message?.type==='joined') {
            clearTimeout(timer);
            resolve(message);
          } else {
            if (message?.type==='error' && message.disconnect) {
              clearTimeout(timer);
              ended(typeof message.reason==='string'?message.reason:'closed');
              resolve({ok:false});
            }
            adapter.receive(message,performance.now());
          }
        };
      });
    },true,options.code);
    if(!accepted || !adapter.client.code) { ended('closed'); shutdown(); return; }
    const code=adapter.client.code;
    const tick=()=>{
      if (!adapter.client.code || options.enabled!==true) { shutdown(true); return; }
      const now=performance.now();
      if(now-ping>=5000) { send({type:'ping',sent:now}); ping=now; }
      adapter.frame(now,(now-previous)/1000);
      previous=now;
      animation=requestAnimationFrame(tick);
    };
    tick();
    // Pass the invite again after iOS suspends the link. The authority
    // preserves its seat for five minutes but rotates the peer identity.
    return {code,reset:()=>adapter.reset(performance.now()),close:()=>{ told=true;shutdown(true); }};
  } catch { ended('server'); shutdown(); return; }
}
