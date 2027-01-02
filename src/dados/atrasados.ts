import { useQuery } from '@tanstack/react-query';

import { reais, type ResumoCobranca } from './financeiro';
import { nomeCanal, type Canal } from './retencao';
import { chamar } from './supabase';
import { mostrarData } from './validar';

export type ResultadoCobranca = 'prometeu' | 'negociar' | 'ja_pagou' | 'sem_resposta' | 'outro';
export type ContatoCobranca = { id: string; canal: Canal; resultado: ResultadoCobranca; ate: string; observacao: string | null; em: string; por: string; meu: boolean };
export type Devedor = { id: string; nome: string; foto: string | null; quantas: number; total: number; venceu: string; dias: number; alunos: string[]; contato: ContatoCobranca | null; falar: boolean; quebrou: boolean };
export type Atrasados = { total: number; prometido: number; recuperado: number; devedores: Devedor[] };
export type FichaDevedor = {
  nome: string; demonstracao: boolean; ve_telefone: boolean; telefone: string | null; total: number; venceu: string | null; combinado: string | null; mensagem: string;
  pix: { chave: string; nome: string | null } | null; cobrancas: ResumoCobranca[]; contatos: ContatoCobranca[];
};
export type MensagensCobranca = { cobranca: string; cobranca_promessa: string };
export type Atestado = { aluno: string; nome: string; foto: string | null; validade: string; dias: number };

export const useAtrasados = (academia: string, ligado = true) => useQuery({ queryKey: ['atrasados', academia], enabled: ligado, queryFn: () => chamar<Atrasados>('ver_atrasados', { p_academia: academia }) });
export const useDevedor = (pagador: string) => useQuery({ queryKey: ['devedor', pagador], queryFn: () => chamar<FichaDevedor>('ver_devedor', { p_pagador: pagador }) });
export const useMensagensCobranca = (academia: string, ligado: boolean) => useQuery({ queryKey: ['mensagens-cobranca', academia], enabled: ligado, queryFn: () => chamar<MensagensCobranca>('ver_mensagens_cobranca', { p_academia: academia }) });
export const useAtestados = (academia: string, ligado = true) => useQuery({ queryKey: ['atestados', academia], enabled: ligado, queryFn: () => chamar<Atestado[]>('ver_atestados', { p_academia: academia }) });

export const nomeResultadoCobranca: Record<ResultadoCobranca, string> = { prometeu: 'Prometeu pagar', negociar: 'Quer negociar', ja_pagou: 'Diz que já pagou', sem_resposta: 'Não respondeu', outro: 'Outro' };

const diaMes = (iso: string) => mostrarData(iso).slice(0, 5);
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export function explicarDivida(d: Pick<Devedor, 'quantas' | 'dias' | 'alunos'>): string {
  return `${d.quantas === 1 ? '1 cobrança' : `${d.quantas} cobranças`}, há ${dias(d.dias)}${d.alunos.length > 0 ? `. ${d.alunos.join(', ')}` : ''}`;
}
export function situacaoCobranca(d: Pick<Devedor, 'contato' | 'quebrou'>): string {
  const c = d.contato;
  if (!c) return 'Ninguém falou ainda';
  if (c.resultado === 'prometeu') return d.quebrou ? `Prometeu para ${diaMes(c.ate)} e não pagou` : `Prometeu pagar em ${diaMes(c.ate)}`;
  return `Falar em ${diaMes(c.ate)}. ${nomeResultadoCobranca[c.resultado]}`;
}
export function linhaContato(c: ContatoCobranca): string {
  return `${nomeCanal[c.canal]}: ${nomeResultadoCobranca[c.resultado].toLowerCase()}${c.resultado === 'prometeu' ? ` em ${mostrarData(c.ate)}` : ''}`;
}
export function situacaoAtestado(a: Pick<Atestado, 'dias' | 'validade'>): string {
  if (a.dias < 0) return `Venceu em ${mostrarData(a.validade)}`;
  return a.dias === 0 ? 'Vence hoje' : `Vence em ${mostrarData(a.validade)}, daqui a ${dias(a.dias)}`;
}

/** Troca cada {palavra} conhecida. A que não existe fica à vista, para a pessoa corrigir. */
export function montarMensagem(f: FichaDevedor, academia: string): string {
  const v: Record<string, string | null> = { nome: f.nome.split(' ')[0], academia, valor: reais(f.total), vencimento: f.venceu && mostrarData(f.venceu), combinado: f.combinado && mostrarData(f.combinado) };
  const texto = f.mensagem.replace(/\{(nome|academia|valor|vencimento|combinado)\}/g, (tudo, k: string) => v[k] ?? tudo);
  return f.pix ? `${texto}\n\nChave Pix: ${f.pix.chave}${f.pix.nome ? ` (${f.pix.nome})` : ''}` : texto;
}
