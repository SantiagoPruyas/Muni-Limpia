import ZONAS_JSON from './zonas.json';
import { toMinutes } from './schedule';

/** Zonas reales de recolección domiciliaria (KMZ del municipio). Generadas por scripts/build-app-data.py. */
export type Turno = 'diurno' | 'nocturno';

export interface Zona {
  id: string;
  turno: Turno;
  numero: number;
  nombre: string;
  /** Días de servicio (0 = domingo). */
  dias: number[];
  /** Horario del plan de trabajo, "HH:MM". */
  inicio: string;
  fin: string;
  conRecorrido: boolean;
  /** Anillos [lat, lng]. */
  poligonos: [number, number][][];
}

/** Franja de paso del camión. `fuente`: qué tan fina es la estimación. */
export interface Franja {
  desde: string;
  hasta: string;
  fuente: 'gps' | 'recorrido' | 'zona';
  /** Tramo del recorrido más cercano a la dirección, p. ej. "Junín entre Córdoba y Mendoza". */
  calle?: string;
}

export const ZONAS = ZONAS_JSON as Zona[];

// Modelo sin GPS, calibrado una vez con los datos de SmartMovePro (jul–nov 2026): el camión
// llega a la zona ~15 min después del horario del plan y la recorre en ~4 h (diurno) o ~3 h 15 (nocturno).
const MODELO: Record<Turno, { llegada: number; duracion: number }> = {
  diurno: { llegada: 15, duracion: 245 },
  nocturno: { llegada: 15, duracion: 195 },
};
// Margen de la franja estimada: ±20 min al empezar el recorrido, ±60 al terminarlo (el error crece con el turno).
const MARGEN = { inicio: 20, fin: 60 };
// Más lejos que esto del recorrido, la dirección no se asigna a un tramo y se da la franja de toda la zona.
const MAX_DIST_TRAMO_M = 150;

const MIN_DIA = 24 * 60;
const aHora = (min: number) => {
  const m = ((Math.round(min) % MIN_DIA) + MIN_DIA) % MIN_DIA;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const redondear5 = (min: number, hacia: 'abajo' | 'arriba') =>
  (hacia === 'abajo' ? Math.floor(min / 5) : Math.ceil(min / 5)) * 5;

function enAnillo(lat: number, lng: number, anillo: [number, number][]) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [yi, xi] = anillo[i];
    const [yj, xj] = anillo[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

/**
 * Zona que cubre el punto, o undefined si cae fuera de la recolección domiciliaria.
 * Los polígonos del KMZ se pisan en algunos bordes: ahí gana la zona en la que el punto está más adentro.
 */
export function zonaDe(lat: number, lng: number) {
  const candidatas = ZONAS.filter((z) => z.poligonos.some((a) => enAnillo(lat, lng, a)));
  if (candidatas.length < 2) return candidatas[0];
  // Solo cuentan los anillos que contienen el punto: en zonas de varios polígonos, uno vecino no la hace "menos profunda".
  const profundidad = (z: Zona) =>
    Math.min(
      ...z.poligonos
        .filter((a) => enAnillo(lat, lng, a))
        .flatMap((a) => a.map((p, i) => distSegmento([lat, lng], a[i === 0 ? a.length - 1 : i - 1], p)))
    );
  return candidatas.reduce((a, b) => (profundidad(b) > profundidad(a) ? b : a));
}

/**
 * Punto bien adentro de la zona, para su pin: entre los puntos de una malla que caen dentro,
 * el más lejano al borde. El promedio de los vértices puede caer afuera en zonas cóncavas.
 */
export function puntoInterior(zona: Zona): { lat: number; lng: number } {
  const todos = zona.poligonos.flat();
  const lats = todos.map((p) => p[0]);
  const lngs = todos.map((p) => p[1]);
  const [lat0, lat1, lng0, lng1] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const N = 24;
  let mejor = { lat: (lat0 + lat1) / 2, lng: (lng0 + lng1) / 2, dist: -1 };
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const lat = lat0 + ((lat1 - lat0) * i) / N;
      const lng = lng0 + ((lng1 - lng0) * j) / N;
      if (!zona.poligonos.some((a) => enAnillo(lat, lng, a))) continue;
      const dist = Math.min(
        ...zona.poligonos.flatMap((a) => a.map((p, k) => distSegmento([lat, lng], a[k === 0 ? a.length - 1 : k - 1], p)))
      );
      if (dist > mejor.dist) mejor = { lat, lng, dist };
    }
  }
  return { lat: mejor.lat, lng: mejor.lng };
}

