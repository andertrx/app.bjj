import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import type { Acesso, Consentimento, Documento, SituacaoSaude } from './familia';
import type { Nivel } from './graduacao';
import { chamar } from './supabase';

export type SituacaoAluno = 'ativo' | 'trancado' | 'inativo';
export type AlunoLista = { id: string; matricula: number; situacao: SituacaoAluno; nome: string; nascimento: string; unidade: string; faixa: (Nivel & { grau: number }) | null };
export type Contagem = Record<SituacaoAluno, number>;
export type Privado = {
  cpf: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  emergencia_nome: string | null;
  emergencia_telefone: string | null;
};
export type Responsavel = { id: string; nome: string; parentesco: string; financeiro: boolean; privado: Privado | null };
export type Aluno = {
  id: string;
  matricula: number;
  situacao: SituacaoAluno;
  inicio: string;
  unidade_id: string;
  unidade: string;
  nome: string;
  nome_social: string | null;
  nascimento: string;
  menor: boolean;
  /** Nulo quando a pessoa não pode ver contato e documentos. */
  privado: Privado | null;
  responsaveis: Responsavel[];
  dependentes: { id: string; nome: string }[];
  situacoes: { id: number; situacao: SituacaoAluno; motivo: string | null; criado_em: string; por: string }[];
  foto: string | null;
  alerta: string | null;
  saude: SituacaoSaude;
  ve_saude: boolean;
  /** Nulo quando a pessoa não pode ver documentos. */
  documentos: Documento[] | null;
  consentimentos: Consentimento[];
  /** Situação do login do aluno e de cada responsável. */
  acessos: Record<string, Acesso>;
  exclusao_pedida_em: string | null;
  observacoes: { id: string; texto: string; criado_em: string; autor: string; pode_apagar: boolean }[];
};

export const nomeSituacao: Record<SituacaoAluno, string> = { ativo: 'Ativo', trancado: 'Trancado', inativo: 'Inativo' };

const PAGINA = 50;
type Filtros = { busca?: string; situacao?: SituacaoAluno | null; unidade?: string | null };

export function useAlunos(academia: string, { busca = '', situacao = null, unidade = null }: Filtros, ligado = true) {
  return useInfiniteQuery({
    queryKey: ['alunos', academia, busca, situacao, unidade],
    enabled: ligado,
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) =>
      chamar<{ contagem: Contagem; alunos: AlunoLista[] }>('listar_alunos', { p_academia: academia, p_busca: busca, p_situacao: situacao, p_unidade: unidade, p_pular: pageParam }),
    getNextPageParam: (ultima, todas) => (ultima.alunos.length === PAGINA ? todas.length * PAGINA : undefined),
  });
}

export function useAluno(id: string) {
  return useQuery({ queryKey: ['aluno', id], queryFn: () => chamar<Aluno>('ver_aluno', { p_aluno: id }) });
}

export function useBuscaResponsavel(academia: string, busca: string) {
  return useQuery({
    queryKey: ['busca-responsavel', academia, busca],
    enabled: busca.trim().length >= 2,
    placeholderData: keepPreviousData,
    queryFn: () => chamar<{ id: string; nome: string; detalhe: string }[]>('buscar_responsaveis', { p_academia: academia, p_busca: busca }),
  });
}
