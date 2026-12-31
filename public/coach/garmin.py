"""Tu Garmin: trae tus carreras a la app y pone tu plan en el reloj (librería no oficial garminconnect).

  python garmin.py entrar            una vez. Córrelo tú: pide correo y contraseña, que no se guardan.
  python garmin.py datos [--dias 90] [--si]   tus carreras; con --si las sube a la app
  python garmin.py subir [--dias 14] [--si]   el plan de los próximos días, al calendario y al reloj
Sin --si solo muestra lo que haría."""
import argparse, datetime as d, getpass, hashlib, json, re, sys, time
from pathlib import Path
import app

TOKENS = str(app.DATOS / "garmin")
MARCA = "2600 "        # así se reconocen los entrenamientos que puso este archivo; no toca los demás
CORRER = {"running", "track_running", "street_running", "trail_running", "treadmill_running"}
RUN = {"sportTypeId": 1, "sportTypeKey": "running", "displayOrder": 1}
FUERZA = {"sportTypeId": 5, "sportTypeKey": "strength_training", "displayOrder": 5}
TIPO = {"warmup": 1, "cooldown": 2, "interval": 3, "recovery": 4, "rest": 5, "repeat": 6}
FIN = {"lap.button": 1, "time": 2, "distance": 3, "iterations": 7, "reps": 10}
SEG = {"km": 1000, "m": 1, "min": 60, "s": 1}
# Ejercicio (por cómo empieza) -> nombres de Garmin. Los que no estén van solo con la nota.
EJERCICIOS = [
    ("Dominadas", "PULL_UP", "PULL_UP"),
    ("Fondos con los pies", "TRICEPS_EXTENSION", "BENCH_DIP"), ("Fondos", "TRICEPS_EXTENSION", "BODY_WEIGHT_DIP"),
    ("Rodillas al pecho, acostado", "CORE", "OPEN_KNEE_TUCKS"), ("Rodillas al pecho", "LEG_RAISE", "HANGING_KNEE_RAISE"),
    ("Sostén en L", "CORE", "L_SIT"), ("Sentadilla tocando", "SQUAT", "SQUAT"), ("Elevación de talones", "CALF_RAISE", "STANDING_CALF_RAISE"),
    ("Flexiones con manos", "PUSH_UP", "INCLINE_PUSH_UP"), ("Flexiones", "PUSH_UP", "PUSH_UP"),
    ("Plancha lateral", "PLANK", "SIDE_PLANK"), ("Plancha", "PLANK", "PLANK"), ("Sentadilla búlgara", "LUNGE", "DUMBBELL_BULGARIAN_SPLIT_SQUAT"),
    ("Sentadilla con maleta", "SQUAT", "GOBLET_SQUAT"), ("Sentadilla", "SQUAT", "SQUAT"), ("Zancada", "LUNGE", "LUNGE"),
    ("Puente a una", "HIP_RAISE", "SINGLE_LEG_HIP_RAISE"), ("Puente", "HIP_RAISE", "HIP_RAISE"),
    ("Peso muerto", "DEADLIFT", "SINGLE_LEG_ROMANIAN_DEADLIFT_WITH_DUMBBELL"), ("Talones a una", "CALF_RAISE", "SINGLE_LEG_STANDING_CALF_RAISE"),
    ("Talones con rodillas", "CALF_RAISE", "SEATED_CALF_RAISE"), ("Talones", "CALF_RAISE", "STANDING_CALF_RAISE"), ("Bicho muerto", "HIP_STABILITY", "DEAD_BUG"),
]

# ---------- plan -> entrenamiento de Garmin ----------
def num(t): return float(t.replace(",", "."))
def ritmo(r):
    """"6:30-7:15" -> segundos por km (rápido, lento), o None."""
    v = [int(m) * 60 + int(s) for m, s in re.findall(r"(\d+):(\d\d)", r or "")]
    return (min(v), max(v)) if v else None

