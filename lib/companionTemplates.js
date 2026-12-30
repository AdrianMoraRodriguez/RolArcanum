// Plantillas de ficha de compañero (familiares, mascotas, monturas,
// invocaciones…). Mismo formato que las de personaje (lib/sheetTemplates.js),
// pero más cortas: un bloque de estadísticas. El DM elige un preset o la
// personaliza en Ajustes; si no ha elegido, se usa la del mismo sistema que
// la ficha de personaje de la campaña.
//
// El primer campo de tipo «resource» es la vida del compañero: es la que se
// ve y se cambia en el combate.

import { allFields, campaignTemplate } from './sheetTemplates';

const f = (id, label, type = 'number', extra = {}) => ({ id, label, type, ...extra });
const table = (id, label, columns, extra = {}) => ({ id, label, type: 'table', columns, ...extra });
const col = (id, label, type = 'text', extra = {}) => ({ id, label, type, ...extra });

const ATTACKS = table('ataques', 'Ataques y acciones', [
  col('nombre', 'Nombre'), col('bonificador', 'Ataque', 'text', { head: true }), col('dano', 'Daño', 'text', { head: true }), col('descripcion', 'Descripción', 'longtext'),
], { layout: 'cards' });
const TRAITS = table('rasgos', 'Rasgos', [col('nombre', 'Rasgo'), col('descripcion', 'Descripción', 'longtext')], { layout: 'cards' });
const NOTES = { id: 'notas', title: 'Notas', fields: [f('descripcion', 'Descripción', 'textarea'), f('notas', 'Notas', 'textarea')] };

export const COMPANION_PRESETS = {
  basica: {
    name: 'Básica',
    description: 'Vida, defensa, movimiento, ataques, rasgos y notas. Sirve para cualquier sistema.',
    sections: [
      { id: 'estado', title: 'Estadísticas', fields: [
        f('vida', '❤️ Vida', 'resource', { quick: true, summary: true }),
        f('defensa', '🛡️ Defensa', 'number', { summary: true }),
        f('movimiento', '🏃 Movimiento', 'text', { summary: true }),
      ] },
      { id: 'combate', title: 'Combate', fields: [ATTACKS, TRAITS] },
      NOTES,
    ],
  },
  dnd5e: {
    name: 'D&D 5e',
    description: 'Bloque de criatura: CA, PG, velocidad, características, sentidos, acciones y rasgos.',
    sections: [
      { id: 'estado', title: 'Criatura', fields: [
        f('tamano_tipo', 'Tamaño y tipo', 'text', { summary: true }),
        f('pg', '❤️ Puntos de golpe', 'resource', { quick: true, summary: true }),
        f('ca', '🛡️ CA', 'number', { summary: true }),
        f('velocidad', '🏃 Velocidad', 'text', { summary: true }),
      ] },
      { id: 'caracteristicas', title: 'Características', fields: [
        f('fue', 'FUE'), f('des', 'DES'), f('con', 'CON'), f('int', 'INT'), f('sab', 'SAB'), f('car', 'CAR'),
      ] },
      { id: 'detalles', title: 'Detalles', fields: [
        f('sentidos', 'Sentidos', 'text'), f('habilidades', 'Habilidades', 'text'), f('idiomas', 'Idiomas', 'text'),
      ] },
      { id: 'combate', title: 'Acciones y rasgos', fields: [ATTACKS, TRAITS] },
      NOTES,
    ],
  },
  cosmere: {
    name: 'Cosmere RPG',
    description: 'Salud, defensas, movimiento, ataques y rasgos del compañero.',
    sections: [
      { id: 'estado', title: 'Compañero', fields: [
        f('salud', '💚 Salud', 'resource', { quick: true, summary: true }),
        f('defensa_fisica', '🛡️ Def. Física', 'number', { summary: true }),
        f('defensa_cognitiva', 'Def. Cognitiva'), f('defensa_espiritual', 'Def. Espiritual'),
        f('desvio', 'Desvío'), f('movimiento', '🏃 Movimiento', 'text', { summary: true }),
      ] },
      { id: 'combate', title: 'Ataques y rasgos', fields: [ATTACKS, TRAITS] },
      NOTES,
    ],
  },
  daggerheart: {
    name: 'Daggerheart',
    description: 'Evasión, umbrales, PV, estrés, ataque y experiencias.',
    sections: [
      { id: 'estado', title: 'Compañero', fields: [
        f('pv', '❤️ Puntos de Vida', 'resource', { quick: true, summary: true }),
        f('estres', '😰 Estrés', 'resource', { quick: true }),
        f('evasion', '🛡️ Evasión', 'number', { summary: true }),
        f('umbrales', 'Umbrales', 'text'),
      ] },
      { id: 'combate', title: 'Ataque y experiencias', fields: [
        ATTACKS,
        table('experiencias', 'Experiencias', [col('nombre', 'Experiencia'), col('bono', 'Bono', 'number')]),
        TRAITS,
      ] },
      NOTES,
    ],
  },
  coc7: {
    name: 'La Llamada de Cthulhu 7ª',
    description: 'Características, PV, movimiento, combate y habilidades del animal o acompañante.',
    sections: [
      { id: 'estado', title: 'Acompañante', fields: [
        f('pv', '❤️ Puntos de Vida', 'resource', { quick: true, summary: true }),
        f('mov', '🏃 MOV', 'number', { summary: true }),
        f('armadura', '🛡️ Armadura', 'number'),
      ] },
      { id: 'caracteristicas', title: 'Características', fields: [
        f('fue', 'FUE'), f('con', 'CON'), f('tam', 'TAM'), f('des', 'DES'), f('int', 'INT'), f('pod', 'POD'),
      ] },
      { id: 'combate', title: 'Combate y habilidades', fields: [
        ATTACKS,
        table('habilidades', 'Habilidades', [col('habilidad', 'Habilidad'), col('valor', '%', 'number')]),
      ] },
      NOTES,
    ],
  },
};

export const COMPANION_KINDS = ['Familiar', 'Mascota', 'Montura', 'Compañero animal', 'Invocación', 'Constructo', 'Seguidor'];

export function companionPreset(key) {
  const k = COMPANION_PRESETS[key] ? key : 'basica';
  return { preset: k, sections: JSON.parse(JSON.stringify(COMPANION_PRESETS[k].sections)) };
}

// Plantilla efectiva de compañero de una campaña (fila de campaigns).
export function companionTemplate(campaign) {
  if (campaign?.companion_template?.sections) return campaign.companion_template;
  if (campaign?.companion_preset && COMPANION_PRESETS[campaign.companion_preset]) return companionPreset(campaign.companion_preset);
  const system = campaignTemplate(campaign)?.preset;
  return companionPreset(COMPANION_PRESETS[system] ? system : 'basica');
}

// La vida del compañero: el primer campo «barra».
export function hpField(template) {
  return allFields(template).find(fl => fl.type === 'resource') || null;
}
