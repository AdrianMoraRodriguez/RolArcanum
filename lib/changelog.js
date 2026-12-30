// Novedades de Arcanum. Cada actualización que quieras anunciar, arriba del
// todo: al entrar, a cada usuario le sale una vez «Qué hay de nuevo» con las
// versiones que no ha visto. Un commit que no añade versión no avisa a nadie.
//
//   version: MAYOR.MENOR.PARCHE (semver) · sube también "version" en package.json
//     · MAYOR: un cambio grande o que cambia cómo se usa algo
//     · MENOR: cosas nuevas
//     · PARCHE: arreglos
//   name: el nombre de la actualización
//   date: AAAA-MM-DD · quien se registre después de esa fecha no la ve como novedad
//   items: [emoji, texto] · lo que verán los jugadores (corto y en su idioma)
//   dm: lo mismo, pero solo se lo enseña a quien es DM de alguna campaña

export const RELEASES = [
  {
    version: '1.2.1',
    name: 'Tirada rápida',
    date: '2026-12-30',
    items: [
      ['⚡', 'Todo carga antes: la web recuerda tus campañas, las páginas que ya has visto y la campaña al recargar.'],
      ['🎲', 'Mientras carga, verás la forma de la página y el dado de Arcanum rodando en vez de una pantalla negra.'],
    ],
  },
  {
    version: '1.2.0',
    name: 'Compañeros de viaje',
    date: '2026-12-30',
    items: [
      ['🐾', 'Familiares, mascotas, monturas e invocaciones: añádelos en la ficha de tu personaje, cada uno con su propia ficha y su retrato.'],
      ['⚔️', 'Llévalos al combate con el botón 🐾: los mueves tú, y su vida y sus estados se cambian desde el mapa.'],
    ],
    dm: [
      ['📋', 'Elige o personaliza la plantilla de los compañeros en Ajustes (por defecto, la del sistema de la campaña).'],
    ],
  },
  {
    version: '1.1.0',
    name: 'Humo y espejos',
    date: '2026-12-30',
    items: [
      ['🔥', 'Zonas en el combate: hechizos, humo, fuego, luz… con nombre, duración en rondas y pegadas a tu ficha. Las paredes las cortan y el humo tapa la vista.'],
      ['✨', 'Crea tus propios efectos de zona para tus hechizos (el DM los acepta).'],
      ['🖼️', 'Al subir tu foto o la de tu personaje, puedes moverla y acercarla para que quede bien encuadrada.'],
      ['⏳', 'Lo que el DM enseña con tiempo es en directo: si no estabas mirando, te lo pierdes.'],
      ['💡', 'Buzón de sugerencias en tu menú de usuario: ideas, fallos o lo que quieras.'],
      ['👁️', 'Botón para ver la contraseña mientras la escribes.'],
      ['🌫️', 'Los PNG con fondo transparente se ven enteros, sin recuadro detrás.'],
      ['⚡', 'Las imágenes cargan más rápido y gastan menos datos del móvil.'],
    ],
    dm: [
      ['🗂️', 'Explorador de páginas: enseña, oculta, mueve, marca spoilers, descarga o borra muchas a la vez.'],
      ['🖼️', 'Galería de imágenes: mira qué fotos has subido, renómbralas y borra las que ya no se usan.'],
    ],
  },
  {
    version: '1.0.0',
    name: 'Cimientos',
    date: '2026-12-29',
    items: [
      ['📚', 'Wiki por campaña con fichas, sesiones, mapa del mundo, cronología y mensajes.'],
      ['⚔️', 'Combate con mapa, niebla, paredes, luces y señales.'],
      ['🏠', 'Inicio de campaña personalizable.'],
    ],
  },
];

export const CURRENT = RELEASES[0];

// -1, 0, 1 comparando "1.2.3".
export function compareVersions(a, b) {
  const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  return 0;
}

// Lo que aún no ha visto (lo más nuevo primero). Sin versión vista, solo la última.
export function unseenReleases(seen) {
  if (!seen) return [CURRENT];
  return RELEASES.filter(r => compareVersions(r.version, seen) > 0);
}
