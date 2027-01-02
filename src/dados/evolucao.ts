import { useQuery } from '@tanstack/react-query';

import type { Ponto } from '@/ui/Grafico';
import type { Semana } from './caixa';
import { chamar } from './supabase';
import { hojeIso, mostrarData, nomeDoMes, somarDias } from './validar';

export type MesDinheiro = { mes: string; entrou: number; saiu: number };
export type MesAlunos = { mes: string; entraram: number; sairam: number };
/** Cada parte vem vazia quando a pessoa não tem a permissão. */
export type Evolucao = { presencas: { de: string; total: number }[] | null; alunos: MesAlunos[] | null; dinheiro: MesDinheiro[] | null };
export type MesCentral = { mes: string; clientes: number; novas: number; alunos: number };

export const useEvolucao = (academia: string, ligado = true) => useQuery({ queryKey: ['evolucao', academia], enabled: ligado, queryFn: () => chamar<Evolucao>('ver_evolucao', { p_academia: academia }) });
export const useEvolucaoCentral = () => useQuery({ queryKey: ['central', 'evolucao'], queryFn: () => chamar<MesCentral[]>('central_evolucao') });

const mesCurto = (iso: string) => nomeDoMes(iso).slice(0, 3);
export const porMes = <T extends { mes: string }>(lista: T[], valores: (x: T) => number[]): Ponto[] => lista.map((x) => ({ rotulo: mesCurto(x.mes), nome: nomeDoMes(x.mes), valores: valores(x) }));
export const porSemana = (lista: { de: string; total: number }[]): Ponto[] =>
  lista.map((x) => ({ rotulo: mostrarData(x.de).slice(0, 5), nome: `Semana de ${mostrarData(x.de).slice(0, 5)} a ${mostrarData(somarDias(x.de, 6)).slice(0, 5)}`, valores: [x.total] }));

const dia = (d: string) => Number(d.slice(8));
export const semanasDoFluxo = (s: Semana[]): Ponto[] => s.map((x) => ({ rotulo: `${dia(x.de)} a ${dia(x.ate)}`, nome: `Dias ${dia(x.de)} a ${dia(x.ate)}`, valores: [x.entrou, x.saiu], previstos: [x.a_entrar, x.a_sair] }));
/** A semana de hoje, ou a última quando o mês já passou. */
export const semanaAtual = (s: Semana[], hoje = hojeIso()) => {
  const i = s.findIndex((x) => x.de <= hoje && hoje <= x.ate);
  return i < 0 ? s.length - 1 : i;
};
export const vazio = (p: Ponto[]) => p.every((x) => x.valores.every((v) => v === 0) && !x.previstos?.some((v) => v > 0));
