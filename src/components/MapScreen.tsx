import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  SlidersHorizontal,
  Trash2,
  Recycle,
  Trees,
  MapPin,
  Navigation,
  X,
  Map as MapIcon,
  Satellite,
  ZoomIn,
  ZoomOut,
  Crosshair,
  type LucideIcon
} from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { ZoneLocation, FilterCategory } from '../types';
import { categoryMeta } from '../lib/categoryMeta';
import { ZONAS } from '../data/zonas';
import { MAP_SCREEN_HEIGHT } from '../lib/layout';
import { dismissMapHint, isMapHintDismissed } from '../lib/mapHint';
import { MapZoneSheet } from './MapZoneSheet';

interface MapScreenProps {
  /** Ya filtradas por App (filtro único). */
  zones: ZoneLocation[];
  selectedZone: ZoneLocation | null;
  onSelectZone: (zone: ZoneLocation) => void;
  activeCategory: FilterCategory;
  onSelectCategory: (category: FilterCategory) => void;
  onClearFilters: () => void;
  activeFilterCount: number;
  onOpenRouteDetails: (zone: ZoneLocation) => void;
  onOpenFilter: () => void;
  onShare: (zone: ZoneLocation) => void;
  onToggleReminder: (zone: ZoneLocation) => void;
  activeReminders: string[];
  /** Pedidos de App para abrir la hoja de `selectedZone` (Horarios, notificaciones): cada valor nuevo > 0 la abre. */
  sheetRequest?: number;
}

const CITY_CENTER: [number, number] = [-27.4698, -58.8341];
/** Zoom inicial: la ciudad entera, para ver todas las zonas. */
const CITY_ZOOM = 13;

const SELECT_ZOOM = 16;
/** Desde este zoom todos los pins llevan etiqueta; antes, solo el seleccionado. */
const LABEL_ZOOM = 16;

const TILE_LAYERS: Record<'streets' | 'satellite', { url: string; subdomains: string; attribution: string }> = {
  // Esri World Street Map - no API key required (CARTO/OSM block localhost)
  streets: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    attribution: 'Tiles &copy; Esri',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    attribution: 'Tiles &copy; Esri',
  },
};

// Glifos de lucide (los mismos paths que categoryMeta.Icon) para los pins, que Leaflet recibe como HTML.
const PIN_GLYPHS = new Map<LucideIcon, string>([
  [Trash2, '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'],
  [Recycle, '<path d="M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5"/><path d="M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.784 1.784 0 0 0 0-1.775l-1.226-2.12"/><path d="m14 16-3 3 3 3"/><path d="M8.293 13.596 7.196 9.5 3.1 10.598"/><path d="m9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843"/><path d="m13.378 9.633 4.096 1.098 1.097-4.096"/>'],
  [Trees, '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>'],
]);
const SVG_ATTRS = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"';

// Misma forma para todas las categorías: solo cambian el color y el glifo.
const pinHtml = (zone: ZoneLocation, selected: boolean, showLabel: boolean) => {
  const meta = categoryMeta[zone.category];
  const color = `var(--color-${meta.colorToken})`;
  return `
    <div class="relative w-11 h-11 flex items-center justify-center">
      ${selected ? `<span class="absolute w-12 h-12 rounded-full opacity-25" style="background-color: ${color};"></span>` : ''}
      <span class="relative ${selected ? 'w-10 h-10' : 'w-8 h-8'} rounded-full border-2 border-white shadow-elev-2 flex items-center justify-center text-white" style="background-color: ${color};">
        <svg class="${selected ? 'w-5 h-5' : 'w-4 h-4'}" ${SVG_ATTRS}>${PIN_GLYPHS.get(meta.Icon) ?? ''}</svg>
      </span>
      ${
        showLabel
          ? `<span class="absolute top-full -mt-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-surface-card text-ink text-xs font-semibold whitespace-nowrap shadow-elev-1 border border-line">${zone.name}</span>`
          : ''
      }
    </div>
  `;
};

const CATEGORY_PILLS: Array<{ id: string; category: FilterCategory }> = [
  { id: 'filter-todos', category: 'todos' },
  { id: 'filter-residuos-comunes', category: 'residuos-comunes' },
  { id: 'filter-reciclables', category: 'reciclables' },
  { id: 'filter-poda', category: 'poda-escombros' },
];

