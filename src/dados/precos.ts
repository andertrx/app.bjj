import { useQuery } from '@tanstack/react-query';

import { reais } from './financeiro';
import { chamar } from './supabase';
import { mostrarData } from './validar';

export type Faixa = { de: number; valor: number };
export type AcademiaPreco = {
  id: string;
  nome: string;
  alunos: number;
  base: number;
  em_teste: boolean;
  teste_ate: string;
  valor: number;
  /** O que a administração confirmou já estar cobrando, fora do sistema. */
  conferido: number | null;
  combinado: { valor: number; ate: string | null; motivo: string | null } | null;
  subindo: number | null;
};
export type Precos = { dias_teste: number; faixas: Faixa[]; por_mes: number; pagando: number; em_teste: number; depois_do_teste: number; academias: AcademiaPreco[] };
export type MinhaAssinatura = { alunos: number; base: number; em_teste: boolean; teste_ate: string; valor: number; combinado: boolean; combinado_ate: string | null; demonstracao: boolean; faixas: Faixa[] };

export const usePrecos = () => useQuery({ queryKey: ['central', 'precos'], queryFn: () => chamar<Precos>('central_precos') });
export const useMinhaAssinatura = (academia: string, ligado: boolean) => useQuery({ queryKey: ['assinatura', academia], enabled: ligado, queryFn: () => chamar<MinhaAssinatura>('ver_assinatura', { p_academia: academia }) });

/** "Até 49 alunos", "50 a 99 alunos", "400 alunos ou mais". */
export function nomeFaixa(faixas: Faixa[], i: number): string {
  const { de } = faixas[i];
  const ate = faixas[i + 1] && faixas[i + 1].de - 1;
  if (ate === undefined) return de === 0 ? 'Qualquer quantidade' : `${de} alunos ou mais`;
  return de === 0 ? `Até ${ate} alunos` : `${de} a ${ate} alunos`;
}
export const faixaDe = (faixas: Faixa[], alunos: number) => faixas.findLastIndex((f) => f.de <= alunos);

/** O que falta fazer na cobrança, que é criada fora do sistema. Nulo: está tudo certo. */
export function pendencia(a: AcademiaPreco): string | null {
  if (a.em_teste || a.valor === (a.conferido ?? 0)) return null;
  if (!a.conferido) return `O teste acabou. Crie a cobrança de ${reais(a.valor)} por mês`;
  if (a.valor === 0) return `Agora é isenta. Encerre a cobrança de ${reais(a.conferido)}`;
  return `Mude a cobrança de ${reais(a.conferido)} para ${reais(a.valor)} por mês`;
}
export function situacaoPreco(a: AcademiaPreco): string {
  if (a.em_teste) return `Grátis até ${mostrarData(a.teste_ate)}. Depois, ${a.valor === 0 ? 'isenta' : `${reais(a.valor)} por mês`}`;
  return a.valor === 0 ? 'Isenta' : `${reais(a.valor)} por mês`;
}

/** Linhas da tabela como estão na tela, ainda em texto. */
export type LinhaFaixa = { de: string; valor: number };
export function conferirFaixas(linhas: LinhaFaixa[]): string | null {
  const f = linhas.map((l, i) => ({ de: i === 0 ? 0 : l.de === '' ? NaN : Number(l.de), valor: l.valor }));
  if (f.some((x) => !Number.isInteger(x.de))) return 'Informe a partir de quantos alunos cada faixa começa.';
  if (f.some((x, i) => i > 0 && x.de <= f[i - 1].de)) return 'Cada faixa precisa começar com mais alunos que a anterior.';
  if (f.some((x, i) => i > 0 && x.valor < f[i - 1].valor)) return 'Uma faixa com mais alunos não pode custar menos que a anterior.';
  return null;
}
