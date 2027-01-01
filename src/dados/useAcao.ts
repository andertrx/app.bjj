import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAviso } from '@/ui/Sobreposicao';
import { mensagemDoErro } from './erros';

/** Executa uma gravação: trava o botão, avisa o resultado e atualiza as telas. */
export function useAcao() {
  const avisar = useAviso();
  const cache = useQueryClient();
  const [executando, setExecutando] = useState(false);

  async function executar(fazer: () => Promise<unknown>, op: { sucesso?: string; desfazer?: () => Promise<unknown>; aoErro?: (m: string) => void; /** Consultas que deixam de existir com esta ação. */ esquecer?: string[] } = {}): Promise<boolean> {
    if (executando) return false;
    setExecutando(true);
    try {
      await fazer();
      await cache.invalidateQueries({ predicate: (q) => !op.esquecer?.includes(String(q.queryKey[0])) });
      const { desfazer } = op;
      if (op.sucesso) avisar({ texto: op.sucesso, desfazer: desfazer && (() => void executar(desfazer, { sucesso: 'Desfeito.' })) });
      return true;
    } catch (e) {
      const m = mensagemDoErro(e);
      if (op.aoErro) op.aoErro(m);
      else avisar({ texto: m, tom: 'perigo' });
      return false;
    } finally {
      setExecutando(false);
    }
  }
  return { executar, executando };
}
