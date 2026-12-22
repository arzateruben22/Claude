/* POST /functions/v1/api : every operation a page or the console asks for. The rules are in http.mjs. */

import { serve } from "../_shared/start.mjs";

serve("api");