/** Franja de toda la zona: desde que el camión llega hasta que termina el recorrido. */
export function franjaZona(zona: Zona): Franja {
  const llega = toMinutes(zona.inicio) + MODELO[zona.turno].llegada;
  return { desde: aHora(llega), hasta: aHora(llega + MODELO[zona.turno].duracion), fuente: 'zona' };
}

// Distancia en metros de un punto a un segmento, con proyección local (alcanza a escala de ciudad).
function distSegmento(p: [number, number], a: [number, number], b: [number, number]) {
  const kx = 111_320 * Math.cos((p[0] * Math.PI) / 180);
  const ky = 110_540;
  const [px, py, ax, ay, bx, by] = [p[1] * kx, p[0] * ky, a[1] * kx, a[0] * ky, b[1] * kx, b[0] * ky];
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// [orden, calle, hasta, avance 0-1, línea [lat, lng][]]
type Tramo = [number, string, string, number, [number, number][]];

// La hora medida con GPS es un extra: si el archivo no está (no se publica), la app estima con el recorrido.
const gpsOpcional = import.meta.glob<{ default: Record<string, Record<string, [string, string]>> }>('./pasos-gps.json');

/** Franja de paso para una dirección: GPS si hay, si no estimada con el recorrido, si no la de la zona. */
export async function franjaDePaso(zona: Zona, lat: number, lng: number): Promise<Franja> {
  if (!zona.conRecorrido) return franjaZona(zona);
  const tramos = ((await import('./tramos.json')).default as unknown as Record<string, Tramo[]>)[zona.id] ?? [];

  let mejor: { tramo: Tramo; dist: number } | undefined;
  for (const tramo of tramos) {
    const linea = tramo[4];
    for (let i = 1; i < linea.length; i++) {
      const dist = distSegmento([lat, lng], linea[i - 1], linea[i]);
      if (!mejor || dist < mejor.dist) mejor = { tramo, dist };
    }
  }
  if (!mejor || mejor.dist > MAX_DIST_TRAMO_M) return franjaZona(zona);

  const [orden, calle, hasta, avance] = mejor.tramo;
  const descripcion = `${calle} hasta ${hasta}`;

  const cargarGps = gpsOpcional['./pasos-gps.json'];
  const gps = cargarGps ? (await cargarGps()).default[zona.id]?.[String(orden)] : undefined;
  if (gps) {
    const hasta = toMinutes(gps[1]) < toMinutes(gps[0]) ? toMinutes(gps[1]) + MIN_DIA : toMinutes(gps[1]);
    return {
      desde: aHora(redondear5(toMinutes(gps[0]), 'abajo')),
      hasta: aHora(redondear5(hasta, 'arriba')),
      fuente: 'gps',
      calle: descripcion,
    };
  }

  const { llegada, duracion } = MODELO[zona.turno];
  const estimado = toMinutes(zona.inicio) + llegada + avance * duracion;
  const margen = MARGEN.inicio + (MARGEN.fin - MARGEN.inicio) * avance;
  return {
    desde: aHora(redondear5(estimado - margen, 'abajo')),
    hasta: aHora(redondear5(estimado + margen, 'arriba')),
    fuente: 'recorrido',
    calle: descripcion,
  };
}

// Textos de "Tu dirección" cuando no hay calle y altura: no sirven como dirección de un reclamo o un evento.
export const DIRECCION_MI_UBICACION = 'Mi ubicación';
export const DIRECCION_PUNTO_MAPA = 'Punto marcado en el mapa';
export const esDireccionGenerica = (texto: string) => texto === DIRECCION_MI_UBICACION || texto === DIRECCION_PUNTO_MAPA;

/** Dirección del vecino resuelta a su zona y su franja de paso. */
export interface MiDireccion {
  texto: string;
  lat: number;
  lng: number;
  zona: Zona;
  franja: Franja;
}

/** Ubica la dirección en su zona. null si cae fuera de la recolección domiciliaria. */
export async function resolverDireccion(d: { texto: string; lat: number; lng: number }): Promise<MiDireccion | null> {
  const zona = zonaDe(d.lat, d.lng);
  if (!zona) return null;
  return { ...d, zona, franja: await franjaDePaso(zona, d.lat, d.lng) };
}

const NOMBRE_DIAS: Record<string, string> = {
  '1,2,3,4,5,6': 'Lunes a sábado',
  '0,1,2,3,4,5': 'Domingo a viernes',
};
export const textoDias = (zona: Zona) => NOMBRE_DIAS[zona.dias.join(',')] ?? zona.dias.join(', ');