/** Sin tildes ni mayúsculas: "camba" encuentra "Cambá Cuá". */
const foldText = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const floatingButton ='w-11 h-11 rounded-control shadow-elev-2 border border-line flex items-center justify-center transition-colors';

export const MapScreen: React.FC<MapScreenProps> = ({
  zones,
  selectedZone,
  onSelectZone,
  activeCategory,
  onSelectCategory,
  onClearFilters,
  activeFilterCount,
  onOpenRouteDetails,
  onOpenFilter,
  onShare,
  onToggleReminder,
  activeReminders,
  sheetRequest = 0,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [mapLayerType, setMapLayerType] = useState<'streets' | 'satellite'>('streets');
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [showHint, setShowHint] = useState(!isMapHintDismissed());

  // Cerrada por defecto para ver las calles sin obstrucción
  const [isSheetOpen, setIsSheetOpen] = useState(sheetRequest > 0);
  // Un pin activado con teclado se recrea al seleccionarse: el foco pasa a la hoja.
  const focusSheetOnOpen = useRef(false);

  // Map DOM and Leaflet References
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const zonePolygonRef = useRef<L.Polygon | null>(null);
  // Para calcular el área visible del mapa entre los controles de arriba y la hoja
  const topOverlayRef = useRef<HTMLDivElement | null>(null);
  const bottomStackRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const prevSelectedIdRef = useRef(selectedZone?.id);

  // La hoja solo se muestra si la zona seleccionada pasa el filtro actual.
  const showSheet = isSheetOpen && !!selectedZone && zones.some((z) => z.id === selectedZone.id);
  const isReminderActive = selectedZone ? activeReminders.includes(selectedZone.id) : false;
  // Filtros del modal (turno): la categoría ya se ve en las píldoras.
  const modalFilterCount = activeFilterCount - (activeCategory === 'todos' ? 0 : 1);

  const dismissHint = () => {
    dismissMapHint();
    setShowHint(false);
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      // Abierto desde Horarios o una notificación arranca en la zona; si no, en toda la ciudad.
      center: sheetRequest > 0 && selectedZone ? [selectedZone.coordinates.lat, selectedZone.coordinates.lng] : CITY_CENTER,
      zoom: sheetRequest > 0 ? 15 : CITY_ZOOM,
      zoomControl: false,
    });

    // Layer group for pins
    markersLayerGroupRef.current = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    setIsMapReady(true);

    // Tocar el mapa vacío cierra la hoja para explorar las calles
    map.on('click', () => {
      setIsSheetOpen(false);
      setShowSearchSuggestions(false);
    });
    map.on('dragstart zoomstart', dismissHint);
    map.on('zoomend', () => setShowAllLabels(map.getZoom() >= LABEL_ZOOM));

    // Se cancela al desmontar: sobre un mapa ya removido, Leaflet tira `_leaflet_pos` de undefined.
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(resizeTimer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Set Tile Layer on mount and when layer type changes
  useEffect(() => {
    if (!mapInstanceRef.current) return;

    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }

    const { url, subdomains, attribution } = TILE_LAYERS[mapLayerType];
    const newLayer = L.tileLayer(url, { maxZoom: 19, subdomains, attribution }).addTo(mapInstanceRef.current);
    tileLayerRef.current = newLayer;
  }, [mapLayerType, isMapReady]);

  // Update Markers whenever filtered zones or selected zone changes
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerGroupRef.current) return;

    markersLayerGroupRef.current.clearLayers();

    zones.forEach((zone) => {
      const isSelected = showSheet && selectedZone?.id === zone.id;

      const marker = L.marker([zone.coordinates.lat, zone.coordinates.lng], {
        icon: L.divIcon({
          className: 'map-zone-pin',
          html: pinHtml(zone, isSelected, isSelected || showAllLabels),
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
        title: zone.name,
        zIndexOffset: isSelected ? 1000 : 0,
        riseOnHover: true,
      });

      // Seleccionar abre la hoja; el flyTo lo hace un único effect.
      const select = (viaKeyboard: boolean) => {
        focusSheetOnOpen.current = viaKeyboard;
        onSelectZone(zone);
        setIsSheetOpen(true);
      };
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        select(false);
      });
      // Leaflet hace el pin focusable (role="button") pero no lo activa con Enter ni Espacio.
      marker.on('keypress', (e: L.LeafletKeyboardEvent) => {
        if (e.originalEvent.key !== 'Enter' && e.originalEvent.key !== ' ') return;
        e.originalEvent.preventDefault();
        select(true);
      });

      markersLayerGroupRef.current?.addLayer(marker);
    });
  }, [zones, selectedZone?.id, showSheet, showAllLabels, isMapReady]);

  // Con el mapa ya montado (p.ej. una notificación), seleccionar otra zona o un pedido nuevo de App la abre,
  // aunque la zona sea la misma que ya estaba seleccionada.
  useEffect(() => {
    const changed = prevSelectedIdRef.current !== selectedZone?.id;
    prevSelectedIdRef.current = selectedZone?.id;
    if (changed || sheetRequest > 0) setIsSheetOpen(true);
  }, [selectedZone?.id, sheetRequest]);

  // Si el filtro oculta la zona de la hoja, la hoja se cierra (y no reaparece al limpiar).
  useEffect(() => {
    if (selectedZone && !zones.some((z) => z.id === selectedZone.id)) setIsSheetOpen(false);
  }, [zones]);

  useEffect(() => {
    if (showSheet) dismissHint();
  }, [showSheet]);

  useEffect(() => {
    if (!showSheet || !focusSheetOnOpen.current) return;
    focusSheetOnOpen.current = false;
    // preventScroll: el contenedor del mapa tiene overflow hidden y el foco lo desplazaría.
    sheetRef.current?.querySelector<HTMLElement>('#map-zone-sheet')?.focus({ preventScroll: true });
  }, [showSheet, selectedZone?.id]);

  // Un solo flyTo por selección, con el pin centrado en el área visible arriba de la hoja.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !showSheet || !selectedZone || !topOverlayRef.current || !bottomStackRef.current || !sheetRef.current) return;

    const zoom = Math.max(map.getZoom(), SELECT_ZOOM);
    // offsetTop/offsetHeight ignoran el transform de la animación de entrada de la hoja.
    const visibleTop = topOverlayRef.current.offsetTop + topOverlayRef.current.offsetHeight;
    const visibleBottom = bottomStackRef.current.offsetTop + sheetRef.current.offsetTop;
    const offsetY = map.getSize().y / 2 - (visibleTop + visibleBottom) / 2;
    const pinPoint = map.project([selectedZone.coordinates.lat, selectedZone.coordinates.lng], zoom);
    map.flyTo(map.unproject(pinPoint.add([0, offsetY]), zoom), zoom, { duration: 0.6 });
  }, [selectedZone?.id, showSheet]);

  // Zona de recolección seleccionada: se resalta su área (no el recorrido).
  useEffect(() => {
    const map = mapInstanceRef.current;
    zonePolygonRef.current?.remove();
    zonePolygonRef.current = null;
    const zona = showSheet ? ZONAS.find((z) => z.id === selectedZone?.id) : undefined;
    if (!map || !zona) return;
    zonePolygonRef.current = L.polygon(zona.poligonos, {
      className: 'zone-area',
      weight: 2,
      fillOpacity: 0.12,
      interactive: false,
    }).addTo(map);
  }, [selectedZone?.id, showSheet, isMapReady]);

  // Center on user GPS
  const handleLocateUser = () => {
    const flyToUser = (coords: { lat: number; lng: number }) => {
      mapInstanceRef.current?.flyTo([coords.lat, coords.lng], SELECT_ZOOM);
    };
    const fallback = { lat: CITY_CENTER[0], lng: CITY_CENTER[1] };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => flyToUser({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => flyToUser(fallback)
      );
    } else {
      flyToUser(fallback);
    }
  };

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
  };

  const handleResetCenter = () => {
    mapInstanceRef.current?.flyTo(CITY_CENTER, 15);
  };

  const query = foldText(searchQuery);
  const suggestions = zones.filter(
    (z) =>
      foldText(z.name).includes(query) ||
      foldText(z.neighborhood).includes(query) ||
      foldText(z.address).includes(query)
  );

  return (
    <div id="map-screen" className={`relative w-full ${MAP_SCREEN_HEIGHT} overflow-hidden bg-surface-muted`}>
      {/* Main Interactive Leaflet Map Container */}
      <div
        id="leaflet-map-container"
        ref={mapContainerRef}
        className="w-full h-full z-0 cursor-grab active:cursor-grabbing outline-none"
      />

      {/* Top Search & Filter Floating Header */}
      <div ref={topOverlayRef} className="absolute top-0 inset-x-0 z-30 pt-3 px-4 max-w-md mx-auto flex flex-col gap-2">
        {/* Search Bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-surface-card h-12 rounded-card shadow-elev-2 flex items-center pl-3.5 pr-1 gap-2 border border-line">
            <Search className="w-4 h-4 text-ink-muted shrink-0" />
            <input
              id="map-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSearchSuggestions(true);
              }}
              onFocus={() => setShowSearchSuggestions(true)}
              placeholder="Buscar zona o Punto Verde"
              aria-label="Buscar zona o Punto Verde"
              className="bg-transparent border-none outline-none w-full min-w-0 text-base text-ink placeholder:text-ink-muted"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setShowSearchSuggestions(false);
                }}
                aria-label="Borrar búsqueda"
                className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            id="btn-open-filter"
            onClick={onOpenFilter}
            aria-label="Filtros avanzados"
            className="w-12 h-12 bg-surface-card rounded-card shadow-elev-2 flex items-center justify-center border border-line text-brand-600 hover:bg-surface-muted transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </div>

        {/* Autocomplete Dropdown */}
        {showSearchSuggestions && searchQuery.trim().length > 0 && (
          <div className="bg-surface-card rounded-card shadow-elev-3 border border-line p-1.5 flex flex-col gap-1 max-h-52 overflow-y-auto">
            {suggestions.length === 0 && (
              <p className="px-2.5 py-2 text-sm text-ink-muted">No encontramos esa zona o Punto Verde.</p>
            )}
            {suggestions.map((z) => (
              <button
                key={z.id}
                onClick={() => {
                  setSearchQuery(z.name);
                  onSelectZone(z);
                  setIsSheetOpen(true);
                  setShowSearchSuggestions(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-control hover:bg-surface-muted text-left transition-colors"
              >
                <MapPin className="w-4 h-4 text-brand-600 shrink-0" />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold text-ink">{z.name}</span>
                  <span className="text-xs text-ink-muted">
                    {z.neighborhood ? `${z.neighborhood} · ` : ''}
                    {z.type === 'Punto Verde' ? z.type : `${categoryMeta[z.category].label} · ${z.frequency}`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Category pills (+ chip de filtros del modal) */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none -mx-4 px-4">
          {modalFilterCount > 0 && (
            <button
              id="map-active-filters-chip"
              onClick={onClearFilters}
              className="h-9 px-3 rounded-full text-sm font-semibold whitespace-nowrap shadow-elev-1 flex items-center gap-1.5 bg-brand-soft text-brand-700 border border-brand-500"
            >
              {activeFilterCount} {activeFilterCount === 1 ? 'filtro' : 'filtros'} · Limpiar
              <X className="w-4 h-4" />
            </button>
          )}
          {CATEGORY_PILLS.map(({ id, category }) => {
            const { label, Icon } = categoryMeta[category];
            const isActive = activeCategory === category;
            return (
              <button
                key={id}
                id={id}
                onClick={() => onSelectCategory(category)}
                aria-pressed={isActive}
                className={`h-9 px-3.5 rounded-full text-sm font-semibold whitespace-nowrap shadow-elev-1 flex items-center gap-1.5 transition-colors ${
                  isActive
                    ? 'bg-brand-600 text-white'
                    : 'bg-surface-card text-ink-body border border-line hover:bg-surface-muted'
                }`}
              >
                {category !== 'todos' && <Icon className="w-4 h-4" />}
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Capas y zoom (arriba a la derecha). Con la hoja abierta se ocultan para no chocar con el botón de ubicación. */}
      {!showSheet && (
        <div className="absolute top-[7.5rem] right-4 z-10 flex flex-col gap-2">
          <div className="bg-surface-card rounded-card shadow-elev-2 border border-line p-1 flex flex-col gap-1">
            <button
              onClick={() => setMapLayerType('streets')}
              aria-label="Mapa de calles"
              aria-pressed={mapLayerType === 'streets'}
              title="Mapa de calles"
              className={`w-11 h-11 rounded-control flex items-center justify-center transition-colors ${
                mapLayerType === 'streets' ? 'bg-brand-600 text-white' : 'text-ink-muted hover:bg-surface-muted'
              }`}
            >
              <MapIcon className="w-5 h-5" />
            </button>
            <button
              onClick={() => setMapLayerType('satellite')}
              aria-label="Vista satelital"
              aria-pressed={mapLayerType === 'satellite'}
              title="Vista satelital"
              className={`w-11 h-11 rounded-control flex items-center justify-center transition-colors ${
                mapLayerType === 'satellite' ? 'bg-brand-600 text-white' : 'text-ink-muted hover:bg-surface-muted'
              }`}
            >
              <Satellite className="w-5 h-5" />
            </button>
          </div>

          <div className="bg-surface-card rounded-card shadow-elev-2 border border-line flex flex-col overflow-hidden">
            <button
              onClick={handleZoomIn}
              aria-label="Acercar mapa"
              className="w-11 h-11 flex items-center justify-center text-ink hover:bg-surface-muted active:bg-line transition-colors border-b border-line"
            >
              <ZoomIn className="w-5 h-5" />
            </button>
            <button
              onClick={handleZoomOut}
              aria-label="Alejar mapa"
              className="w-11 h-11 flex items-center justify-center text-ink hover:bg-surface-muted active:bg-line transition-colors border-b border-line"
            >
              <ZoomOut className="w-5 h-5" />
            </button>
            <button
              onClick={handleResetCenter}
              aria-label="Centrar en Corrientes"
              title="Centrar en Corrientes"
              className="w-11 h-11 flex items-center justify-center text-brand-600 hover:bg-surface-muted active:bg-line transition-colors"
            >
              <Crosshair className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Botones flotantes + hoja en el mismo contenedor: los botones siempre quedan arriba de la hoja. */}
      <div
        ref={bottomStackRef}
        className="absolute inset-x-4 bottom-6 z-20 max-w-md mx-auto flex flex-col gap-3 pointer-events-none"
      >
        <div className="self-end flex flex-col gap-2 pointer-events-auto">
          <button
            id="btn-my-location"
            onClick={handleLocateUser}
            aria-label="Mi ubicación"
            title="Mi ubicación"
            className={`${floatingButton} bg-surface-card text-brand-600 hover:bg-surface-muted`}
          >
            <Navigation className="w-5 h-5" />
          </button>
        </div>

        <AnimatePresence>
          {showSheet && selectedZone && (
            <m.div
              key="sheet"
              ref={sheetRef}
              className="pointer-events-auto"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } }}
              exit={{ opacity: 0, y: 24, transition: { duration: 0.15, ease: 'easeIn' } }}
            >
              <MapZoneSheet
                zone={selectedZone}
                isReminderActive={isReminderActive}
                onClose={() => setIsSheetOpen(false)}
                onToggleReminder={onToggleReminder}
                onOpenRouteDetails={onOpenRouteDetails}
                onShare={onShare}
              />
            </m.div>
          )}
        </AnimatePresence>

        {showSheet ? null : zones.length === 0 ? (
          <button
            id="map-empty-clear-filters"
            onClick={onClearFilters}
            className="self-center pointer-events-auto h-11 px-4 rounded-full bg-surface-card shadow-elev-2 border border-line text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
          >
            Sin resultados · Limpiar filtros
          </button>
        ) : (
          showHint && (
            <p
              id="map-hint"
              className="self-center px-4 py-2 rounded-full bg-surface-card/95 shadow-elev-2 border border-line text-sm font-semibold text-ink animate-fadeIn"
            >
              Tocá un punto para ver horarios
            </p>
          )
        )}
      </div>
    </div>
  );
};
