import { verifyApple } from '../_shared/apple.ts';
import { handleUltra } from '../_shared/ultra.ts';

Deno.serve((request:Request)=>handleUltra(request,verifyApple));
