import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { comCopia } from './aparelho';
import type { EstadoAula } from './familia';
import type { Horario } from './horarios';
import { chamar } from './supabase';

export { resumoHorarios } from './horarios';

export type Turma = {
  id: string;
  nome: string;
  unidade_id: string;
  unidade: string;
  vagas: number;
  idade_min: number | null;
  idade_max: number | null;
  exige_reserva: boolean;
  ativa: boolean;
  minha: boolean;
  inscritos: number;
  espera: number;
  professores: string[];
  horarios: Horario[];
};
export type AlunoTurma = { id: string; nome: string; nascimento: string; situacao: 'inscrito' | 'espera'; desde: string };
/** `alunos` nulo: a pessoa não pode ver os nomes. */
export type TurmaCompleta = Turma & { professores_id: string[]; pode_inscrever: boolean; alunos: AlunoTurma[] | null };

export type Aula = {
  id: string;
  turma_id: string;
  turma: string;
  data: string;
  hora: string;
  duracao: number;
  unidade_id: string;
  unidade: string;
  situacao: 'agendada' | 'cancelada';
  motivo: string | null;
  vagas: number;
  exige_reserva: boolean;
  ocupadas: number;
  espera: number;
  substituta: boolean;
  professores: string[];
  minha: boolean;
  terminou: boolean;
  presentes: number;
  pendentes: number;
  chamada_encerrada: boolean;
  /** Esta pessoa pode fazer ou corrigir a chamada agora. */
  pode_chamar: boolean;
};
export type AlunoAula = { id: string; nome: string; nascimento: string | null; tipo: 'fixo' | 'reserva' | 'espera' };
export type AulaCompleta = Aula & {
  idade_min: number | null;
  idade_max: number | null;
  cancelada_por: 'pessoa' | 'feriado' | 'grade' | null;
  substituto_id: string | null;
  pode_reservar: boolean;
  pode_mudar: boolean;
  familia: { id: string; nome: string; estado: EstadoAula }[];
  /** Avisos de saúde autorizados, por aluno. */
  alertas: Record<string, string>;
  alunos: AlunoAula[] | null;
};

export const useTurmas = (academia: string) => useQuery({ queryKey: ['turmas', academia], queryFn: () => chamar<Turma[]>('listar_turmas', { p_academia: academia }) });
export const useTurma = (id: string) => useQuery({ queryKey: ['turma', id], queryFn: () => chamar<TurmaCompleta>('ver_turma', { p_turma: id }) });
export const useTurmasDoAluno = (aluno: string) =>
  useQuery({
    queryKey: ['turmas-aluno', aluno],
    queryFn: () => chamar<{ id: string; nome: string; unidade: string; situacao: 'inscrito' | 'espera'; desde: string; horarios: Horario[] }[]>('turmas_do_aluno', { p_aluno: aluno }),
  });
export const useAgenda = (academia: string, de: string, dias: number) =>
  useQuery({ queryKey: ['agenda', academia, de, dias], placeholderData: keepPreviousData, queryFn: () => comCopia(dias === 1 ? `agenda:${academia}:${de}` : null, () => chamar<{ hoje: string; aulas: Aula[] }>('ver_agenda', { p_academia: academia, p_de: de, p_dias: dias })) });
export const useAula = (id: string) => useQuery({ queryKey: ['aula', id], queryFn: () => chamar<AulaCompleta>('ver_aula', { p_aula: id }) });
export const useProfessores = (academia: string, ligado = true) =>
  useQuery({ queryKey: ['professores', academia], enabled: ligado, queryFn: () => chamar<{ id: string; nome: string }[]>('listar_professores', { p_academia: academia }) });
export const useFeriados = (academia: string, ligado = true) =>
  useQuery({ queryKey: ['feriados', academia], enabled: ligado, queryFn: () => chamar<{ id: string; data: string; nome: string; unidade: string | null }[]>('ver_feriados', { p_academia: academia }) });

export function fimDaAula(a: { hora: string; duracao: number }): string {
  const [h, m] = a.hora.split(':').map(Number);
  const t = h * 60 + m + a.duracao;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
export const faixaDeIdade = (t: { idade_min: number | null; idade_max: number | null }) =>
  t.idade_min !== null && t.idade_max !== null ? `${t.idade_min} a ${t.idade_max} anos` : t.idade_min !== null ? `A partir de ${t.idade_min} anos` : t.idade_max !== null ? `Até ${t.idade_max} anos` : null;
export const ocupacao = (a: { ocupadas: number; vagas: number; espera: number }) => `${a.ocupadas} de ${a.vagas} ${a.vagas === 1 ? 'vaga' : 'vagas'}${a.espera > 0 ? `, ${a.espera} na espera` : ''}`;
export const nomes = (l: string[]) => (l.length === 0 ? 'Sem professor' : l.join(', '));
/** Aviso depois que uma vaga abre. */
export const avisoDaFila = (base: string, chamados: string[]) => (chamados.length === 0 ? base : `${base} ${chamados.join(', ')} ${chamados.length === 1 ? 'saiu' : 'saíram'} da espera e ${chamados.length === 1 ? 'ganhou' : 'ganharam'} a vaga.`);
