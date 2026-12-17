// Only a successful verification can lead to delivery. Permanent exclusions
// (Refused below 500, including apple.ts claims() ineligibility) get a generic
// acknowledgement, so Apple doesn't retry them for days; a verifier or database
// outage still answers 503. Never log account IDs or receipt contents.
import { grantApple, Refused } from './ultra.ts';
type AppleEvent={accountId:string;tx:Parameters<typeof grantApple>[1]};
export async function notify(request:Request,verify:(signed:string)=>Promise<AppleEvent|null>){
  const response=(status:number)=>new Response(null,{status});
  if(request.method!=='POST')return response(405);
  if(!request.body || Number(request.headers.get('content-length'))>70000)return response(413);
  let body='';
  for await(const chunk of request.body){
    body+=new TextDecoder().decode(chunk);
    if(body.length>70000)return response(413);
  }
  let signed;
  try{signed=JSON.parse(body)?.signedPayload;}
  catch{return response(400);}
  if(typeof signed!=='string')return response(400);
  const ignored=()=>{console.info('Ignored ineligible Apple notification.');return response(200);};
  try{
    const event=await verify(signed);
    if(!event)return ignored();
    await grantApple(event.accountId,event.tx);
    return response(204);
  }catch(error){
    return error instanceof Refused && error.status<500?ignored():response(503);
  }
}
