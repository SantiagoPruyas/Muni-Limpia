// Recordatorios del vecino: qué zonas y con cuánta anticipación. Quedan en este navegador.
const CLAVE = 'muni-limpia:avisos';

export const ANTICIPACIONES = [15, 30, 60] as const;

export interface Avisos {
  zonas: string[];
  minutos: number;
}

export function cargarAvisos(): Avisos | null {
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Avisos) : null;
  } catch {
    return null;
  }
}

export function guardarAvisos(avisos: Avisos) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(avisos));
  } catch {
    // Sin almacenamiento: los avisos duran lo que dure la sesión.
  }
}

export function borrarAvisos() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}

/** Pide permiso para avisos del sistema. Solo llegan con la app abierta: para avisos siempre, el calendario. */
export function pedirPermisoAvisos() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

export function avisoDelSistema(titulo: string, cuerpo: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(titulo, { body: cuerpo, icon: '/icon-192.png' });
  } catch {
    // Algunos navegadores móviles solo permiten avisos desde un service worker: queda el aviso dentro de la app.
  }
}
