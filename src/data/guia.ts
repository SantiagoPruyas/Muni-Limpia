import { Trash2, Recycle, Truck, ShieldAlert, Ban, type LucideIcon } from 'lucide-react';
import { IncidentReport } from '../types';

/**
 * Guía para el vecino: dónde va cada residuo, cómo sacar la bolsa y por qué.
 * Basada en el plan de trabajo del servicio: la recolección domiciliaria no lleva voluminosos,
 * restos verdes, restos de obra, animales muertos ni residuos peligrosos; esos tienen servicio aparte.
 */

export type Destino = 'comun' | 'reciclable' | 'retiro' | 'cuidado' | 'especial' | 'animal';

export interface DestinoMeta {
  titulo: string;
  resumen: string;
  Icon: LucideIcon;
  /** Token de color, como en categoryMeta. */
  colorToken: 'cat-comunes' | 'cat-reciclables' | 'cat-poda' | 'warning' | 'danger';
  /** Qué ofrece la app para resolverlo. */
  accion?: { tipo: 'puntos-verdes' } | { tipo: 'reportar'; categoria: IncidentReport['category']; texto: string };
}

export const DESTINOS: Record<Destino, DestinoMeta> = {
  comun: {
    titulo: 'Bolsa de residuos',
    resumen: 'Va en la bolsa que sacás en el horario de tu cuadra.',
    Icon: Trash2,
    colorToken: 'cat-comunes',
  },
  reciclable: {
    titulo: 'Punto Verde',
    resumen: 'Limpio y seco, llevalo a un Punto Verde. Si está sucio, va a la bolsa común.',
    Icon: Recycle,
    colorToken: 'cat-reciclables',
    accion: { tipo: 'puntos-verdes' },
  },
  retiro: {
    titulo: 'Retiro especial',
    resumen: 'El camión de la recolección diaria no lo lleva. Pedí el retiro y dejalo en tu vereda sin tapar el paso.',
    Icon: Truck,
    colorToken: 'cat-poda',
    accion: { tipo: 'reportar', categoria: 'poda_escombros', texto: 'Pedir retiro' },
  },
  cuidado: {
    titulo: 'Bolsa, con cuidado',
    resumen: 'Va en la bolsa común, pero preparado para que nadie se lastime al levantarla.',
    Icon: ShieldAlert,
    colorToken: 'warning',
  },
  especial: {
    titulo: 'No va en la bolsa',
    resumen: 'Contamina o es peligroso: separalo y entregalo donde corresponde.',
    Icon: Ban,
    colorToken: 'danger',
  },
  animal: {
    titulo: 'Aviso a la Municipalidad',
    resumen: 'Tiene un servicio aparte: no lo pongas en la bolsa. Avisá y lo retiran.',
    Icon: Truck,
    colorToken: 'cat-poda',
    accion: { tipo: 'reportar', categoria: 'animal_muerto', texto: 'Avisar' },
  },
};

export interface Residuo {
  nombre: string;
  /** Otras formas de decirlo, para el buscador. */
  tambien?: string;
  destino: Destino;
  consejo?: string;
  /** Acción propia cuando la del destino no aplica (p. ej. pilas: no van a la bolsa, pero sí a un Punto Verde). */
  accion?: DestinoMeta['accion'];
}

