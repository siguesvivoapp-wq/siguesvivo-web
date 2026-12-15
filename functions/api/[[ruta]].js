// ¿Sigues vivo? · lista de espera en Cloudflare Pages (registro, contador y exportación)
// Necesita un espacio KV enlazado con el nombre LISTA y, para exportar, la variable EXPORT_KEY.
const OBJETIVO = 5000;
const PARA = new Set(["para-mi", "para-mis-padres", "para-los-dos"]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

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
  if (d.web) return resp(html, 200, { ok: true });
  const email = String(d.email || "").trim().toLowerCase();
  const para = PARA.has(d.para) ? d.para : "para-mi";
  if (!EMAIL.test(email)) return resp(html, 400, { error: "Ese email no parece válido" });
  if (!d.acepto) return resp(html, 400, { error: "Necesitamos que aceptes la política de privacidad" });
  const k = await sha(email);
  const ya = await env.LISTA.get(k);
  if (!ya) await env.LISTA.put(k, JSON.stringify({ email, para, fecha: new Date().toISOString(), origen: String(d.origen || "").slice(0, 40) }));
  const ks = await claves(env.LISTA);
  const total = ks.length + (!ya && !ks.includes(k) ? 1 : 0); // KV tarda unos segundos en listar lo nuevo
  return resp(html, 200, { ok: true, nuevo: !ya, total, objetivo: OBJETIVO });
}
function resp(html, status, c) {
  if (html) return c.ok ? new Response(null, { status: 303, headers: { Location: "/gracias.html" } }) : new Response(`<meta charset="utf-8"><p style="font:18px sans-serif;padding:40px">${c.error}. <a href="/">Volver</a></p>`, { status, headers: { "content-type": "text/html; charset=utf-8" } });
  return json(c, status);
}
async function exportar(url, env) {
  if (!env.EXPORT_KEY || url.searchParams.get("clave") !== env.EXPORT_KEY) return new Response("No autorizado", { status: 401 });
  const ks = await claves(env.LISTA), P = 1000, pag = Math.max(1, parseInt(url.searchParams.get("pagina") || "1", 10));
  const trozo = ks.slice((pag - 1) * P, pag * P), filas = [];
  for (let i = 0; i < trozo.length; i += 50) {
    const lote = await Promise.all(trozo.slice(i, i + 50).map((k) => env.LISTA.get(k, "json")));
    for (const r of lote) if (r) filas.push([r.email, r.para, r.fecha, r.origen || ""].map((x) => `"${String(x).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`).join(","));
  }
  return new Response("email,para,fecha,origen\n" + filas.join("\n") + "\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="lista-espera-${pag}.csv"`, "cache-control": "no-store" } });
}
