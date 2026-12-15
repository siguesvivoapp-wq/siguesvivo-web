// ¿Sigues vivo? · lista de espera: registro, contador y exportación (todo en uno)
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const OBJETIVO = 5000;
const PARA = new Set(["para-mi", "para-mis-padres", "para-los-dos"]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const lista = () => getStore({ name: "lista-espera", consistency: "strong" });
const clave = (email) => "e/" + createHash("sha256").update(email).digest("hex");

async function claves(store) {
  const out = [];
  for await (const page of store.list({ prefix: "e/", paginate: true })) for (const b of page.blobs) out.push(b.key);
  return out;
}

export default async (req) => {
  const url = new URL(req.url);
  if (url.pathname === "/api/contador") return contador();
  if (url.pathname === "/api/exportar") return exportar(url);
  return registro(req);
};

async function contador() {
  const total = (await claves(lista())).length;
  return Response.json({ total, objetivo: OBJETIVO }, {
    headers: { "Cache-Control": "public, max-age=0, must-revalidate", "Netlify-CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" },
  });
}

async function registro(req) {
  if (req.method !== "POST") return new Response("Método no permitido", { status: 405 });
  const html = !(req.headers.get("accept") || "").includes("application/json");
  let datos;
  try {
    const tipo = req.headers.get("content-type") || "";
    datos = tipo.includes("application/json") ? await req.json() : Object.fromEntries(await req.formData());
  } catch {
    return respuesta(html, 400, { error: "Datos no válidos" });
  }
  if (datos.web) return respuesta(html, 200, { ok: true }); // trampa anti-bots
  const email = String(datos.email || "").trim().toLowerCase();
  const para = PARA.has(datos.para) ? datos.para : "para-mi";
  if (!EMAIL.test(email)) return respuesta(html, 400, { error: "Ese email no parece válido" });
  if (!datos.acepto) return respuesta(html, 400, { error: "Necesitamos que aceptes la política de privacidad" });
  const store = lista();
  const k = clave(email);
  const ya = await store.get(k);
  if (!ya) await store.setJSON(k, { email, para, fecha: new Date().toISOString(), origen: String(datos.origen || "").slice(0, 40) });
  const total = (await claves(store)).length;
  return respuesta(html, 200, { ok: true, nuevo: !ya, total, objetivo: OBJETIVO });
}

function respuesta(html, status, cuerpo) {
  if (html) {
    if (cuerpo.ok) return new Response(null, { status: 303, headers: { Location: "/gracias.html" } });
    return new Response(`<meta charset="utf-8"><p style="font:18px sans-serif;padding:40px">${cuerpo.error}. <a href="/">Volver</a></p>`, { status, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return Response.json(cuerpo, { status });
}

// Descarga privada en CSV: /api/exportar?clave=TU_CLAVE&pagina=1  (clave = variable EXPORT_KEY de Netlify)
async function exportar(url) {
  const secreto = process.env.EXPORT_KEY;
  if (!secreto || url.searchParams.get("clave") !== secreto) return new Response("No autorizado", { status: 401 });
  const POR_PAGINA = 1000;
  const pagina = Math.max(1, parseInt(url.searchParams.get("pagina") || "1", 10));
  const store = lista();
  const todas = await claves(store);
  const trozo = todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const filas = [];
  for (let i = 0; i < trozo.length; i += 50) {
    const lote = await Promise.all(trozo.slice(i, i + 50).map((k) => store.get(k, { type: "json" })));
    for (const r of lote) if (r) filas.push([r.email, r.para, r.fecha, r.origen || ""].map((x) => `"${String(x).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`).join(","));
  }
  const paginas = Math.max(1, Math.ceil(todas.length / POR_PAGINA));
  return new Response("email,para,fecha,origen\n" + filas.join("\n") + "\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="lista-espera-${pagina}-de-${paginas}.csv"`, "cache-control": "no-store" },
  });
}

export const config = { path: ["/api/registro", "/api/contador", "/api/exportar"] };
