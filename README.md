<div align="center">

<img src="docs/readme/banner.webp" alt="Arcanum · El grimorio de tus campañas" width="100%" />

<br />

**Wiki, combate, mapas, sesiones y fichas para tus partidas de rol, en un solo sitio.**<br />
<sub>Pensado para el DM que prepara en Obsidian y para los jugadores que juegan desde el móvil.</sub>

<br />

![Next.js](https://img.shields.io/badge/Next.js_16-0b0a10?style=for-the-badge&logo=nextdotjs&logoColor=d9b45a)
![React](https://img.shields.io/badge/React_19-0b0a10?style=for-the-badge&logo=react&logoColor=d9b45a)
![Supabase](https://img.shields.io/badge/Supabase-0b0a10?style=for-the-badge&logo=supabase&logoColor=d9b45a)
![Vercel](https://img.shields.io/badge/Vercel-0b0a10?style=for-the-badge&logo=vercel&logoColor=d9b45a)
![PWA](https://img.shields.io/badge/PWA-0b0a10?style=for-the-badge&logo=pwa&logoColor=d9b45a)

[Funciones](#-funciones) · [Capturas](#-capturas) · [Cómo está hecho](#-cómo-está-hecho) · [Puesta en marcha](#-puesta-en-marcha) · [Obsidian](#-sincronizar-con-obsidian)

</div>

---

## ✦ Qué es

Arcanum es la mesa digital de nuestras campañas: una **wiki privada por campaña** que se alimenta de las notas de Obsidian del DM, con todo lo que hace falta alrededor para jugar. Combate en un mapa con niebla de guerra, mapa del mundo, calendario de sesiones, fichas de personaje, mensajes y la posibilidad de *enseñar* a los jugadores una imagen o una página en mitad de la partida.

Cada campaña tiene sus jugadores, su tema visual, su plantilla de fichas y su pantalla de inicio. Los jugadores solo ven lo que el DM les deja ver, hasta dentro de una misma página.

<br />

## ✦ Funciones

<table>
<tr>
<td width="50%" valign="top">

### 📜 Wiki
- Páginas en **markdown** con `[[enlaces]]`, imágenes y secciones **solo para el DM**.
- Visibilidad por página: todos, solo DM o **jugadores concretos**.
- Páginas índice y subíndices dibujados como colecciones, con iconos propios.
- **Grafo** de la wiki coloreado por sección.
- Búsqueda rápida (<kbd>Ctrl</kbd> <kbd>K</kbd>), favoritos y cronología.
- Editor con vista previa, subida de `.md` y detección de conflictos con Obsidian.

</td>
<td width="50%" valign="top">

### ⚔️ Combate
- Mapa táctico con cuadrícula, fichas, **regla con acciones** de movimiento y señales.
- **Niebla de guerra** con visión de los PJ, **paredes y puertas**, luces fijas, en cono o que lleva una ficha, y lo explorado en penumbra.
- Visión compartida o individual por jugador.
- Iniciativa, PV y estados de los enemigos, en tiempo real para toda la mesa.
- **Zonas** de hechizos, humo, fuego o luz, con duración en rondas y pegadas a fichas; las paredes las cortan y el humo tapa la vista. Efectos propios que el DM acepta.
- El servidor no manda a los jugadores lo que no pueden ver.

</td>
</tr>
<tr>
<td valign="top">

### 🗺️ Mundo y sesiones
- Mapas del mundo con chinchetas enlazadas a la wiki, lugares ocultos y **mapas dentro de mapas**.
- Posición y ruta del grupo.
- **Votación de fechas**, calendario, exportación a `.ics` y diario de sesiones.
- Aviso de la próxima sesión y resumen de la última en el inicio.

</td>
<td valign="top">

### 🛡️ Fichas
- Plantillas por campaña (D&D 5e, Cosmere RPG, Daggerheart, La Llamada de Cthulhu…) o **hechas a medida**.
- Tablas, recursos, campos rápidos y **conjuros como tarjetas** desplegables y ordenables.
- El movimiento de la ficha llega al combate.
- **Compañeros** (familiares, mascotas, monturas…) dentro de la ficha, con su propia plantilla, retrato, vida y estados, y su ficha en el mapa.

</td>
</tr>
<tr>
<td valign="top">

### 🎭 Para el DM
- **Enseñar** una imagen, un texto o una página en mitad de la partida; con tiempo límite, solo en directo.
- **Explorador de páginas** para enseñar, ocultar, mover o borrar muchas a la vez, y **galería** de imágenes.
- **Vista de jugador** para ver la wiki como la ve cada uno.
- **Pantalla de inicio por bloques**: portada, textos, destacados, party, cita aleatoria, cuenta atrás… y quién ve cada uno.
- Tablas aleatorias, generador de PNJ y copias de seguridad.

</td>
<td valign="top">

### ✨ Para todos
- Mensajes privados y de grupo, notas personales y notificaciones (también **push** y Telegram).
- **Temas** por campaña, editables.
- Perfiles con personaje principal y fotos que se **encuadran antes de subirlas**.
- **Buzón de sugerencias** y aviso de **novedades** en cada versión.
- Instalable como app (PWA) y pensado para el móvil.

</td>
</tr>
</table>

<br />

## ✦ Capturas

<table>
<tr>
<td width="50%"><img src="docs/readme/login.webp" alt="Pantalla de entrada" /><p align="center"><sub><b>La entrada</b>, con el círculo rúnico</sub></p></td>
<td width="50%"><img src="docs/readme/inicio.webp" alt="Inicio de una campaña" /><p align="center"><sub><b>Inicio de campaña</b> montado con bloques</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/readme/pagina.webp" alt="Página de la wiki" /><p align="center"><sub><b>Una página de la wiki</b></sub></p></td>
<td width="50%"><img src="docs/readme/grafo.webp" alt="Grafo de la wiki" /><p align="center"><sub><b>El grafo</b>, coloreado por sección</sub></p></td>
</tr>
<tr>
<td colspan="2"><img src="docs/readme/ficha.webp" alt="Ficha con conjuros" /><p align="center"><sub><b>Ficha de D&amp;D 5e</b> con los conjuros como tarjetas</sub></p></td>
</tr>
</table>

<br />

## ✦ Cómo está hecho

```mermaid
flowchart LR
    O["🗒️ Obsidian<br/>(notas del DM)"] -- sync_obsidian.py --> DB
    subgraph Supabase
      DB[("Postgres")]
      ST[("Storage<br/>imágenes privadas")]
      RT(("Realtime"))
    end
    subgraph Vercel
      API["API routes<br/>Next.js"]
      WEB["Páginas<br/>React 19"]
    end
    WEB <--> API
    API <--> DB
    API -- enlaces firmados --> ST
    API -- avisos --> RT
    RT -. tiempo real .-> WEB
```

- **Next.js 16** (Pages Router) y **React 19**, con estilos en línea y variables CSS para los temas.
- **Supabase**: Postgres para los datos, Storage privado para las imágenes (siempre detrás de la API, que comprueba quién puede verlas) y Realtime para combate, mapas y avisos.
- Sesiones propias con cookies firmadas (`jose`) y contraseñas con `bcrypt`.
- La API responde con huellas (`ETag`): si nada ha cambiado, el navegador no vuelve a descargar los datos.
- La visión y la niebla se calculan con el mismo código en el servidor y en el navegador (`lib/vision.js`).

<details>
<summary><b>Estructura del proyecto</b></summary>

```
components/     piezas de la interfaz (wiki, mapa, combate, fichas, inicio…)
hooks/          hooks de React compartidos
lib/            lógica: permisos, wiki, visión, mapas, sesiones, almacenamiento…
pages/          páginas y API routes de Next.js
public/         iconos, manifiesto de la PWA y service worker
supabase/       migraciones de la base de datos, numeradas
scripts/        utilidades (alta de usuarios)
sync_obsidian.py  sincronización con el vault de Obsidian
```

</details>

<br />

## ✦ Puesta en marcha

**Requisitos:** Node 20 o superior, un proyecto de [Supabase](https://supabase.com) y, para publicarlo, [Vercel](https://vercel.com).

1. **Instala las dependencias**
   ```bash
   npm install
   ```

2. **Prepara la base de datos.** En el editor SQL de Supabase, ejecuta en orden los archivos de `supabase/migrations/` (de `001` al último). Todos se pueden ejecutar varias veces sin problema. Crea también un bucket privado llamado `campaign-images`.

3. **Variables de entorno** en `.env.local` (y en Vercel):

   | Variable | Para qué |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio (solo en el servidor) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública, para el tiempo real |
   | `SESSION_SECRET` | Secreto largo y aleatorio para firmar las sesiones |
   | `OPEN_REGISTRATION` | *Opcional.* `false` para que solo se pueda crear cuenta con invitación |
   | `VAPID_PUBLIC_KEY` · `VAPID_PRIVATE_KEY` · `VAPID_SUBJECT` | *Opcional.* Notificaciones push |
   | `TELEGRAM_BOT_TOKEN` · `TELEGRAM_BOT_USERNAME` · `TELEGRAM_WEBHOOK_SECRET` | *Opcional.* Avisos por Telegram |

4. **Arranca**
   ```bash
   npm run dev        # http://localhost:3000
   ```

5. **Marca quién es el desarrollador** (recibe el buzón de sugerencias):
   ```sql
   update users set is_dev = true where username = 'TuUsuario';
   ```

> [!TIP]
> Si `npm run dev` se queda recargando la página sin parar después de actualizar, borra la caché: `rm -rf .next && npm install`.

<br />

## ✦ Imágenes y plan gratis de Supabase

El plan gratis da 1 GB de almacén y 5 GB de transferencia al mes. Para no gastarlos:

- Las imágenes se recomprimen a WebP al subirlas (mismo tamaño en píxeles y mismo nombre).
- Se sirven con enlaces estables (`/api/m/…`) que el navegador y la CDN de Vercel guardan: cada imagen sale de Supabase muy pocas veces.
- Las cuadrículas y tarjetas piden miniaturas.
- El servidor recuerda las páginas y solo las vuelve a leer cuando cambian.

Para recomprimir las imágenes que ya estaban subidas (guarda copia de las originales en `copia-imagenes/`):

```bash
node tools/optimizar-imagenes.mjs            # simulación: cuánto se ahorraría
node tools/optimizar-imagenes.mjs --aplicar  # hacerlo
node tools/optimizar-imagenes.mjs --restaurar  # volver a subir las originales
```

Con Pillow instalado (`pip install pillow`), `sync_obsidian.py` también sube las imágenes recomprimidas.

<br />

## ✦ Versiones y novedades

Arcanum usa [versionado semántico](https://semver.org/lang/es/) (`MAYOR.MENOR.PARCHE`) y cada versión tiene nombre. Para anunciar una actualización:

1. Añade la versión **arriba del todo** en `lib/changelog.js`: número, nombre, fecha y lo nuevo (con una parte `dm` solo para los DM).
2. Sube el mismo número en `"version"` de `package.json`.
3. Haz el commit. Cada usuario verá «Qué hay de nuevo» una vez, la próxima vez que entre. Un commit que no añade versión no avisa a nadie.

Todas las versiones están en `/novedades`.

<br />

## ✦ Sincronizar con Obsidian

El DM escribe en su vault y `sync_obsidian.py` lo publica en la wiki. La ruta de la nota es la dirección de la página, y el *frontmatter* decide título, visibilidad, spoilers o si es una página índice. Las imágenes se buscan por nombre en la carpeta de multimedia.

```bash
python3 sync_obsidian.py               # todas las campañas
python3 sync_obsidian.py --dry-run     # enseña qué haría, sin escribir
python3 sync_obsidian.py --campaign archivo
```

Si una página se ha cambiado a la vez en Obsidian y en la web, no se pisa nada: la web avisa del conflicto y el DM elige qué versión se queda.

<br />

---

<div align="center">
<sub>Hecho con 🎲 para <b>Caminapiedras</b>, <b>Legado</b> y las campañas que vengan.</sub><br />
<sub>Que los dados os sean propicios.</sub>
</div>
