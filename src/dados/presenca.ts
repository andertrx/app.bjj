import { useQuery } from '@tanstack/react-query';

import type { SituacaoPresenca } from './chamada';
import { chamar } from './supabase';

export type EstadoCheckin = { estado: 'pode' | 'qr' | 'pendente' | 'confirmada' | 'bloqueado'; motivo: string | null; atrasado?: boolean; veio_do_aluno?: boolean };
export type Checkin = EstadoCheckin & { aula: string; turma: string; hora: string; aluno: string; nome: string };
export const useMeusCheckins = (academia: string, ligado = true) =>
  useQuery({ queryKey: ['checkins', academia], enabled: ligado, refetchInterval: 20_000, queryFn: () => chamar<Checkin[]>('meus_checkins', { p_academia: academia }) });
export const fazerCheckin = (aula: string, aluno: string, passe?: string) => chamar<EstadoCheckin>('fazer_checkin', { p_aula: aula, p_aluno: aluno, p_passe: passe ?? null });

/** Por pessoa: o que dá para fazer ou já foi feito. Se nada, a primeira aula e o motivo. */
export function checkinsDaVez(lista: Checkin[]): Checkin[] {
  const pessoas = [...new Set(lista.map((c) => c.aluno))];
  return pessoas.flatMap((p) => {
    const dela = lista.filter((c) => c.aluno === p);
    const uteis = dela.filter((c) => c.estado !== 'bloqueado');
    return uteis.length > 0 ? uteis : dela.slice(0, 1);
  });
}

export type AbrirCheckin = { academia: string; aula: string; turma: string; hora: string; passe: string; pessoas: (EstadoCheckin & { id: string; nome: string })[] };

export type Codigos = { agora: string; abre: string; situacao: 'aberto' | 'cedo' | 'encerrada' | 'terminou' | 'cancelada'; codigos: { de: string; codigo: string }[] };
export const useCodigos = (aula: string) =>
  useQuery({ queryKey: ['codigos', aula], refetchInterval: 60_000, queryFn: async () => ({ ...(await chamar<Codigos>('codigos_checkin', { p_aula: aula })), recebido: Date.now() }) });
/** O código válido neste instante, pelo relógio do servidor. */
export function codigoAgora(c: Codigos & { recebido: number }, agora: number): string | null {
  const t = new Date(c.agora).getTime() + (agora - c.recebido);
  const x = c.codigos.findLast((k) => new Date(k.de).getTime() <= t);
  return x && t < new Date(x.de).getTime() + 30_000 ? x.codigo : null;
}
/** Tira o código de dentro do link lido pela câmera. */
export const lerCodigo = (texto: string) => /\/checkin\/([0-9a-f-]{36}_\d{1,12}_[0-9a-f]{24})$/.exec(texto)?.[1] ?? null;

export type Presencas = {
  treinos: { aula: string; data: string; hora: string; turma: string; situacao: SituacaoPresenca; atrasado: boolean }[];
  total: number;
  semana: number;
  limite: number | null;
  /** Definido na ficha. Vale por cima do limite do plano. */
  limite_proprio: number | null;
  sequencia: number;
};
export const usePresencas = (aluno: string, mes: string) => useQuery({ queryKey: ['presencas', aluno, mes], queryFn: () => chamar<Presencas>('ver_presencas', { p_aluno: aluno, p_mes: mes }) });

export type AulaDoDia = { aula: string; turma: string; hora: string; encerrada: boolean; alunos: { id: string; nome: string; situacao: SituacaoPresenca; atrasado: boolean }[] };
export const usePresencasDoDia = (academia: string, data: string, ligado = true) =>
  useQuery({ queryKey: ['presencas-dia', academia, data], enabled: ligado, queryFn: () => chamar<AulaDoDia[]>('presencas_do_dia', { p_academia: academia, p_data: data }) });

export type RegrasPresenca = { abre_min: number; atraso_min: number; atraso_bloqueia: boolean; exige_qr: boolean; confirmacao: 'professor' | 'qr' | 'sempre' };
export const useRegrasPresenca = (academia: string) => useQuery({ queryKey: ['regras-presenca', academia], queryFn: () => chamar<RegrasPresenca>('ver_regras_presenca', { p_academia: academia }) });
