/* POST /functions/v1/cron : called every minute by the database's own clock. The rules are in http.mjs. */

import { serve } from "../_shared/start.mjs";

serve("cron");
