import { ZoneLocation } from '../types';
import { MiDireccion, Zona, franjaZona, textoDias } from '../data/zonas';

// Solo en este navegador: la dirección del vecino no sale del teléfono.
const CLAVE = 'muni-limpia:mi-direccion';
type Guardada = Pick<MiDireccion, 'texto' | 'lat' | 'lng'>;

export function cargarDireccion(): Guardada | null {
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Guardada) : null;
  } catch {
    return null;
  }
}

export function guardarDireccion({ texto, lat, lng }: Guardada) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ texto, lat, lng }));
  } catch {
    // Sin almacenamiento (modo privado): la dirección dura lo que dure la sesión.
  }
}

export function borrarDireccion() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}

// Centro aproximado de la zona (promedio de los vértices del anillo más grande), para su pin en el mapa.
const centro = (zona: Zona) => {
  const anillo = zona.poligonos.reduce((a, b) => (b.length > a.length ? b : a));
  const lat = anillo.reduce((s, p) => s + p[0], 0) / anillo.length;
  const lng = anillo.reduce((s, p) => s + p[1], 0) / anillo.length;
  return { lat, lng };
};

/** Una zona real como servicio de la app, con la franja aproximada de toda la zona. */
export function servicioDeZona(zona: Zona): ZoneLocation {
  const { desde, hasta } = franjaZona(zona);
  return {
    id: zona.id,
    name: zona.nombre,
    subtitle: textoDias(zona),
    type: 'Residuos Comunes',
    status: 'PROGRAMADO',
    address: zona.nombre,
    // Las zonas no coinciden con barrios: no se inventa uno.
    neighborhood: '',
    days: zona.dias,
    start: desde,
    end: hasta,
    frequency: textoDias(zona),
    timeWindow: `aprox. ${desde} – ${hasta}`,
    shift: zona.turno === 'diurno' ? 'Matutino' : 'Nocturno',
    description: `Recolección domiciliaria de residuos comunes de la ${zona.nombre.toLowerCase()}. Cada cuadra tiene su horario dentro de esta franja: cargá tu dirección para ver el tuyo.`,
    coordinates: centro(zona),
    mapPosition: { x: 50, y: 50 },
    category: 'residuos-comunes',
  };
}

/** La franja del vecino como un servicio de la app: así Inicio, avisos y descargas la usan igual que cualquier zona. */
export function servicioDeDireccion({ texto, lat, lng, zona, franja }: MiDireccion): ZoneLocation {
  // El turno noche sale los días de `zona.dias`; si el camión llega a esta cuadra después de medianoche,
  // ese paso cae al día siguiente (el del viernes a la noche pasa el sábado 00:05).
  const pasadaMedianoche = zona.turno === 'nocturno' && Number(franja.desde.slice(0, 2)) < 12;
  return {
    ...servicioDeZona(zona),
    days: pasadaMedianoche ? zona.dias.map((d) => (d + 1) % 7) : zona.dias,
    frequency: pasadaMedianoche ? `${textoDias(zona)} a la noche, pasada la medianoche` : textoDias(zona),
    subtitle: texto,
    address: texto,
    start: franja.desde,
    end: franja.hasta,
    timeWindow: `aprox. ${franja.desde} – ${franja.hasta}`,
    description: `Recolección domiciliaria de residuos comunes en ${texto} (${zona.nombre.toLowerCase()}).`,
    coordinates: { lat, lng },
  };
}
