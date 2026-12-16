#!/usr/bin/env python3
"""Genera las tarjetas de precios de index.html a partir del bloque de datos.

Cómo cambiar precios o lo que incluye cada plan:
  1. Edita el JSON de <script type="application/json" id="planes-data"> en index.html.
  2. Ejecuta:  python3 herramientas/precios.py
     (regenera el HTML entre <!-- PLANES:INICIO --> y <!-- PLANES:FIN -->)
  Con --comprobar solo verifica que el HTML está al día (sale con error si no).
"""
import html, json, pathlib, re, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PAGINA = RAIZ / "index.html"
e = lambda s: html.escape(str(s), quote=True)


def explicacion(x):
    """«Cita: …» → el nombre del modo en negrita."""
    m = re.match(r"^(\w+): (.*)$", x)
    return f"<b>{e(m.group(1))}:</b> {e(m.group(2))}" if m else e(x)


def item(i):
    """Una línea de «lo que incluye»: texto solo, o {"t": título, "d": explicación (texto o lista)}."""
    if isinstance(i, str):
        return f'<li><div>{e(i)}</div></li>'
    d = i.get("d") or []
    d = [d] if isinstance(d, str) else d
    return f'<li><div>{e(i["t"])}' + ''.join(f'<span class="d">{explicacion(x)}</span>' for x in d) + '</div></li>'


def tarjeta(p, d):
    pid = "plan-" + p["id"]
    o = [f'<article class="plan{" dest" if p.get("destacado") else ""}" aria-labelledby="{pid}">']
    if p.get("etiqueta"):
        o.append(f' <span class="badge">{e(p["etiqueta"])}</span>')
    o.append(f' <h3 id="{pid}">{e(p["nombre"])}</h3>')
    o.append(f' <p class="for">{e(p["sub"])}</p>')
    if p.get("anual"):
        o.append(f' <p class="price"><span class="m">{e(p["mensual"])}<small>/mes</small></span>'
                 f'<span class="a">{e(p["anual"])}<small>/año</small></span></p>')
        o.append(f' <p class="eq a">Equivale a {e(p["anualMes"])}/mes</p>')
    else:
        o.append(f' <p class="price">{e(p["mensual"])}<small> {e(p.get("periodo", ""))}</small></p>')
    o.append(f' <p class="iva">{e(d["iva"])}</p>')
    if p.get("nota"):
        if p.get("notaAnual"):
            o.append(f' <p class="nota"><span class="m">{e(p["nota"])}</span><span class="a">{e(p["notaAnual"])}</span></p>')
        else:
            o.append(f' <p class="nota">{e(p["nota"])}</p>')
    o.append(' <ul>' + ''.join(item(i) for i in p["incluye"]) + '</ul>')
    attrs = f' data-origen="{pid}" data-plan="{e(p["nombre"])}"'
    if p.get("para"):
        attrs += f' data-para="{e(p["para"])}"'
    o.append(f' <a class="btn{"" if p.get("destacado") else " sec"}" href="#apuntate"{attrs}>{e(p["boton"])}</a>')
    o.append('</article>')
    return "\n".join(o)


def generar(d):
    s = d["selector"]
    partes = [
        '<fieldset class="periodo"><legend class="sr">Forma de pago</legend>',
        f' <input class="sr" type="radio" name="periodo" id="periodo-mensual" value="mensual" checked><label for="periodo-mensual">{e(s["mensual"])}</label>',
        f' <input class="sr" type="radio" name="periodo" id="periodo-anual" value="anual"><label for="periodo-anual">{e(s["anual"])} <span>({e(s["ahorro"])})</span></label>',
        '</fieldset>',
        '<div class="plans" id="planes">',
        *[tarjeta(p, d) for p in d["planes"]],
        '</div>',
        f'<p class="letra">{e(d["letraPequena"])}</p>',
    ]
    return "\n".join(partes)


def main():
    t = PAGINA.read_text(encoding="utf-8")
    m = re.search(r'<script type="application/json" id="planes-data">(.*?)</script>', t, re.S)
    nuevo = "<!-- PLANES:INICIO -->\n" + generar(json.loads(m.group(1))) + "\n<!-- PLANES:FIN -->"
    patron = re.compile(r"<!-- PLANES:INICIO -->.*?<!-- PLANES:FIN -->", re.S)
    actual = patron.search(t).group(0)
    if "--comprobar" in sys.argv:
        sys.exit(0 if actual == nuevo else "Las tarjetas no coinciden con los datos: ejecuta herramientas/precios.py")
    PAGINA.write_text(patron.sub(lambda _: nuevo, t), encoding="utf-8")
    print("Precios regenerados en", PAGINA.name)


if __name__ == "__main__":
    main()
