"""Datos de zonas para la app (src/data/), sin depender del GPS.

Base (siempre): polígonos del KMZ, recorridos de data/routes (Excel 2021) y horario del plan.
La hora aproximada de paso por cada tramo se estima con su avance en el recorrido.

Extra (opcional): si existe data/smartmove/analisis/pasos-tramo/, escribe src/data/pasos-gps.json
con la hora típica real de paso por tramo. La app funciona igual sin ese archivo.

Salida:
  src/data/zonas.json       zonas: turno, días, horario, polígono (se carga al inicio)
  src/data/tramos.json      tramos de cada recorrido con su avance (se carga al buscar una dirección)
  src/data/pasos-gps.json   solo si hay análisis de GPS (fuera de git)

Uso:
  python -I scripts/build-app-data.py
"""

import importlib.util
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
OUT = ROOT / 'src' / 'data'
PASOS = DATA / 'smartmove' / 'analisis' / 'pasos-tramo'

# Horario del plan por turno y días de servicio (0 = domingo, como Date.getDay()).
# El nocturno no sale el sábado a la noche.
TURNOS = {
    'diurno': {'dias': [1, 2, 3, 4, 5, 6], 'inicio': '07:00', 'fin': '13:00'},
    'nocturno': {'dias': [0, 1, 2, 3, 4, 5], 'inicio': '21:00', 'fin': '03:00'},
}
# Tolerancia de simplificación de las líneas, en metros.
SIMPLIFICAR_M = {'poligono': 12, 'tramo': 4}

spec = importlib.util.spec_from_file_location('build_routes', ROOT / 'scripts' / 'build-routes.py')
build_routes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_routes)


def simplificar(pts: list, tol: float) -> list:
    """Douglas-Peucker sobre [(lat, lng)] con distancias en metros."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    dist = [build_routes.dist_to_segment(p, a, b) for p in pts[1:-1]]
    i = max(range(len(dist)), key=dist.__getitem__)
    if dist[i] <= tol:
        return [a, b]
    return simplificar(pts[:i + 2], tol)[:-1] + simplificar(pts[i + 1:], tol)


def redondear(pts):
    return [[round(lat, 5), round(lng, 5)] for lat, lng in pts]


def main():
    zonas, tramos, pasos = [], {}, {}
    for (turno, n), anillos in sorted(build_routes.load_zones().items()):
        zid = f'{turno}-{n:02d}'
        poligonos = [redondear(simplificar([(lat, lng) for lng, lat in a], SIMPLIFICAR_M['poligono'])) for a in anillos]

        ruta_json = DATA / 'routes' / f'{zid}.json'
        ruta = json.loads(ruta_json.read_text(encoding='utf-8')) if ruta_json.exists() else None
        if ruta:
            segs = [s for s in ruta['segments'] if s.get('path')]
            total = sum(s['km'] for s in segs)
            antes, lista = 0.0, []
            for s in segs:
                # Avance (0 a 1) a mitad del tramo: con eso la app estima la hora de paso.
                avance = (antes + s['km'] / 2) / total
                antes += s['km']
                lista.append([s['order'], s['street'], s['to'], round(avance, 3),
                              redondear(simplificar([tuple(p) for p in s['path']], SIMPLIFICAR_M['tramo']))])
            tramos[zid] = lista

        zonas.append({
            'id': zid, 'turno': turno, 'numero': n,
            'nombre': f"Zona {n} {'diurna' if turno == 'diurno' else 'nocturna'}",
            **TURNOS[turno],
            'conRecorrido': bool(ruta),
            'poligonos': poligonos,
        })

        p = PASOS / f'{zid}.json'
        if p.exists():
            r = json.loads(p.read_text(encoding='utf-8'))
            pasos[zid] = {str(t['order']): [t['paso_p10'], t['paso_p90']]
                          for t in r['tramos'] if t['jornadas'] and t['cobertura_pct'] >= 30}

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'zonas.json').write_text(json.dumps(zonas, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (OUT / 'tramos.json').write_text(json.dumps(tramos, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(zonas)} zonas, {sum(map(len, tramos.values()))} tramos en {len(tramos)} recorridos')
    if pasos:
        (OUT / 'pasos-gps.json').write_text(json.dumps(pasos, separators=(',', ':')), encoding='utf-8')
        print(f'GPS: hora de paso en {sum(map(len, pasos.values()))} tramos de {len(pasos)} zonas')


if __name__ == '__main__':
    main()
