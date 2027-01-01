import { createContext, use, type ReactNode } from 'react';

import type { AcademiaAcesso, Permissao } from './acesso';

const Contexto = createContext<AcademiaAcesso | null>(null);

export const AcademiaProvider = ({ academia, children }: { academia: AcademiaAcesso; children: ReactNode }) => <Contexto value={academia}>{children}</Contexto>;

export function useAcademia() {
  const academia = use(Contexto);
  if (!academia) throw new Error('useAcademia precisa estar dentro de uma academia');
  return { academia, pode: (p: Permissao) => academia.permissoes.includes(p), ehDono: academia.papeis.includes('dono') };
}
