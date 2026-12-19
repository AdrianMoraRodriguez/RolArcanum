// Mientras algo cambia sin parar (desplazar o hacer zoom en un mapa), devuelve
// true; deja de serlo un momento después de parar. Sirve para poner
// `will-change: transform` solo durante el gesto: el navegador mueve la capa
// en la tarjeta gráfica sin redibujarla y, al parar, la redibuja nítida.

import { useEffect, useRef, useState } from 'react';

export function useMovingLayer(value, settleMs = 250) {
  const [moving, setMoving] = useState(false);
  const timer = useRef(null);
  useEffect(() => {
    setMoving(true); // eslint-disable-line react-hooks/set-state-in-effect
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMoving(false), settleMs);
  }, [value, settleMs]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return moving;
}
