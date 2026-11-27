/**
 * Plantilla del chequeo preoperativo de montacargas eléctrico.
 * Basada en las listas de ejemplo de OSHA para powered industrial trucks
 * (29 CFR 1910.178(q): inspección diaria / por turno) + los puntos propios
 * de la operación de All-logistics (batería, tijeras, códigos de error).
 *
 * Los ítems se copian (snapshot) a cada chequeo, así que cambiar esta
 * plantilla no altera los chequeos históricos.
 */

export const PREOP_GROUP_VISUAL = 'Inspección visual (equipo apagado)';
export const PREOP_GROUP_OPERATIONAL = 'Prueba operacional (equipo encendido)';

export interface PreOpTemplateItem {
  key: string;
  group: string;
  label: string;
}

export const PREOP_TEMPLATE: PreOpTemplateItem[] = [
  // ---------- Visual, con el equipo apagado ----------
  { key: 'fugas', group: PREOP_GROUP_VISUAL, label: 'Sin fugas de aceite hidráulico ni de electrolito de batería' },
  { key: 'llantas', group: PREOP_GROUP_VISUAL, label: 'Llantas y ruedas en buen estado (sin cortes ni desgaste excesivo)' },
  { key: 'horquillas', group: PREOP_GROUP_VISUAL, label: 'Horquillas sin grietas ni dobladuras, pasadores de posición en su sitio' },
  { key: 'mastil_tijeras', group: PREOP_GROUP_VISUAL, label: 'Mástil y tijeras de elevación sin daños, desgaste ni piezas sueltas' },
  { key: 'cadenas', group: PREOP_GROUP_VISUAL, label: 'Cadenas y rodillos de elevación con tensión pareja y lubricados' },
  { key: 'mangueras', group: PREOP_GROUP_VISUAL, label: 'Mangueras y cilindros hidráulicos sin fugas ni daños' },
  { key: 'nivel_hidraulico', group: PREOP_GROUP_VISUAL, label: 'Nivel de aceite hidráulico correcto' },
  { key: 'bateria_estado', group: PREOP_GROUP_VISUAL, label: 'Batería: conexiones firmes, sin sulfatación, nivel de agua/electrolito, seguro puesto' },
  { key: 'guarda', group: PREOP_GROUP_VISUAL, label: 'Guarda del operador (techo protector) firme y sin deformaciones' },
  { key: 'respaldo', group: PREOP_GROUP_VISUAL, label: 'Respaldo de carga en su lugar' },
  { key: 'cinturon', group: PREOP_GROUP_VISUAL, label: 'Cinturón de seguridad presente y funcional' },
  { key: 'placa', group: PREOP_GROUP_VISUAL, label: 'Placa de capacidad de carga legible' },
  { key: 'extintor', group: PREOP_GROUP_VISUAL, label: 'Extintor presente y cargado' },
  { key: 'limpieza', group: PREOP_GROUP_VISUAL, label: 'Equipo limpio, sin objetos sueltos en el puesto del operador' },

  // ---------- Operacional, con el equipo encendido ----------
  { key: 'codigos_error', group: PREOP_GROUP_OPERATIONAL, label: 'El display NO marca códigos de error' },
  { key: 'horometro_display', group: PREOP_GROUP_OPERATIONAL, label: 'Horómetro e indicador de batería funcionando' },
  { key: 'bocina', group: PREOP_GROUP_OPERATIONAL, label: 'Bocina funciona' },
  { key: 'luces', group: PREOP_GROUP_OPERATIONAL, label: 'Luces de trabajo y baliza funcionan' },
  { key: 'alarma_reversa', group: PREOP_GROUP_OPERATIONAL, label: 'Alarma de reversa funciona' },
  { key: 'frenos', group: PREOP_GROUP_OPERATIONAL, label: 'Freno de servicio y freno de parqueo responden' },
  { key: 'direccion', group: PREOP_GROUP_OPERATIONAL, label: 'Dirección responde con suavidad, sin juego excesivo' },
  { key: 'sube_baja', group: PREOP_GROUP_OPERATIONAL, label: 'Eleva y desciende (sube/baja) con suavidad, sin ruidos ni caída de carga' },
  { key: 'inclinacion', group: PREOP_GROUP_OPERATIONAL, label: 'Inclinación del mástil (tilt) funciona en ambos sentidos' },
  { key: 'desplazador', group: PREOP_GROUP_OPERATIONAL, label: 'Desplazador lateral (side shift) funciona — N/A si no tiene' },
];
