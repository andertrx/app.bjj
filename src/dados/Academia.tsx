import { createContext, use, type ReactNode } from 'react';

import { daEquipe, daFamilia, type AcademiaAcesso, type Permissao } from './acesso';

const Contexto = createContext<AcademiaAcesso | null>(null);

export const AcademiaProvider = ({ academia, children }: { academia: AcademiaAcesso; children: ReactNode }) => <Contexto value={academia}>{children}</Contexto>;

export function useAcademia() {
  const academia = use(Contexto);
  if (!academia) throw new Error('useAcademia precisa estar dentro de uma academia');
  const ehProfessor = academia.papeis.includes('professor');
  // Professor sem a permissão geral recebe do servidor só os alunos das turmas dele.
  return { academia, pode: (p: Permissao) => academia.permissoes.includes(p), ehDono: academia.papeis.includes('dono'), ehProfessor, ehEquipe: daEquipe(academia.papeis), ehFamilia: daFamilia(academia.papeis), veAlunos: ehProfessor || academia.permissoes.includes('alunos.ver') };
}
