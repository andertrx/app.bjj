import { useEffect, useState } from 'react';

import { useTema } from '@/tema/Tema';

// Entrada de gráfico e de número acontece uma vez por visita: em toda volta à tela, cansaria.
const vistas = new Set<string>();

/** Verdadeiro só na primeira vez que a peça aparece, e nunca para quem desliga as animações. */
export function useEstreia(chave: string): boolean {
  const { semMovimento } = useTema();
  const [primeira] = useState(() => !vistas.has(chave));
  useEffect(() => void vistas.add(chave), [chave]);
  return primeira && !semMovimento;
}

/** Troca só o número de um texto pronto, no mesmo formato: "R$ 1.234,56" no meio do caminho vira "R$ 617,28". */
export function parteDoValor(texto: string, parte: number): string {
  return texto.replace(/\d[\d.]*(,\d+)?/, (n, decimais?: string) => {
    const casas = decimais ? decimais.length - 1 : 0;
    const v = Number(n.replace(/\./g, '').replace(',', '.')) * parte;
    return (Math.round(v * 10 ** casas) / 10 ** casas).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  });
}

const DURACAO = 650;
/** O texto a mostrar agora. Depois da estreia, um valor novo só troca. */
export function useContagem(texto: string, contar: boolean): string {
  const [parte, setParte] = useState(contar ? 0 : 1);
  useEffect(() => {
    if (!contar) return;
    const inicio = Date.now();
    let quadro = 0;
    const andar = () => {
      const t = Math.min(1, (Date.now() - inicio) / DURACAO);
      setParte(1 - (1 - t) ** 4);
      if (t < 1) quadro = requestAnimationFrame(andar);
    };
    quadro = requestAnimationFrame(andar);
    // Com a aba escondida o navegador não desenha quadros: o valor certo aparece de qualquer jeito.
    const garantia = setTimeout(() => setParte(1), DURACAO + 250);
    return () => {
      cancelAnimationFrame(quadro);
      clearTimeout(garantia);
    };
  }, [contar]);
  return parte >= 1 ? texto : parteDoValor(texto, parte);
}
