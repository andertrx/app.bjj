import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { esquecerCopias } from './aparelho';
import { configurado, supabase } from './supabase';

type Sessao = { carregando: boolean; usuario: string | null };
const Contexto = createContext<Sessao>({ carregando: true, usuario: null });
export const useSessao = () => use(Contexto);

export function SessaoProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const [sessao, setSessao] = useState<Sessao>({ carregando: configurado, usuario: null });

  useEffect(() => {
    if (!configurado) return;
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      // Nada de uma conta pode aparecer na próxima.
      if (evento === 'SIGNED_OUT') {
        cache.clear();
        void esquecerCopias();
      }
      setSessao({ carregando: false, usuario: s?.user.id ?? null });
    });
    return () => data.subscription.unsubscribe();
  }, [cache]);

  return <Contexto value={sessao}>{children}</Contexto>;
}
