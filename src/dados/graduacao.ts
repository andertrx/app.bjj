import { useQuery } from '@tanstack/react-query';

import { comPeca } from './esportes';
import type { DesenhoFaixa } from '@/ui/Faixa';
import { chamar } from './supabase';
import { mostrarData } from './validar';

export type Nivel = DesenhoFaixa & { id: string };
export type Exigencia = { grau: number; aulas: number | null; meses: number | null; idade: number | null };
export type NivelEditavel = Nivel & { ativo: boolean; exigencias: Exigencia[]; vira: string[] };
export type Trilha = { id: string; nome: string; criterio: 'ano' | 'completa'; idade_min: number | null; idade_max: number | null; conferida_em: string | null; niveis: NivelEditavel[] };

type Proximo = { apto: boolean; livre: boolean; progresso: number | null; tem: { aulas?: number; idade: number } } & (
  | { tipo: 'grau' | 'faixa'; faixa: Nivel; grau: number; exige: Omit<Exigencia, 'grau'>; libera_em: string | null }
  | { tipo: 'trilha'; opcoes: Nivel[] }
);
type Informada = { informada: true; faixa: Nivel; grau: number; trilha: string; trilha_nome: string; desde: string; faixa_desde: string; proximo: Proximo | null };
export type SituacaoGraduacao = Informada | { informada: false; trilha: string | null };
export type AlunoGraduacao = { id: string; nome: string; foto: string | null; nascimento: string; pode: boolean; pode_informar: boolean } & SituacaoGraduacao;
export type Registro = { id: string; faixa: Nivel; grau: number; tipo: 'inicial' | 'promocao'; data: string; por: string | null; observacao: string | null; justificativa: string | null; codigo: string | null; anulada_em: string | null; anulada_motivo: string | null };
export type Jornada = SituacaoGraduacao & { pode: boolean; pode_informar: boolean; pode_anular: boolean; historico: Registro[] };
export type Certificado = { valido: boolean; nome: string; faixa: Nivel; grau: number; data: string; por: string | null; modalidade: string; academia: string; cidade: string; cor: string; logo: string | null };
export type PlanoAula = { plano: string | null; resumo: string | null; por: string | null; atualizado_em?: string; anterior: { data: string; resumo: string } | null };

export const useTrilhas = (academia: string) => useQuery({ queryKey: ['trilhas', academia], queryFn: () => chamar<Trilha[]>('ver_trilhas', { p_academia: academia }) });
export const useGraduacao = (academia: string, ligado = true) => useQuery({ queryKey: ['graduacao', academia], enabled: ligado, queryFn: () => chamar<AlunoGraduacao[]>('ver_graduacao', { p_academia: academia }) });
export const useJornada = (aluno: string) => useQuery({ queryKey: ['jornada', aluno], queryFn: () => chamar<Jornada>('ver_jornada', { p_aluno: aluno }) });
export const useCertificado = (codigo: string) => useQuery({ queryKey: ['certificado', codigo], queryFn: () => chamar<Certificado | null>('ver_certificado', { p_codigo: codigo }) });
export const usePlanoAula = (aula: string) => useQuery({ queryKey: ['plano-aula', aula], queryFn: () => chamar<PlanoAula>('ver_plano_aula', { p_aula: aula }) });

export type ItemGraduar = { aluno: string; nivel: string; grau: number; justificativa?: string };
export const registrarGraduacoes = (academia: string, itens: ItemGraduar[], data: string, observacao: string) =>
  chamar<{ aluno: string; codigo: string }[]>('registrar_graduacoes', { p_academia: academia, p_itens: itens, p_data: data, p_observacao: observacao });

/** "3º grau", "faixa azul" ou a passagem para outra trilha. */
export function nomeDoPasso(p: Proximo): string {
  if (p.tipo === 'trilha') return 'mudança de trilha';
  return p.tipo === 'faixa' ? comPeca(p.faixa.esporte, `faixa ${p.faixa.nome}`) : `${p.grau}º grau`;
}

/** O que ainda falta, em frases curtas. Vazio quando está apto ou quando nada é exigido. */
export function oQueFalta(p: Proximo, hoje: string): string[] {
  if (p.tipo === 'trilha' || p.apto || p.livre) return [];
  const aulas = Math.max(0, (p.exige.aulas ?? 0) - (p.tem.aulas ?? 0));
  return [
    ...(aulas > 0 ? [aulas === 1 ? 'Falta 1 aula' : `Faltam ${aulas} aulas`] : []),
    ...(p.libera_em && p.libera_em > hoje ? [`Tempo mínimo em ${mostrarData(p.libera_em)}`] : []),
    ...(p.exige.idade !== null && p.exige.idade !== undefined && p.tem.idade < p.exige.idade ? [`Idade mínima de ${p.exige.idade} anos`] : []),
  ];
}

export type Grupo = 'aptos' | 'perto' | 'todos' | 'sem';
const PERTO = 0.75;
export function noGrupo(a: AlunoGraduacao, g: Grupo): boolean {
  if (!a.informada) return g === 'sem';
  if (g === 'todos') return true;
  const p = a.proximo;
  if (!p || p.livre) return false;
  return g === 'aptos' ? p.apto : g === 'perto' && !p.apto && (p.progresso ?? 0) >= PERTO;
}

/** O passo escolhido é exatamente o próximo, e a pessoa cumpre o exigido. Senão, o servidor pede justificativa. */
export function dentroDoExigido(p: Proximo | null, nivel: string, grau: number): boolean {
  if (!p) return false;
  if (p.tipo === 'trilha') return grau === 0 && p.opcoes.some((o) => o.id === nivel);
  return (p.apto || p.livre) && p.faixa.id === nivel && p.grau === grau;
}
