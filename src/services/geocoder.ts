/** Búsqueda de direcciones de la ciudad con Georef (Datos Argentina, API pública y gratuita). */
const GEOREF = 'https://apis.datos.gob.ar/georef/api/direcciones';

export interface DireccionEncontrada {
  texto: string;
  lat: number;
  lng: number;
}

interface GeorefDireccion {
  nomenclatura: string;
  ubicacion: { lat: number | null; lon: number | null };
}

// "JUNIN 1200, Capital, Corrientes" -> "Junín 1200"; Georef devuelve todo en mayúsculas y sin el resto nos alcanza.
const prolijo = (nomenclatura: string) =>
  nomenclatura
    .split(',')[0]
    .toLowerCase()
    .replace(/(^|[\s.])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toUpperCase());

/** Hasta 5 direcciones de Corrientes Capital con coordenadas. Acepta "Junín 1200" o "Junín y Córdoba". */
export async function buscarDireccion(consulta: string, signal?: AbortSignal): Promise<DireccionEncontrada[]> {
  const params = new URLSearchParams({ direccion: consulta, provincia: 'Corrientes', departamento: 'Capital', max: '5' });
  const res = await fetch(`${GEOREF}?${params}`, { signal });
  if (!res.ok) throw new Error(`Georef ${res.status}`);
  const { direcciones } = (await res.json()) as { direcciones: GeorefDireccion[] };
  const vistas = new Set<string>();
  return (
    direcciones
      .filter((d) => d.ubicacion.lat != null && d.ubicacion.lon != null)
      .map((d) => ({ texto: prolijo(d.nomenclatura), lat: d.ubicacion.lat!, lng: d.ubicacion.lon! }))
      // Georef a veces repite la misma dirección en dos tramos de la calle (a ~100 m): el vecino vería dos
      // opciones idénticas, así que se muestra una sola, la primera.
      .filter((d) => !vistas.has(d.texto) && !!vistas.add(d.texto))
  );
}

/** Posición del teléfono. Rechaza con un mensaje para mostrar al vecino. */
export function miUbicacion(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Tu navegador no permite usar la ubicación.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'No diste permiso para usar tu ubicación. Podés escribir tu dirección.'
              : 'No pudimos obtener tu ubicación. Probá de nuevo o escribí tu dirección.'
          )
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    );
  });
}