export const RESIDUOS: Residuo[] = [
  { nombre: 'Restos de comida', tambien: 'cascaras fruta verdura huesos sobras', destino: 'comun', consejo: 'Escurrí bien los líquidos antes de cerrar la bolsa.' },
  { nombre: 'Yerba y saquitos de té', tambien: 'mate cafe borra', destino: 'comun', consejo: 'Escurrila: con humedad la bolsa se rompe y gotea.' },
  { nombre: 'Pañales y toallitas', tambien: 'apositos higienicos', destino: 'comun', consejo: 'Envolvelos o ponelos en una bolsita cerrada.' },
  { nombre: 'Papel higiénico y servilletas usadas', tambien: 'pañuelos carilinas', destino: 'comun' },
  { nombre: 'Barrido y polvo', tambien: 'tierra hojas secas', destino: 'comun', consejo: 'En bolsa cerrada. Si son muchas hojas o ramas, es poda: pedí el retiro.' },
  { nombre: 'Colillas de cigarrillo', tambien: 'puchos ceniza', destino: 'comun', consejo: 'Con las cenizas apagadas del todo.' },
  { nombre: 'Envases sucios con comida', tambien: 'bandeja telgopor sucia caja pizza', destino: 'comun', consejo: 'Si podés enjuagarlos, pasan a ser reciclables.' },
  { nombre: 'Telgopor', tambien: 'bandejitas espuma', destino: 'comun' },
  { nombre: 'Ropa y calzado gastados', tambien: 'trapos zapatillas', destino: 'comun', consejo: 'Si todavía sirven, donalos.' },
  { nombre: 'Botellas de plástico', tambien: 'pet gaseosa agua envases plasticos', destino: 'reciclable', consejo: 'Vacías y aplastadas, con la tapa puesta.' },
  { nombre: 'Bidones y envases de limpieza', tambien: 'lavandina detergente shampoo', destino: 'reciclable', consejo: 'Enjuagados y vacíos.' },
  { nombre: 'Bolsas plásticas limpias', tambien: 'nylon film', destino: 'reciclable' },
  { nombre: 'Latas', tambien: 'aluminio gaseosa cerveza conserva', destino: 'reciclable', consejo: 'Enjuagadas y aplastadas.' },
  { nombre: 'Botellas y frascos de vidrio', tambien: 'vino cerveza mermelada', destino: 'reciclable', consejo: 'Enteros, sin restos y sin tapa.' },
  { nombre: 'Cartón y cajas', tambien: 'carton corrugado embalaje', destino: 'reciclable', consejo: 'Secos y plegados.' },
  { nombre: 'Diarios, revistas y papel', tambien: 'hojas cuadernos folletos', destino: 'reciclable', consejo: 'Secos y sin restos de comida.' },
  { nombre: 'Tetrabrik', tambien: 'caja leche jugo vino', destino: 'reciclable', consejo: 'Enjuagado y aplastado.' },
  { nombre: 'Pilas y baterías', tambien: 'bateria celular', destino: 'especial', consejo: 'Nunca a la bolsa: contaminan. Los Puntos Verdes las reciben.', accion: { tipo: 'puntos-verdes' } },
  { nombre: 'Vidrio roto', tambien: 'espejo vaso roto', destino: 'cuidado', consejo: 'Envolvelo en papel o cartón, cerralo con cinta y escribí «VIDRIO» encima.' },
  { nombre: 'Jeringas y agujas', tambien: 'insulina lancetas', destino: 'cuidado', consejo: 'Dentro de una botella plástica rígida con la tapa bien cerrada, nunca sueltas.' },
  { nombre: 'Latas y objetos cortantes', tambien: 'cuchillo tapa lata', destino: 'cuidado', consejo: 'Envolvé los bordes con cartón y cinta.' },
  { nombre: 'Aceite de cocina usado', tambien: 'fritura', destino: 'especial', consejo: 'Nunca por la pileta ni el inodoro. Juntalo en una botella cerrada y entregalo en un punto de recepción.' },
  { nombre: 'Medicamentos vencidos', tambien: 'remedios pastillas', destino: 'especial', consejo: 'Consultá en tu farmacia si los reciben. No los tires sueltos.' },
  { nombre: 'Pinturas, solventes y venenos', tambien: 'thinner aguarras insecticida', destino: 'especial', consejo: 'En su envase original bien cerrado, separado de la bolsa.' },
  { nombre: 'Lámparas y tubos fluorescentes', tambien: 'focos bajo consumo', destino: 'especial', consejo: 'Tienen mercurio: no las rompas ni las tires a la bolsa.' },
  { nombre: 'Aparatos eléctricos y electrónicos', tambien: 'celular computadora heladera tv electrodomestico', destino: 'especial', consejo: 'Si son grandes, pedí el retiro especial. Si funcionan, donalos.' },
  { nombre: 'Ramas, pasto y poda', tambien: 'arbol hojas jardin', destino: 'retiro', consejo: 'Atadas o embolsadas.' },
  { nombre: 'Escombros y restos de obra', tambien: 'ladrillos cemento ceramicos', destino: 'retiro', consejo: 'Embolsados, sin mezclar con basura.' },
  { nombre: 'Muebles y colchones', tambien: 'sillon voluminoso', destino: 'retiro' },
  { nombre: 'Cubiertas y neumáticos', tambien: 'gomas', destino: 'retiro', consejo: 'No las dejes a la intemperie: juntan agua y crían mosquitos.' },
  { nombre: 'Animales muertos', tambien: 'perro gato', destino: 'animal' },
];

/** Cómo sacar la bolsa: lo que cambia que el servicio funcione bien. */
export const PASOS = [
  { titulo: 'Sacala poco antes de que pase', texto: 'Dentro de la franja de tu cuadra. Si la sacás temprano, los animales la rompen y la lluvia la arrastra.' },
  { titulo: 'Bien cerrada y sin líquidos', texto: 'Escurrí los restos de comida y hacé un nudo firme. Si gotea, ensucia la vereda y el camión.' },
  { titulo: 'En alto, no en el piso', texto: 'Colgada o en un canasto. Nunca en la calle ni sobre las bocas de tormenta.' },
  { titulo: 'Lo cortante, envuelto', texto: 'Vidrios rotos, latas y agujas protegidos y marcados: alguien la va a levantar con las manos.' },
  { titulo: 'Si hoy no pasa, guardala', texto: 'Respetá los días de tu zona. Una bolsa que espera en la vereda se convierte en un microbasural.' },
  { titulo: 'Si no pasó, avisá', texto: 'Esperá a que termine tu franja y, si el camión no pasó, hacé el reclamo desde la app.' },
];

/** Por qué importa. */
export const RAZONES = [
  { titulo: 'Menos inundaciones', texto: 'La basura en la calle termina en los desagües y las bocas de tormenta. Con lluvia, el agua no drena.' },
  { titulo: 'Menos dengue y roedores', texto: 'Las bolsas rotas, cubiertas y envases tirados juntan agua y comida: ahí se crían mosquitos y ratas.' },
  { titulo: 'Veredas limpias', texto: 'Una bolsa a tiempo no la rompen los animales. Así no se arman microbasurales en la cuadra.' },
  { titulo: 'Cuidás a quien la levanta', texto: 'Los recolectores cargan las bolsas a mano: un vidrio suelto o una aguja pueden lastimarlos.' },
  { titulo: 'Lo que reciclás no se entierra', texto: 'Plásticos, cartón, vidrio y latas limpios vuelven a usarse en vez de ir al basural.' },
];