def paso(clase, fin, valor=None, nota="", zona=None, suave=False):
    p = {"type": "ExecutableStepDTO", "stepType": {"stepTypeId": TIPO[clase], "stepTypeKey": clase, "displayOrder": TIPO[clase]},
         "description": nota[:200], "endCondition": {"conditionTypeId": FIN[fin], "conditionTypeKey": fin, "displayOrder": FIN[fin], "displayable": True},
         "targetType": {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target", "displayOrder": 1}}
    if valor is not None: p["endConditionValue"] = float(valor)
    if zona:
        rapido, lento = zona
        if suave: lento += 75      # en lo suave el reloj solo avisa si vas muy rápido
        elif lento - rapido < 10:  # con menos de 10 s/km de margen el reloj no para de pitar
            rapido, lento = (rapido + lento) / 2 - 5, (rapido + lento) / 2 + 5
        p["targetType"] = {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone", "displayOrder": 6}
        p["targetValueOne"], p["targetValueTwo"] = round(1000 / lento, 4), round(1000 / rapido, 4)
    return p

def repetir(n, pasos):
    return {"type": "RepeatGroupDTO", "stepType": {"stepTypeId": 6, "stepTypeKey": "repeat", "displayOrder": 6},
            "numberOfIterations": n, "workoutSteps": pasos, "smartRepeat": False, "skipLastRestStep": False,
            "endCondition": {"conditionTypeId": 7, "conditionTypeKey": "iterations", "displayOrder": 7, "displayable": False},
            "endConditionValue": float(n)}

def de_carrera(s):
    n, t, zona = s["n"].strip(), s["t"], ritmo(s.get("r"))
    suave = (s.get("z") or 2) <= 2
    nota = t + (f" · {s['r']}/km" if s.get("r") else "")
    clase = "warmup" if "calentamiento" in t else "cooldown" if re.search("soltar|enfr", t) else "interval"
    if m := re.fullmatch(r"(\d+) x (\d+(?:,\d+)?) (km|m|min|s)", n):
        veces, cuanto, u = int(m[1]), num(m[2]), m[3]
        rec = re.search(r"con (\d+(?:,\d+)?) (min|s)\b", t)
        descanso = num(rec[1]) * SEG[rec[2]] if rec else 60
        como = "Camina" if "caminando" in t else "Trote muy suave"
        return repetir(veces, [paso("interval", "distance" if u in ("km", "m") else "time", cuanto * SEG[u], nota, zona, suave),
                               paso("recovery", "time", descanso, como)])
    if m := re.fullmatch(r"(\d+(?:,\d+)?) (km|m|min|s)", n):
        cuanto, u = num(m[1]), m[2]
        trote = re.search(r"(\d+(?:,\d+)?) min de trote.*? y (\d+(?:,\d+)?) min caminando", t)
        if trote and u == "km":        # trotar y caminar por tramos: se arma por tiempo, con la distancia como guía
            a, b = num(trote[1]), num(trote[2])
            veces = max(1, round(cuanto * ((zona[1] if zona else 450) / 60) / (a + b)))
            return repetir(veces, [paso("interval", "time", a * 60, "Trote suave", zona, True), paso("recovery", "time", b * 60, "Camina")])
        return paso(clase, "distance" if u in ("km", "m") else "time", cuanto * SEG[u], nota, zona, suave)
    print(f"   aviso: no entendí «{n}», va como paso libre (botón vuelta)")
    return paso(clase, "lap.button", None, f"{n} {nota}", zona, suave)

def de_fuerza(e):
    nota = " · ".join(x for x in (f"{e['n']}: {e['r']}" if e["r"] else e["n"], e["c"]) if x)
    m = re.search(r"\d+", e["r"])
    if not e["s"]:
        t = re.search(r"(\d+) min", e["n"])
        return paso("interval", "time", int(t[1]) * 60, nota) if t else paso("interval", "lap.button", None, nota)
    if not m: p = paso("interval", "lap.button", None, nota)
    else:
        n = int(m[0]) * (2 if "por lado" in e["r"] else 1)      # Garmin cuenta los dos lados juntos
        if re.search(r"\d\s*min\b", e["r"]): p = paso("interval", "time", n * 60, nota)
        elif re.search(r"\d\s*s\b", e["r"]): p = paso("interval", "time", n, nota)
        else: p = paso("interval", "reps", n, nota)
    if nombres := next((x for x in EJERCICIOS if e["n"].startswith(x[0])), None):
        p["category"], p["exerciseName"] = nombres[1], nombres[2]
    return repetir(e["s"], [p, paso("rest", "time", 60)])

def entrenamiento(dia):
    corre = dia["t"] == "carrera"
    pasos = [de_carrera(s) for s in dia["pasos"]] if corre else [de_fuerza(e) for e in dia["ej"]]
    n = 0
    for p in pasos:                        # stepOrder corrido, también dentro de repeticiones
        n += 1; p["stepOrder"] = n
        for q in p.get("workoutSteps", []): n += 1; q["stepOrder"] = n
    deporte = RUN if corre else FUERZA
    return {"workoutName": f"{MARCA}S{dia['sem']} {dia['titulo']}"[:40], "description": str(dia.get("detalle", ""))[:500],
            "sportType": deporte, "estimatedDurationInSecs": int(dia["km"] * 450) if corre else 1800,
            "workoutSegments": [{"segmentOrder": 1, "sportType": deporte, "workoutSteps": pasos}]}

# ---------- Garmin ----------
def conectar():
    from garminconnect import Garmin
    if not (Path(TOKENS) / "garmin_tokens.json").exists(): sys.exit("Falta conectar: python garmin.py entrar")
    g = Garmin()
    try: g.login(TOKENS)
    except Exception as e: sys.exit(f"La conexión venció ({type(e).__name__}). Corre otra vez: python garmin.py entrar")
    return g

def entrar():
    from garminconnect import Garmin
    g = Garmin(input("Correo de Garmin: ").strip(), getpass.getpass("Contraseña (no se ve al escribir): "),
               prompt_mfa=lambda: input("Código de verificación: ").strip())
    try: g.login(TOKENS)
    except Exception as e: sys.exit(f"No se pudo conectar: {type(e).__name__}: {e}")
    print("Conectado. La sesión queda en este computador; la contraseña no se guarda.")

def datos(g, dias, si):
    hoy = d.date.today()
    nuevas = [{"f": a["startTimeLocal"][:10], "h": a["startTimeLocal"][11:16], "km": round(a["distance"] / 1000, 2),
               "s": round(a["duration"]), "sube": round(a.get("elevationGain") or 0), "cal": round(a.get("calories") or 0)}
              for a in g.get_activities_by_date(str(hoy - d.timedelta(dias)), str(hoy))
              if (a.get("activityType") or {}).get("typeKey") in CORRER and a.get("distance") and a.get("duration")]
    for r in sorted(nuevas, key=lambda r: r["f"]): print(r["f"], f"{r['km']:.2f} km", f"{r['s'] // 60} min")
    print(len(nuevas), "carreras en Garmin,", round(sum(r["km"] for r in nuevas), 1), "km")
    if not si or not nuevas: return
    # La app guarda una sola lista: se suma a la que ya había para no perder las viejas.
    estado, _ = app.pedir("/api/state")
    dias_nuevos = {r["f"] for r in nuevas}
    antes = [r for r in (estado["garmin"] or {}).get("runs", []) if r["f"] not in dias_nuevos]
    pedida = (estado["pedidos"].get("sync") or {}).get("ts", 0)
    r, _ = app.pedir("/api/me", {"archivo": {"source": "garmin", "runs": antes + nuevas}, "leido": pedida})
    print("En la app quedaron", r["runs"], "carreras.")

def programados(g, a, b):
    vistos, mes = {}, d.date(a.year, a.month, 1)
    while mes <= b:
        for i in (g.get_scheduled_workouts(mes.year, mes.month) or {}).get("calendarItems") or []:
            if i.get("itemType") == "workout" and str(a) <= (i.get("date") or "") <= str(b) and (i.get("title") or "").startswith(MARCA):
                vistos[i["id"]] = (i["date"], i["id"], i.get("workoutId"), i["title"])
        mes = (mes + d.timedelta(32)).replace(day=1)
    return sorted(vistos.values())

def subir(g, plan, a, b, si):
    subidos = app.cargar("subidos.json") or {}
    quiero = {x["f"]: entrenamiento(x) for x in plan["dias"] if str(a) <= x["f"] <= str(b)}
    hay = programados(g, a, b) if g else []
    fallos = 0
    for f in sorted(set(quiero) | {x[0] for x in hay}):
        w, mios, antes = quiero.get(f), [x for x in hay if x[0] == f], subidos.get(f, {})
        firma = hashlib.sha1(json.dumps(w, sort_keys=True).encode()).hexdigest() if w else None
        if w and len(mios) == 1 and antes.get("firma") == firma: print("ya está  ", f, w["workoutName"]); continue
        try:
            for _, puesto, plantilla, nombre in mios:            # el plan cambió: fuera lo viejo
                print("quitar   " if si else "quitaría ", f, nombre)
                if si:
                    g.unschedule_workout(puesto)
                    if plantilla and plantilla == antes.get("id"): g.delete_workout(plantilla)
            if w:
                print("subir    " if si else "subiría  ", f, w["workoutName"], flush=True)
                if si:
                    nuevo = g.upload_workout(w)["workoutId"]
                    g.schedule_workout(nuevo, f)
                    subidos[f] = {"firma": firma, "id": nuevo}
                    app.guardar("subidos.json", subidos)
                    time.sleep(0.5)
        except Exception as e:
            fallos += 1; print("FALLÓ    ", f, type(e).__name__, str(e)[:120], flush=True)
            if fallos == 3: sys.exit("Tres fallos: paré. Vuelve a correrlo, sigue donde quedó.")
    if si: print("Sincroniza el reloj con Garmin Connect para que aparezcan.")

def main(argv=None, cliente=None):
    if hasattr(sys.stdout, "reconfigure"): sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("orden", choices=["entrar", "datos", "subir"])
    p.add_argument("--dias", type=int); p.add_argument("--si", action="store_true")
    a = p.parse_args(argv)
    if a.orden == "entrar": return entrar()
    if a.orden == "datos": return datos(cliente or conectar(), a.dias or 90, a.si)
    plan = app.cargar("plan.json") or sys.exit("Primero: python app.py leer")
    hoy = d.date.today()
    subir(cliente or conectar(), plan, hoy, hoy + d.timedelta((a.dias or 14) - 1), a.si)

if __name__ == "__main__": main()
