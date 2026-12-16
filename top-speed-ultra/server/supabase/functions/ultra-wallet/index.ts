import { verifyApple } from '../_shared/apple.ts';
import { handleUltra } from '../_shared/ultra.ts';

Deno.serve((request:Request)=>handleUltra(request,(signed,user)=>verifyApple(signed,user,true)));
