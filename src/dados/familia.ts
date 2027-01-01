import { useQuery } from '@tanstack/react-query';

import type { Privado, SituacaoAluno } from './alunos';
import type { Horario } from './horarios';
import { chamar } from './supabase';

export type SituacaoSaude = 'respondida' | 'pendente' | 'vencida';
export type Familiar = { id: string; nome: string; eu: boolean; nascimento: string; matricula: number; situacao: SituacaoAluno; foto: string | null; cuida: boolean; saude: SituacaoSaude };
export const useFamilia = (academia: string, ligado = true) => useQuery({ queryKey: ['familia', academia], enabled: ligado, queryFn: () => chamar<Familiar[]>('minha_familia', { p_academia: academia }) });

export type EstadoAula = 'fixo' | 'reserva' | 'espera' | 'reservar';
export const nomeEstado: Record<EstadoAula, string> = { fixo: 'Lugar fixo', reserva: 'Reservado', espera: 'Na espera', reservar: 'Ainda não reservou' };
export type MinhaAula = { aula_id: string; aluno_id: string; nome: string; estado: EstadoAula };
export const useMinhasAulas = (academia: string, de: string, dias: number, ligado = true) =>
  useQuery({ queryKey: ['minhas-aulas', academia, de, dias], enabled: ligado, queryFn: () => chamar<MinhaAula[]>('minhas_aulas', { p_academia: academia, p_de: de, p_dias: dias }) });
export const useLinkAberto = (academia: string, ligado = true) => useQuery({ queryKey: ['link-aberto', academia], enabled: ligado, queryFn: () => chamar<string | null>('link_aberto', { p_academia: academia }) });

export type TipoDocumento = 'identidade' | 'atestado' | 'autorizacao' | 'outro';
export type Documento = { id: string; tipo: TipoDocumento; nome: string; validade: string | null; criado_em: string; pode_apagar: boolean; pode_abrir: boolean };
export type Consentimento = { id: number; titulo: string; tipo: string; versao: string; por: string; aceito_em: string; revogado_em: string | null };
export type Acesso = 'ativo' | 'convidado' | 'sem';
export type MinhaFicha = {
  id: string;
  nome: string;
  nome_social: string | null;
  nascimento: string;
  menor: boolean;
  eu: boolean;
  matricula: number;
  situacao: SituacaoAluno;
  inicio: string;
  unidade: string;
  foto: string | null;
  cuida: boolean;
  privado: Privado | null;
  responsaveis: { nome: string; parentesco: string; financeiro: boolean }[];
  turmas: { id: string; nome: string; situacao: 'inscrito' | 'espera'; exige_reserva: boolean; horarios: Horario[] }[];
  saude: SituacaoSaude;
  documentos: Documento[];
  consentimentos: Consentimento[];
  acesso: Acesso;
  pode_ter_acesso: boolean;
  exclusao_pedida_em: string | null;
};
export const useMinhaFicha = (id: string) => useQuery({ queryKey: ['minha-ficha', id], queryFn: () => chamar<MinhaFicha>('ver_minha_ficha', { p_aluno: id }) });

export type FichaSaude = {
  situacao: SituacaoSaude;
  ficha: { perguntas: string[]; respostas: boolean[]; observacao: string | null; alerta: string | null; respondido_em: string; valido_ate: string } | null;
  /** Nulo para quem não pode ver a lista de leituras. */
  acessos: { id: number; o_que: 'questionario' | 'atestado' | 'exclusao'; criado_em: string; quem: string }[] | null;
};

export type Treinos = { id: string; nome: string; mes: number; ultimo: string | null };
export const useTreinos = (academia: string) => useQuery({ queryKey: ['treinos-familia', academia], queryFn: () => chamar<Treinos[]>('treinos_da_familia', { p_academia: academia }) });
export const frequencia = (t: Pick<Treinos, 'mes'>) => (t.mes === 0 ? 'Nenhum treino' : t.mes === 1 ? '1 treino' : `${t.mes} treinos`);
