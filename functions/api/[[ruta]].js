// ¿Sigues vivo? · lista de espera en Cloudflare Pages (registro, contador y exportación)
// Necesita un espacio KV enlazado con el nombre LISTA y, para exportar, la variable EXPORT_KEY.
// [SERVICIO FORMULARIO]: ahora los correos se guardan aquí (Cloudflare KV). Si pasas a Brevo, MailerLite
// u otra base de datos en la UE, cambia la función registro() y la política de privacidad.
const OBJETIVO = 5000;
const PARA = new Set(["para-mi", "para-mis-padres", "para-los-dos"]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
// Textos exactos de las casillas: se guardan con cada registro como prueba del consentimiento.
// Si cambias el texto en index.html, cambia también la versión y el texto aquí.
const CONSENTIMIENTO = {
  version: "2026-12-16",
  privacidad: "He leído la política de privacidad.",
  novedades: "Quiero recibir un correo cuando salga la app.",
};
const CONSENTIMIENTO_ANTIGUO = { version: "2026-12-01", acepto: "Acepto la política de privacidad y que me aviséis por correo del lanzamiento." };
const limpio = (v, n = 60) => String(v || "").replace(/[^\p{L}\p{N}._\- ]/gu, "").slice(0, n);

async function sha(email) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return "e/" + [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function claves(kv) {
  const out = []; let cursor;
  do { const r = await kv.list({ prefix: "e/", cursor }); out.push(...r.keys.map((k) => k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor);
  return out;
}
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", ...h } });

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (!env.LISTA) return json({ error: "Falta enlazar el KV LISTA" }, 500);
  if (url.pathname === "/api/contador") return json({ total: (await claves(env.LISTA)).length, objetivo: OBJETIVO }, 200, { "cache-control": "public, max-age=20" });
  if (url.pathname === "/api/exportar") return exportar(url, env);
  if (url.pathname === "/api/registro") return registro(request, env);
  return json({ error: "No encontrado" }, 404);
}

async function registro(req, env) {
  if (req.method !== "POST") return new Response("Método no permitido", { status: 405 });
  const html = !(req.headers.get("accept") || "").includes("application/json");
  let d;
  try { d = (req.headers.get("content-type") || "").includes("application/json") ? await req.json() : Object.fromEntries(await req.formData()); }
  catch { return resp(html, 400, { error: "Datos no válidos" }); }
  if (d.web) return resp(html, 200, { ok: true, nuevo: true });
  const email = String(d.email || "").trim().toLowerCase();
  const para = PARA.has(d.para) ? d.para : "para-mi";
  if (!email) return resp(html, 400, { campo: "email", error: "Escribe tu correo electrónico para poder avisarte." });
  if (!EMAIL.test(email)) return resp(html, 400, { campo: "email", error: "Revisa tu correo: parece que falta algo (por ejemplo, nombre@correo.com)." });
  const antiguo = !!d.acepto && !d.privacidad && !d.novedades; // páginas antiguas en caché, con una sola casilla
  if (!antiguo && !d.privacidad) return resp(html, 400, { campo: "privacidad", error: "Marca la casilla de la política de privacidad para continuar." });
  if (!antiguo && !d.novedades) return resp(html, 400, { campo: "novedades", error: "Marca la casilla para que podamos escribirte cuando salga la app." });
  const ahora = new Date().toISOString();
  // UTM: del formulario o, si no vienen, de la dirección desde la que se envió
  let ref = {};
  try { ref = Object.fromEntries(new URL(req.headers.get("referer") || "").searchParams); } catch {}
  const k = await sha(email);
  const ya = await env.LISTA.get(k);
  if (!ya) await env.LISTA.put(k, JSON.stringify({
    email, para, fecha: ahora,
    origen: limpio(d.origen, 40),
    utm_source: limpio(d.utm_source || ref.utm_source),
    utm_campaign: limpio(d.utm_campaign || ref.utm_campaign),
    consentimiento: antiguo
      ? { fecha: ahora, version: CONSENTIMIENTO_ANTIGUO.version, textos: [CONSENTIMIENTO_ANTIGUO.acepto] }
      : { fecha: ahora, version: CONSENTIMIENTO.version, textos: [CONSENTIMIENTO.privacidad, CONSENTIMIENTO.novedades] },
  }));
  const ks = await claves(env.LISTA);
  const total = ks.length + (!ya && !ks.includes(k) ? 1 : 0); // KV tarda unos segundos en listar lo nuevo
  return resp(html, 200, { ok: true, nuevo: !ya, total, objetivo: OBJETIVO });
}
function resp(html, status, c) {
  if (html) return c.ok
    ? new Response(null, { status: 303, headers: { Location: "/gracias.html" + (c.nuevo === false ? "?ya=1" : c.total && c.total <= OBJETIVO ? "?oferta=1" : "") } })
    : new Response(`<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Revisa el formulario · ¿Sigues vivo?</title><body style="margin:0;background:#fffaf7;color:#1a1414;font:19px/1.6 system-ui,sans-serif;padding:40px 20px"><main style="max-width:560px;margin:auto"><p style="font-weight:700">${c.error}</p><p><a href="/#apuntate" style="color:#9e130f">Volver al formulario</a></p></main></body></html>`, { status, headers: { "content-type": "text/html; charset=utf-8" } });
  return json(c, status);
}
async function exportar(url, env) {
  if (!env.EXPORT_KEY || url.searchParams.get("clave") !== env.EXPORT_KEY) return new Response("No autorizado", { status: 401 });
  const ks = await claves(env.LISTA), P = 1000, pag = Math.max(1, parseInt(url.searchParams.get("pagina") || "1", 10));
  const trozo = ks.slice((pag - 1) * P, pag * P), filas = [];
  for (let i = 0; i < trozo.length; i += 50) {
    const lote = await Promise.all(trozo.slice(i, i + 50).map((k) => env.LISTA.get(k, "json")));
    for (const r of lote) if (r) filas.push([r.email, r.para, r.fecha, r.origen, r.utm_source, r.utm_campaign, r.consentimiento?.fecha, r.consentimiento?.version, (r.consentimiento?.textos || []).join(" | ")].map((x) => `"${String(x ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`).join(","));
  }
  return new Response("email,para,fecha,origen,utm_source,utm_campaign,consentimiento_fecha,consentimiento_version,consentimiento_textos\n" + filas.join("\n") + "\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="lista-espera-${pag}.csv"`, "cache-control": "no-store" } });
}
