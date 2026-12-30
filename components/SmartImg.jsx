// <img> que respeta la transparencia: si la imagen es un recorte (PNG o WebP
// con fondo transparente) se enseña entera, sin recortar, y avisa a quien la
// contiene (onTransparent) para que quite su fondo de color.

import { useEffect, useState } from 'react';
import { cutoutImg, knownAlpha, measureAlpha } from '../hooks/useTransparent';

export default function SmartImg({ src, style, cutoutStyle, onTransparent, alt = '', ...rest }) {
  const [alpha, setAlpha] = useState(() => knownAlpha(src) === true);
  // Para poder mirar los píxeles hace falta pedirla «con permiso» (CORS). Si
  // eso fallara, se vuelve a pedir normal y se da por opaca.
  const [cors, setCors] = useState(true);
  useEffect(() => {
    const k = knownAlpha(src);
    setAlpha(k === true);
    setCors(true);
    if (k !== undefined) onTransparent?.(k);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <img
      {...rest}
      alt={alt}
      src={src}
      crossOrigin={cors ? 'anonymous' : undefined}
      onLoad={e => {
        const v = cors ? measureAlpha(e.currentTarget, src) : false;
        setAlpha(v);
        onTransparent?.(v);
        rest.onLoad?.(e);
      }}
      onError={e => { if (cors) setCors(false); else rest.onError?.(e); }}
      style={{ ...style, ...(alpha ? { ...cutoutImg, ...cutoutStyle } : null) }}
    />
  );
}
