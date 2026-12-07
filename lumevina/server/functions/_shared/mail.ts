// Lumevina — sending email (Resend), shared by every function that writes to
// clients or to Evelyn. Without RESEND_API_KEY it does nothing, so the rest
// still works while email isn't set up.
//
// Secrets: RESEND_API_KEY, FROM_EMAIL ("Lumevina Aesthetics Spa <hello@her-domain>")

export const esc = (t: unknown) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
export const money = (cents: number) => "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

export async function sendEmail(to: string, subject: string, html: string, replyTo?: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("FROM_EMAIL") ?? "Lumevina Aesthetics Spa <hello@lumevina.com>",
      to, subject, html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  }).catch((e) => { console.error("email", e); return null; });
  return !!res?.ok;
}

/** Lumevina's email look (Dec 7 2026): the logo on linen, a white card with a serif heading, a quiet footer.
 *  Inline styles only (email apps strip <style>); web fonts don't load in most inboxes, so the serif falls back to Georgia. */
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const siteUrl = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
export function page(title: string, body: string) {
  const site = siteUrl();
  const logo = site ? `<img src="${esc(site)}/img/logo-ink.png" width="160" height="100" alt="Lumevina Aesthetics Spa" style="display:block;margin:0 auto 18px;border:0;width:160px;height:auto">` : `<p style="margin:0 0 18px;text-align:center;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#7D5A44">Lumevina Aesthetics Spa</p>`;
  return `<div style="background:#F5F1EA;padding:28px 12px;font-family:${SANS};color:#161412">
  <div style="max-width:520px;margin:0 auto">
    ${logo}
    <div style="background:#FFFFFF;border:1px solid #E6DDD1;border-radius:20px;padding:30px 24px 26px">
      <h1 style="margin:0 0 16px;font-family:${SERIF};font-weight:500;font-size:30px;line-height:1.15;letter-spacing:-.01em;color:#161412">${esc(title)}</h1>
      ${body}
    </div>
    <p style="margin:20px 0 0;text-align:center;font-size:12px;line-height:1.6;color:#7D5A44">Lumevina Aesthetics Spa · Woodland Hills, CA${site ? `<br><a href="${esc(site)}" style="color:#7D5A44">${esc(site.replace(/^https?:\/\//, ""))}</a>` : ""}</p>
  </div>
</div>`;
}

/** A soft linen box with a small heading, for "what happens next" and pickup details. */
export function infoBox(heading: string, html: string) {
  return `<div style="margin:20px 0 0;background:#F5F1EA;border-radius:14px;padding:16px 18px">
  <p style="margin:0 0 8px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#7D5A44">${esc(heading)}</p>
  <div style="font-size:15px;line-height:1.55;color:#161412">${html}</div>
</div>`;
}

/** A dark pill button. */
export function button(href: string, label: string) {
  return `<p style="margin:20px 0 4px"><a href="${esc(href)}" style="display:inline-block;background:#161412;color:#F5F1EA;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:600;font-size:15px">${esc(label)}</a></p>`;
}
