import { useEffect, useState } from 'react';

/** Devolve o valor só quando a pessoa para de digitar. */
export function useEspera<T>(valor: T, ms = 300): T {
  const [parado, setParado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setParado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return parado;
}
