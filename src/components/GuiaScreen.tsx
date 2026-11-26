import React, { useEffect, useRef, useState } from 'react';
import { Search, X, Navigation, ChevronRight, ArrowRight } from 'lucide-react';
import { IncidentReport, ZoneLocation } from '../types';
import { DESTINOS, PASOS, RAZONES, RESIDUOS, Residuo } from '../data/guia';
import { toMinutes } from '../data/schedule';

interface GuiaScreenProps {
  /** Servicio de la cuadra del vecino, para decirle cuándo sacar la bolsa. */
  miServicio: ZoneLocation | null;
  onOpenMiDireccion: () => void;
  onOpenGreenPoints: () => void;
  onReport: (category: IncidentReport['category']) => void;
  /** Inicio abre la guía con el buscador enfocado. */
  autoFocusSearch?: boolean;
}

const SUGERIDOS = ['Pilas', 'Aceite', 'Vidrio roto', 'Ramas', 'Cartón', 'Colchones'];

/** Sin tildes ni mayúsculas: "carton" encuentra "Cartón". */
const foldText = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const coincide = (r: Residuo, q: string) =>
  q.split(/\s+/).every((palabra) => foldText(`${r.nombre} ${r.tambien ?? ''}`).includes(palabra));

// Media hora antes del inicio de la franja: ni tan temprano que la rompan, ni tan tarde que no llegue.
const mediaHoraAntes = (hhmm: string) => {
  const m = (toMinutes(hhmm) - 30 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const GuiaScreen: React.FC<GuiaScreenProps> = ({
  miServicio,
  onOpenMiDireccion,
  onOpenGreenPoints,
  onReport,
  autoFocusSearch = false,
}) => {
  const [consulta, setConsulta] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocusSearch) inputRef.current?.focus();
  }, [autoFocusSearch]);

  const q = foldText(consulta.trim());
  const resultados = q ? RESIDUOS.filter((r) => coincide(r, q)) : [];

  return (
    <div id="guia-screen" className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-24 flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-ink tracking-tight">Guía de residuos</h1>
        <p className="text-sm text-ink-muted">Dónde va cada cosa, cómo sacar la bolsa y por qué importa</p>
      </div>

      {/* ¿Dónde va esto? */}
      <section aria-labelledby="donde-va-title" className="flex flex-col gap-3">
        <h2 id="donde-va-title" className="font-display text-[17px] leading-6 font-bold text-ink">
          ¿Dónde va esto?
        </h2>
        <label className="bg-surface-card h-12 rounded-control flex items-center px-3.5 gap-2.5 border border-line focus-within:border-brand-500">
          <Search className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            id="guia-search-input"
            type="search"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            placeholder="Escribí un residuo: pilas, aceite, ramas…"
            aria-label="Buscar un residuo"
            className="bg-transparent border-none outline-none w-full text-base text-ink placeholder:text-ink-muted"
          />
          {consulta && (
            <button
              onClick={() => setConsulta('')}
              aria-label="Borrar búsqueda"
              className="w-10 h-10 -mr-2 shrink-0 rounded-full flex items-center justify-center text-ink-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </label>

        {!q && (
          <div className="flex flex-wrap gap-1.5" aria-label="Búsquedas frecuentes">
            {SUGERIDOS.map((s) => (
              <button
                key={s}
                onClick={() => setConsulta(s)}
                className="h-9 px-3 rounded-full bg-surface-card border border-line text-sm font-medium text-ink-body hover:border-brand-500 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <p className="sr-only" aria-live="polite">
          {q ? `${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'}` : ''}
        </p>

        {q && resultados.length === 0 && (
          <div className="bg-surface-card rounded-card border border-line p-4 text-sm text-ink-body">
            No lo tenemos en la guía. Como regla: si está limpio y es plástico, papel, vidrio o lata, va a un Punto
            Verde; si es grande, de obra o de jardín, pedí un retiro especial; el resto, a la bolsa común.
          </div>
        )}

        {resultados.length > 0 && (
          <ul className="flex flex-col gap-2">
            {resultados.map((r) => {
              const d = DESTINOS[r.destino];
              const color = `var(--color-${d.colorToken})`;
              const accion = r.accion ?? d.accion;
              return (
                <li key={r.nombre} className="bg-surface-card rounded-card border border-line p-4 flex flex-col gap-2">
                  <div className="flex items-start gap-3">
                    <span
                      className="w-10 h-10 shrink-0 rounded-control text-white flex items-center justify-center"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    >
                      <d.Icon className="w-5 h-5" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-display text-base leading-6 font-bold text-ink">{r.nombre}</span>
                      <span className="block text-sm font-semibold" style={{ color }}>
                        {d.titulo}
                      </span>
                    </span>
                  </div>
                  <p className="text-sm text-ink-body">{r.consejo ?? d.resumen}</p>
                  {r.consejo && <p className="text-xs text-ink-muted">{d.resumen}</p>}
                  {accion && (
                    <button
                      onClick={() => (accion.tipo === 'puntos-verdes' ? onOpenGreenPoints() : onReport(accion.categoria))}
                      className="self-start h-11 px-4 rounded-control bg-brand-soft text-brand-700 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-surface-muted transition-colors"
                    >
                      {accion.tipo === 'puntos-verdes' ? 'Ver Puntos Verdes' : accion.texto}
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Cómo sacar la bolsa */}
      <section aria-labelledby="como-title" className="flex flex-col gap-3">
        <h2 id="como-title" className="font-display text-[17px] leading-6 font-bold text-ink">
          Cómo sacar la bolsa
        </h2>

        {miServicio ? (
          <div id="guia-mi-horario" className="bg-brand-700 text-white rounded-card p-4 flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/80">En tu cuadra</span>
            <span className="font-display text-lg leading-6 font-bold">
              Sacala desde las {mediaHoraAntes(miServicio.start)}
            </span>
            <span className="text-sm text-white/90">
              {miServicio.frequency} · el camión pasa {miServicio.timeWindow}
            </span>
          </div>
        ) : (
          <button
            onClick={onOpenMiDireccion}
            className="w-full flex items-center gap-3 p-4 rounded-card bg-brand-soft border border-brand-500/40 text-left hover:border-brand-500 transition-colors"
          >
            <span className="w-10 h-10 shrink-0 rounded-control bg-brand-600 text-white flex items-center justify-center">
              <Navigation className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-ink">¿A qué hora la saco?</span>
              <span className="block text-sm text-ink-muted">Cargá tu dirección y te decimos el horario de tu cuadra.</span>
            </span>
            <ChevronRight className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
          </button>
        )}

        <ol className="flex flex-col gap-2">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="bg-surface-card rounded-card border border-line p-3 flex items-start gap-3">
              <span
                className="w-7 h-7 shrink-0 rounded-full bg-brand-soft text-brand-700 text-sm font-bold flex items-center justify-center tabular-nums"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-ink">{p.titulo}</span>
                <span className="text-sm leading-5 text-ink-muted mt-0.5">{p.texto}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Por qué */}
      <section aria-labelledby="porque-title" className="flex flex-col gap-3">
        <h2 id="porque-title" className="font-display text-[17px] leading-6 font-bold text-ink">
          Por qué importa
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {RAZONES.map((r) => (
            <div key={r.titulo} className="bg-surface-card rounded-card border border-line p-3">
              <span className="block text-sm font-semibold text-ink">{r.titulo}</span>
              <span className="block text-sm leading-5 text-ink-muted mt-0.5">{r.texto}</span>
            </div>
          ))}
        </div>
      </section>

      <p className="text-xs text-ink-muted">
        Guía general según el plan del servicio de recolección. Los puntos de entrega de residuos especiales pueden
        cambiar: ante la duda, consultá en la Municipalidad.
      </p>
    </div>
  );
};
