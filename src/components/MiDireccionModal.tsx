import React, { lazy, Suspense, useRef, useState } from 'react';
import { X, MapPin, Search, LocateFixed, Loader2, Map as MapIcon } from 'lucide-react';
import { Modal } from './Modal';
import { buscarDireccion, miUbicacion, DireccionEncontrada } from '../services/geocoder';
import { MiDireccion, resolverDireccion, DIRECCION_MI_UBICACION, DIRECCION_PUNTO_MAPA } from '../data/zonas';

interface MiDireccionModalProps {
  actual: MiDireccion | null;
  onSave: (direccion: MiDireccion) => void;
  onClose: () => void;
}

// Leaflet se carga recién si el vecino elige marcar en el mapa.
const PuntoEnMapa = lazy(() => import('./PuntoEnMapa'));

const INPUT_CLASS =
  'h-12 flex-1 min-w-0 bg-surface-card border border-line-strong rounded-control px-3.5 text-base text-ink outline-none focus:border-brand-600';

const FUERA_DE_ZONA =
  'Esa ubicación no está dentro de las zonas de recolección domiciliaria. Revisá la dirección o probá con una calle cercana.';

export const MiDireccionModal: React.FC<MiDireccionModalProps> = ({ actual, onSave, onClose }) => {
  const [consulta, setConsulta] = useState('');
  const [resultados, setResultados] = useState<DireccionEncontrada[] | null>(null);
  const [ocupado, setOcupado] = useState<'buscando' | 'ubicando' | 'ubicando-direccion' | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const busqueda = useRef<AbortController | null>(null);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const [punto, setPunto] = useState<{ lat: number; lng: number } | null>(null);

  const buscar = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = consulta.trim();
    if (!q) return;
    busqueda.current?.abort();
    busqueda.current = new AbortController();
    setOcupado('buscando');
    setMensaje(null);
    setResultados(null);
    try {
      const encontradas = await buscarDireccion(q, busqueda.current.signal);
      setResultados(encontradas);
      if (encontradas.length === 0) {
        setMensaje('No encontramos esa dirección. Probá con otra altura o una esquina («Junín y Córdoba»), o marcá tu casa en el mapa.');
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMensaje('No pudimos buscar la dirección. Revisá tu conexión o usá tu ubicación.');
      }
    } finally {
      setOcupado(null);
    }
  };

  const elegir = async (d: DireccionEncontrada, close: () => void, via: 'ubicando' | 'ubicando-direccion') => {
    setOcupado(via);
    setMensaje(null);
    let resuelta;
    try {
      resuelta = await resolverDireccion(d);
    } catch {
      // Los tramos se cargan recién acá: sin red no hay horario que calcular.
      setMensaje('No pudimos calcular tu horario. Revisá tu conexión y probá de nuevo.');
      return;
    } finally {
      setOcupado(null);
    }
    if (!resuelta) {
      setMensaje(FUERA_DE_ZONA);
      return;
    }
    onSave(resuelta);
    close();
  };

  const usarUbicacion = async (close: () => void) => {
    setOcupado('ubicando');
    setMensaje(null);
    try {
      const pos = await miUbicacion();
      await elegir({ texto: DIRECCION_MI_UBICACION, ...pos }, close, 'ubicando');
    } catch (err) {
      setOcupado(null);
      setMensaje((err as Error).message);
    }
  };

  return (
    <Modal variant="sheet" id="modal-mi-direccion" labelledBy="modal-mi-direccion-title" onClose={onClose} className="max-w-md max-h-[90dvh]">
      {(close) => (
        <>
          <div className="p-4 border-b border-line flex items-center justify-between bg-surface">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center">
                <MapPin className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="modal-mi-direccion-title" className="font-display font-bold text-lg text-ink leading-tight">
                  Tu dirección
                </h2>
                <span className="text-xs text-ink-muted">Para saber cuándo pasa el camión por tu cuadra</span>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Cerrar"
              className="w-11 h-11 -mr-2 rounded-full hover:bg-surface-muted flex items-center justify-center text-ink-muted"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 flex flex-col gap-4 overflow-y-auto">
            {actual && (
              <p className="text-sm text-ink-muted">
                Ahora: <span className="font-semibold text-ink">{actual.texto}</span> · {actual.zona.nombre}
              </p>
            )}

            <form onSubmit={buscar} className="flex flex-col gap-1.5">
              <label htmlFor="mi-direccion-input" className="text-sm font-semibold text-ink">
                Calle y altura
              </label>
              <div className="flex gap-2">
                <input
                  id="mi-direccion-input"
                  type="search"
                  value={consulta}
                  onChange={(e) => setConsulta(e.target.value)}
                  placeholder="Ej.: Junín 1200 o Junín y Córdoba"
                  autoComplete="street-address"
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  disabled={ocupado !== null || !consulta.trim()}
                  aria-label="Buscar dirección"
                  className="h-12 w-12 shrink-0 rounded-control bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white flex items-center justify-center transition-colors"
                >
                  {ocupado === 'buscando' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                </button>
              </div>
            </form>

            {resultados && resultados.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="Direcciones encontradas">
                {resultados.map((d) => (
                  <li key={`${d.lat},${d.lng}`}>
                    <button
                      type="button"
                      disabled={ocupado !== null}
                      onClick={() => elegir(d, close, 'ubicando-direccion')}
                      className="w-full flex items-center gap-3 p-3 rounded-control bg-surface border border-line hover:border-brand-500 hover:bg-surface-muted disabled:opacity-60 transition-colors text-left"
                    >
                      <MapPin className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
                      <span className="flex-1 text-sm font-semibold text-ink">{d.texto}</span>
                      {ocupado === 'ubicando-direccion' && <Loader2 className="w-4 h-4 animate-spin text-ink-muted" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p role="status" aria-live="polite" className={mensaje ? 'text-sm text-danger' : 'sr-only'}>
              {mensaje ?? ''}
            </p>

            <div className="flex items-center gap-3 text-xs text-ink-muted" aria-hidden="true">
              <span className="h-px flex-1 bg-line" />o<span className="h-px flex-1 bg-line" />
            </div>

            <button
              type="button"
              onClick={() => usarUbicacion(close)}
              disabled={ocupado !== null}
              className="h-12 rounded-control bg-surface-muted hover:bg-brand-soft disabled:opacity-60 text-brand-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {ocupado === 'ubicando' ? <Loader2 className="w-5 h-5 animate-spin" /> : <LocateFixed className="w-5 h-5" />}
              Usar mi ubicación actual
            </button>

            {mapaAbierto ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-ink-body">Tocá tu casa en el mapa.</p>
                <Suspense fallback={<div className="h-64 rounded-control bg-surface-muted" />}>
                  <PuntoEnMapa onPunto={setPunto} />
                </Suspense>
                <button
                  type="button"
                  disabled={!punto || ocupado !== null}
                  onClick={() => punto && elegir({ texto: DIRECCION_PUNTO_MAPA, ...punto }, close, 'ubicando')}
                  className="h-12 rounded-control bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                >
                  Usar este punto
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setMapaAbierto(true)}
                className="h-12 rounded-control border border-line hover:border-brand-500 text-brand-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MapIcon className="w-5 h-5" />
                Marcar en el mapa
              </button>
            )}

            <p className="text-xs text-ink-muted">Tu dirección se guarda solo en este teléfono.</p>
          </div>
        </>
      )}
    </Modal>
  );
};
