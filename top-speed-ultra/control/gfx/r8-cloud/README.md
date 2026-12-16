# 8D · Account & saves

Open More → Profile → Account & saves. The left side in each pair is the same profile before adding the account entry. The right side is the default offline panel. Sign-in actions and uploads require an explicitly configured sandbox project.

| Style | 375 × 812 | 1440 × 810 |
|---|---|---|
| Retro | [Before](before-low-375.jpg) · [After](after-low-375.jpg) | [Before](before-low-1440.jpg) · [After](after-low-1440.jpg) |
| Ultra | [Before](before-ultra-375.jpg) · [After](after-ultra-375.jpg) | [Before](before-ultra-1440.jpg) · [After](after-ultra-1440.jpg) |

Both runs of `tests/cloud-panel.mjs` passed all four captures on frozen HTML (set GAME_HTML and add --before on the original). Chromium used SwiftShader. The road loop was held behind the static menu. The new panel fit, closed, raised no page errors and triggered no HTTPS requests. JPEG quality 80, maximum 67 KiB. Build size 14,229,907 bytes, up 18,189.

The Supabase fixture covered nine database/Edge scenarios. Three Apple bridge and verification groups passed. The client PKCE/nonce, local save recovery, and analytics checks passed. See `server/supabase/ULTRA_ACCOUNTS.md`. These results measure software and local fixtures. Apple credentials, native sheets, production policy, real certificates and device performance require external validation.
