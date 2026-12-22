/* POST /functions/v1/stripe-webhook : Stripe tells what happened to a payment. The rules are in http.mjs. */

import { serve } from "../_shared/start.mjs";

serve("stripe-webhook");
