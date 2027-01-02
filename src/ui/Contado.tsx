import type { ComponentProps } from 'react';

import { useContagem, useEstreia } from './estreia';
import { Texto } from './Texto';

/** Número principal de painel, que conta até o valor na primeira vez. Não use em cobrança, carrinho, recibo ou chamada. */
export function Contado({ chave, valor, ...resto }: Omit<ComponentProps<typeof Texto>, 'children'> & { chave: string; valor: string }) {
  const mostrado = useContagem(valor, useEstreia(`numero:${chave}`));
  return <Texto {...resto}>{mostrado}</Texto>;
}
