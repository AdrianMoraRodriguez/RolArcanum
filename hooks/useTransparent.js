// ¿Tiene transparencia esta imagen? Se mira al cargarla (en pequeño, en un
// canvas) y se recuerda durante la sesión. Así un PNG recortado (un símbolo,
// una criatura sin fondo) se enseña entero y sin fondo detrás, en vez de
// recortado dentro de un recuadro de color. Si no se puede mirar, se da por
// opaca y todo sigue como siempre.

const memo = new Map();          // url (sin firma ni versión) → true/false
const STORE = 'arcanum-alpha';
let loaded = false;

// Sin la firma ni la versión (cambian sin que cambie la imagen), pero con el
// resto de la consulta: hay imágenes que se piden como ?path=…
const VOLATILE = new Set(['token', 'v', 't', 'ver', 'version', 'expires', 'exp', 'sig', 'signature']);
export const alphaKey = url => {
  const [path, query = ''] = String(url || '').split('?');
  const keep = query.split('&').filter(kv => kv && !VOLATILE.has(kv.split('=')[0].toLowerCase()));
  return keep.length ? `${path}?${keep.join('&')}` : path;
};

function loadStore() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { Object.entries(JSON.parse(sessionStorage.getItem(STORE) || '{}')).forEach(([k, v]) => memo.set(k, v)); } catch { /* sin almacenamiento */ }
}
function saveStore() {
  try { sessionStorage.setItem(STORE, JSON.stringify(Object.fromEntries([...memo].slice(-500)))); } catch { /* lleno o bloqueado */ }
}

export function knownAlpha(url) {
  loadStore();
  return memo.get(alphaKey(url));
}

// Mira un <img> ya cargado. Transparente si buena parte del borde lo es.
export function measureAlpha(img, url) {
  const key = alphaKey(url);
  if (memo.has(key)) return memo.get(key);
  let value = false;
  try {
    const S = 24;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data;
    let clear = 0, edge = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (x > 1 && x < S - 2 && y > 1 && y < S - 2) continue;
      edge++;
      if (d[(y * S + x) * 4 + 3] < 200) clear++;
    }
    value = clear / edge > 0.25;
  } catch { value = false; } // imagen de otro sitio sin permiso: no se puede mirar
  memo.set(key, value);
  saveStore();
  return value;
}

// Estilo para el <img> de un recorte: entero, centrado y con una sombra suave
// para que destaque sobre la tarjeta.
export const cutoutImg = { objectFit: 'contain', objectPosition: 'center', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.45))' };
