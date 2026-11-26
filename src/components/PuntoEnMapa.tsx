import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Para cuando Georef no encuentra la dirección: el vecino toca su casa en el mapa.
const CENTRO: [number, number] = [-27.4692, -58.8306];
const PIN = L.divIcon({
  className: '',
  html: '<span style="display:block;width:22px;height:22px;border-radius:50%;background:var(--color-brand-600);border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

interface PuntoEnMapaProps {
  onPunto: (punto: { lat: number; lng: number }) => void;
}

const PuntoEnMapa: React.FC<PuntoEnMapaProps> = ({ onPunto }) => {
  const contenedor = useRef<HTMLDivElement>(null);
  const onPuntoRef = useRef(onPunto);
  onPuntoRef.current = onPunto;

  useEffect(() => {
    const map = L.map(contenedor.current!, { center: CENTRO, zoom: 14, zoomControl: true, attributionControl: true });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri',
    }).addTo(map);
    let marca: L.Marker | null = null;
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (marca) marca.setLatLng(e.latlng);
      else marca = L.marker(e.latlng, { icon: PIN, keyboard: false }).addTo(map);
      onPuntoRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    return () => {
      map.remove();
    };
  }, []);

  return <div ref={contenedor} className="h-64 rounded-control border border-line overflow-hidden" aria-label="Mapa: tocá tu casa" />;
};

export default PuntoEnMapa;
