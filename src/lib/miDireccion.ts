import { ZoneLocation } from '../types';
import { MiDireccion, textoDias } from '../data/zonas';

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

/** La franja del vecino como un servicio de la app: así Inicio, avisos y descargas la usan igual que cualquier zona. */
export const servicioDeDireccion = ({ texto, lat, lng, zona, franja }: MiDireccion): ZoneLocation => ({
  id: zona.id,
  name: zona.nombre,
  subtitle: texto,
  type: 'Residuos Comunes',
  status: 'PROGRAMADO',
  address: texto,
  neighborhood: zona.nombre,
  days: zona.dias,
  start: franja.desde,
  end: franja.hasta,
  frequency: textoDias(zona),
  timeWindow: `aprox. ${franja.desde} – ${franja.hasta}`,
  shift: zona.turno === 'diurno' ? 'Matutino' : 'Nocturno',
  description: `Recolección domiciliaria de residuos comunes, ${zona.nombre.toLowerCase()}.`,
  coordinates: { lat, lng },
  mapPosition: { x: 50, y: 50 },
  category: 'residuos-comunes',
});
