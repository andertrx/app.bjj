import type { Esporte } from './esportes';
import { useQuery } from '@tanstack/react-query';

import type { Situacao } from './acesso';
import { chamar } from './supabase';

export type Cliente = {
  id: string;
  nome: string;
  cidade: string;
  telefone: string | null;
  cnpj: string | null;
  situacao: Situacao;
  demonstracao: boolean;
  criado_em: string;
  donos: { nome: string; email: string }[];
  unidades: number;
  equipe: number;
  alunos: number;
  pessoas: number;
  ativas: number;
  ultimo_acesso: string | null;
  esporte: Esporte;
};
export type ResumoCentral = { academias: number; novas: number; pessoas: number; ativas: number; hoje: number; alunos: number };
export type FiltroCentral = Situacao | 'parada';

export const useClientes = () => useQuery({ queryKey: ['central'], queryFn: () => chamar<Cliente[]>('central_academias') });
export const useResumoCentral = () => useQuery({ queryKey: ['central', 'resumo'], queryFn: () => chamar<ResumoCentral>('central_resumo') });

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DIA = 86_400_000;

/** Cliente ativo em que ninguém entrou nos últimos 30 dias. Academia recém-criada ainda não conta. */
export const parada = (c: Cliente, agora = Date.now()) => c.situacao === 'ativa' && c.ativas === 0 && agora - Date.parse(c.criado_em) > 30 * DIA;

export function filtrar(lista: Cliente[], busca: string, filtro: FiltroCentral | null, agora = Date.now()): Cliente[] {
  const b = semAcento(busca.trim());
  return lista.filter((c) => (!filtro || (filtro === 'parada' ? parada(c, agora) : c.situacao === filtro)) && semAcento([c.nome, c.cidade, ...c.donos.flatMap((d) => [d.nome, d.email])].join(' ')).includes(b));
}

/** "hoje", "ontem", "há 5 dias" ou a data. */
export function desde(iso: string | null, agora = new Date()): string {
  if (!iso) return 'ainda ninguém entrou';
  const inicio = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((inicio(agora) - inicio(new Date(iso))) / DIA);
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : dias <= 30 ? `há ${dias} dias` : `em ${new Date(iso).toLocaleDateString('pt-BR')}`;
}
