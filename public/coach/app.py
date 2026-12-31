"""Tu coach y la app 2600. Solo usa tu usuario y tu código; todo queda en mis-datos/ de esta carpeta.

  python app.py entrar          una vez (la sesión dura meses). Córrelo tú: pide el código.
  python app.py leer            baja tu plan, tus carreras, tu perfil y lo que pediste en la app
  python app.py enviar          revisa mis-datos/plan.json sin guardar nada
  python app.py enviar --si     lo guarda en la app
"""
import getpass, json, sys, urllib.error, urllib.request
from pathlib import Path

DATOS = Path(__file__).resolve().parent / "mis-datos"
ERRORES = {"code": "usuario o código incorrecto", "attempts": "demasiados intentos, espera un rato",
           "login": "la sesión venció: corre  python app.py entrar", "owner": "el plan del dueño de la app se envía de otra forma"}

def guardar(nombre, que):
    DATOS.mkdir(exist_ok=True)
    (DATOS / nombre).write_text(json.dumps(que, ensure_ascii=False, indent=1), encoding="utf-8")

def cargar(nombre):
    ruta = DATOS / nombre
    return json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else None

def pedir(ruta, datos=None, sesion=None):
    s = sesion or cargar("sesion.json") or sys.exit("Primero: python app.py entrar")
    p = urllib.request.Request(s["url"] + ruta, data=None if datos is None else json.dumps(datos).encode(),
                               headers={"content-type": "application/json", "cookie": s.get("cookie", "")})
    try:
        with urllib.request.urlopen(p, timeout=60) as r:
            return json.load(r), r.headers.get("set-cookie", "")
    except urllib.error.HTTPError as e:
        try: cuerpo = json.load(e)
        except Exception: cuerpo = {}
        sys.exit(f"La app respondió {e.code}: {cuerpo.get('why') or ERRORES.get(cuerpo.get('error'), cuerpo.get('error', ''))}")
    except urllib.error.URLError as e:
        sys.exit(f"No pude conectar con {s['url']}: {e.reason}")

def entrar():
    url = input("Dirección de la app (https://...): ").strip().rstrip("/")
    if not url.startswith(("https://", "http://localhost", "http://127.0.0.1")): sys.exit("La dirección debe empezar por https://")
    usuario = input("Tu usuario: ").strip().lower()
    _, cookie = pedir("/api/login", {"user": usuario, "code": getpass.getpass("Tu código (no se ve al escribir): ").strip()}, {"url": url})
    guardar("sesion.json", {"url": url, "user": usuario, "cookie": cookie.split(";")[0]})
    print("Listo. Ahora: python app.py leer")

def leer():
    e, _ = pedir("/api/state")
    guardar("estado.json", e)
    plan = {k: v for k, v in (e["plan"] or {}).items() if k != "comida"}
    if plan: guardar("plan.json", plan)
    pedidos = e["pedidos"]
    # Hasta dónde se leyó: al enviar el plan, solo eso queda como atendido.
    guardar("leido.json", max([c["ts"] for c in pedidos.get("cambios", [])] + [pedidos.get("plan", {}).get("ts", 0)]))
    carreras = (e["garmin"] or {}).get("runs", [])
    print(f"{e['user']['name']}: {len(plan.get('dias', []))} días de plan, {len(carreras)} carreras, {len(e['checks'])} marcas.")
    for c in pedidos.get("cambios", []):
        if not c.get("done"): print("Pide un cambio:", c["text"])
    if pedidos.get("plan") and not pedidos["plan"].get("done"): print("Pide su plan.")
    if pedidos.get("sync") and not pedidos["sync"].get("done"): print("Pide sincronizar: python garmin.py datos --si")
    print("Todo quedó en mis-datos/ (estado.json y plan.json).")

def enviar(si):
    plan = cargar("plan.json") or sys.exit("No hay mis-datos/plan.json")
    leido = cargar("leido.json")
    if leido is None: sys.exit("Primero: python app.py leer")
    r, _ = pedir("/api/me", {"programa": plan, "leido": leido} if si else {"programa": plan, "simular": True})
    print(f"{'Guardado' if si else 'El plan está bien'}: {r['dias']} días." + ("" if si else " Para guardarlo: enviar --si"))

if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"): sys.stdout.reconfigure(encoding="utf-8")
    orden = sys.argv[1] if len(sys.argv) > 1 else ""
    if orden == "entrar": entrar()
    elif orden == "leer": leer()
    elif orden == "enviar": enviar("--si" in sys.argv)
    else: print(__doc__)
