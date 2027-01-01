import { useQuery } from '@tanstack/react-query';

import type { Horario } from './horarios';
import { chamar, supabase } from './supabase';

export type TurmaAberta = { id: string; nome: string; unidade_id: string; idade_min: number | null; idade_max: number | null; horarios: Horario[] };
export type PaginaMatricula = {
  academia_id: string;
  academia: string;
  cidade: string;
  cor: string;
  logo: string | null;
  unidades: { id: string; nome: string; endereco: string | null }[];
  turmas: TurmaAberta[];
  /** Nome, quando a conta já tem cadastro de adulto na academia. */
  ja_sou: string | null;
  ja_aluno: boolean;
};
export const useMatricula = (codigo: string, usuario: string | null) => useQuery({ queryKey: ['matricula', codigo, usuario], queryFn: () => chamar<PaginaMatricula | null>('ver_matricula', { p_codigo: codigo }) });

export const useLinkMatricula = (academia: string, ligado: boolean) =>
  useQuery({ queryKey: ['link-matricula', academia], enabled: ligado, queryFn: () => chamar<{ codigo: string; aberta: boolean }>('link_matricula', { p_academia: academia }) });

export type PedidoLista = { id: string; nome: string; nascimento: string; proprio: boolean; enviado_por: string; unidade: string; turma: string | null; criado_em: string };
export const usePedidos = (academia: string, ligado: boolean) => useQuery({ queryKey: ['pedidos', academia], enabled: ligado, queryFn: () => chamar<PedidoLista[]>('listar_pedidos', { p_academia: academia }) });

type Contato = Partial<Record<'nome' | 'nome_social' | 'nascimento' | 'cpf' | 'telefone' | 'email' | 'endereco' | 'emergencia_nome' | 'emergencia_telefone' | 'parentesco', string>>;
export type Pedido = {
  id: string;
  proprio: boolean;
  aluno: Contato & { nome: string; nascimento: string };
  responsavel: Contato | null;
  criado_em: string;
  conta: { nome: string; email: string };
  unidade_id: string;
  unidade: string;
  turma_id: string | null;
  turma: { id: string; nome: string; vagas: number; inscritos: number; exige_reserva: boolean; idade_min: number | null; idade_max: number | null; horarios: Horario[] } | null;
  respondeu_saude: boolean;
  responsavel_existente: { nome: string; dependentes: string[] } | null;
  parecidos: { id: string; nome: string; nascimento: string; matricula: number }[];
};
export const usePedido = (id: string) => useQuery({ queryKey: ['pedido', id], queryFn: () => chamar<Pedido | null>('ver_pedido', { p_pedido: id }) });

export type Pendencias = { matriculas: number; exclusoes: { id: string; nome: string; pedido_em: string }[] };
export const usePendencias = (academia: string, ligado = true) => useQuery({ queryKey: ['pendencias', academia], enabled: ligado, queryFn: () => chamar<Pendencias>('pendencias', { p_academia: academia }) });

export const useQuestionario = () =>
  useQuery({
    queryKey: ['questionario'],
    staleTime: 3_600_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('questionarios_saude').select('perguntas').eq('vigente', true).single();
      if (error) throw error;
      return data.perguntas as string[];
    },
  });

/** Cabe na turma pela idade? */
export const cabeNaIdade = (t: { idade_min: number | null; idade_max: number | null }, anos: number) => anos >= (t.idade_min ?? 0) && anos <= (t.idade_max ?? 200);
