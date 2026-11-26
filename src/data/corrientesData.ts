import { ZoneLocation, IncidentReport, NotificationItem } from '../types';
import { reportCategoryLabel } from './reports';
import { ZONAS } from './zonas';
import { servicioDeZona } from '../lib/miDireccion';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

// Recolección domiciliaria: las 34 zonas reales. Puntos Verdes y poda siguen siendo de ejemplo.
export const CORRIENTES_ZONES: ZoneLocation[] = [
  ...ZONAS.map(servicioDeZona),
  {
    id: 'pv-parque-mitre',
    name: 'Punto Verde Parque Mitre',
    subtitle: 'Entrega voluntaria diferenciada',
    type: 'Punto Verde',
    status: 'EN CURSO',
    address: 'Av. Juan Torres de Vera y Aragón & Poncho Verde',
    neighborhood: 'Barrio Aldana',
    days: EVERY_DAY,
    start: '08:00',
    end: '20:00',
    frequency: 'Todos los días',
    timeWindow: '08:00 - 20:00',
    shift: 'Matutino',
    truckNumber: 'Eco-Recolector 03',
    description: 'Ecopunto equipado con contenedores específicos para papel, cartón, plástico, vidrio, latas y pilas usadas.',
    coordinates: { lat: -27.4578, lng: -58.8268 },
    mapPosition: { x: 68, y: 38 },
    category: 'reciclables',
    materialsAccepted: ['Plásticos (PET y PEAD)', 'Cartón y Papel', 'Vidrio (botellas y frascos)', 'Latas de aluminio', 'Pilas y baterías'],
  },
  {
    id: 'pv-camba-cua',
    name: 'Punto Verde Parque Cambá Cuá',
    subtitle: 'Punto ecológico y Botellas de Amor',
    type: 'Punto Verde',
    status: 'EN CURSO',
    address: 'Chaco & Carlos Pellegrini',
    neighborhood: 'Barrio Cambá Cuá',
    days: EVERY_DAY,
    start: '07:00',
    end: '22:00',
    frequency: 'Todos los días',
    timeWindow: '07:00 - 22:00',
    shift: 'Vespertino',
    truckNumber: 'Eco-Recolector 05',
    description: 'Espacio de acopio sustentable comunitario con balanza de pesaje y canje de plantines.',
    coordinates: { lat: -27.4715, lng: -58.8410 },
    mapPosition: { x: 38, y: 58 },
    category: 'reciclables',
    materialsAccepted: ['Botellas de Amor', 'Envases plásticos limpios', 'Cartón corrugado', 'Tetrabrik'],
  },
  {
    id: 'poda-san-martin',
    name: 'Barrio San Martín & Sur',
    subtitle: 'Retiro de poda y escombros',
    type: 'Poda y Escombros',
    status: 'PROGRAMADO',
    address: 'Av. Ferré & Av. España',
    neighborhood: 'Barrio San Martín',
    days: [5],
    start: '08:00',
    end: '16:00',
    frequency: 'Viernes',
    timeWindow: '08:00 - 16:00',
    shift: 'Matutino',
    truckNumber: 'Grúa municipal 04',
    description: 'Retiro de restos de ramas embolsadas/atadas y escombros menores hasta 1 m³ por frentista.',
    coordinates: { lat: -27.4785, lng: -58.8290 },
    mapPosition: { x: 62, y: 72 },
    category: 'poda-escombros',
  },
];

// Seeds "de hoy" relativos al reloj, para que nunca queden en el futuro.
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export const INITIAL_REPORTS: IncidentReport[] = [
  {
    id: 'rep-1',
    code: 'ML-2026-8921',
    category: 'poda_escombros',
    categoryLabel: reportCategoryLabel('poda_escombros'),
    title: 'Ramas acumuladas tras poda de árbol',
    description: 'Hay varias ramas cortadas ocupando la vereda en la cuadra de Junín 1245.',
    address: 'Calle Junín 1245',
    neighborhood: 'Barrio Centro',
    status: 'resuelto',
    statusLabel: 'Resuelto',
    createdAt: '2026-08-25T10:30:00-03:00',
    estimatedResolution: 'Intervención completada',
  },
  {
    id: 'rep-2',
    code: 'ML-2026-9014',
    category: 'contenedor_lleno',
    categoryLabel: reportCategoryLabel('contenedor_lleno'),
    title: 'Tapa rota en contenedor verde de reciclables',
    description: 'El contenedor de la esquina tiene la tapa partida y no cierra.',
    address: 'Carlos Pellegrini & San Luis',
    neighborhood: 'Barrio Cambá Cuá',
    status: 'cuadrilla_asignada',
    statusLabel: 'Cuadrilla asignada',
    createdAt: hoursAgo(5),
    estimatedResolution: 'Dentro de las próximas 24 h',
  },
  {
    id: 'rep-3',
    code: 'ML-2026-9042',
    category: 'microbasural',
    categoryLabel: reportCategoryLabel('microbasural'),
    title: 'Bolsas de residuos arrojadas fuera de horario',
    address: 'Av. Poncho Verde & Perú',
    neighborhood: 'Barrio Aldana',
    description: 'Arrojaron restos de obra y bolsas en la esquina del parque.',
    status: 'en_revision',
    statusLabel: 'En revisión',
    createdAt: hoursAgo(1.5),
    estimatedResolution: 'En evaluación',
  }
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-3',
    title: 'Reclamo #ML-2026-8921 resuelto',
    message: 'La cuadrilla municipal retiró los restos de poda en Junín 1245.',
    time: 'Ayer',
    read: true,
    type: 'report_update',
  },
  {
    id: 'notif-4',
    title: 'Separá tus reciclables',
    message: 'Llevá plásticos, cartón y vidrio limpios y secos a los Puntos Verdes de Parque Mitre o Cambá Cuá.',
    time: 'Hace 2 días',
    read: true,
    type: 'eco_tip',
  }
];

export const NEIGHBORHOODS_CORRIENTES: string[] = [
  'Barrio Centro',
  'Barrio Cambá Cuá',
  'Barrio Aldana',
  'Barrio La Cruz',
  'Barrio San Martín',
  'Barrio Libertad',
  'Barrio Deportes',
  'Barrio 17 de Agosto',
  'Barrio Laguna Seca',
  'Barrio Molina Punta',
  'Barrio San Gerónimo',
  'Barrio San Roque',
  'Barrio Santa Teresita',
  'Barrio Arazaty',
  'Barrio Cichero'
];

export const CORRIENTES_NEIGHBORHOODS = NEIGHBORHOODS_CORRIENTES;
