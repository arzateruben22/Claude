import { verifyAppleNotification } from '../_shared/apple.ts';
import { notify } from '../_shared/notify.ts';

Deno.serve(request=>notify(request,verifyAppleNotification));
