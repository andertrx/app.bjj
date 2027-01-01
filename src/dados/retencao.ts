import { useQuery } from '@tanstack/react-query';

import { chamar } from './supabase';
import { mostrarData, somarDias } from './validar';

export type Motivo = 'sem_treino' | 'queda';
export type Canal = 'whatsapp' | 'ligacao' | 'pessoalmente' | 'email';
export type Resultado = 'sem_resposta' | 'vai_voltar' | 'volta_depois' | 'vai_sair' | 'outro';
export type Contato = { id: string; canal: Canal; resultado: Resultado; observacao: string | null; retorno_em: string | null; em: string; por: string; meu: boolean };
export type Risco = { id: string; aluno: string; nome: string; foto: string | null; motivo: Motivo; inicio: string; ultimo: string | null; dias: number; recentes: number; antes: number; contato: Contato | null; falar: boolean };
export type Encerrado = { id: string; aluno: string; nome: string; foto: string | null; fim: 'voltou' | 'trancou' | 'saiu'; em: string; contatos: number };
export type Retencao = { dias_sem_treino: number; usa_presenca: boolean; abertos: Risco[]; encerrados: Encerrado[] };
export type PessoaContato = { id: string; nome: string; parentesco: string | null; telefone: string | null; mensagem: string };
export type Contatos = { nome: string; demonstracao: boolean; ve_telefone: boolean; risco: { motivo: Motivo; inicio: string } | null; pessoas: PessoaContato[]; contatos: Contato[] };
export type CodigoModelo = `${Motivo}_${'aluno' | 'responsavel'}`;
export type AjustesRetencao = { dias_sem_treino: number; avisa_queda: boolean; modelos: Record<CodigoModelo, string> };

export const useRetencao = (academia: string, ligado = true) => useQuery({ queryKey: ['retencao', academia], enabled: ligado, queryFn: () => chamar<Retencao>('ver_retencao', { p_academia: academia }) });
/** Nulo: aluno de outro professor. */
export const useContatos = (aluno: string) => useQuery({ queryKey: ['contatos', aluno], queryFn: () => chamar<Contatos | null>('ver_contatos', { p_aluno: aluno }) });
export const useAjustesRetencao = (academia: string, ligado: boolean) => useQuery({ queryKey: ['ajustes-retencao', academia], enabled: ligado, queryFn: () => chamar<AjustesRetencao>('ver_ajustes_retencao', { p_academia: academia }) });

export const nomeCanal: Record<Canal, string> = { whatsapp: 'WhatsApp', ligacao: 'Ligação', pessoalmente: 'Pessoalmente', email: 'E-mail' };
export const nomeResultado: Record<Resultado, string> = { vai_voltar: 'Vai voltar', volta_depois: 'Volta mais para frente', sem_resposta: 'Não respondeu', vai_sair: 'Vai sair', outro: 'Outro' };
export const nomeFim: Record<Encerrado['fim'], string> = { voltou: 'Voltou a treinar', trancou: 'Trancou a matrícula', saiu: 'Saiu da academia' };
export const nomeModelo: Record<CodigoModelo, string> = { sem_treino_aluno: 'Parou de treinar, para o aluno', sem_treino_responsavel: 'Parou de treinar, para o responsável', queda_aluno: 'Treinando menos, para o aluno', queda_responsavel: 'Treinando menos, para o responsável' };
export const RETORNOS = [3, 7, 15, 30];

const treinos = (n: number) => `${n} ${n === 1 ? 'treino' : 'treinos'}`;
export function explicarRisco(r: Pick<Risco, 'motivo' | 'dias' | 'ultimo' | 'recentes' | 'antes'>): string {
  if (r.motivo === 'queda') return `Caiu de ${r.antes} para ${r.recentes === 0 ? 'nenhum treino' : treinos(r.recentes)}`;
  return `${r.ultimo ? 'Sem treinar' : 'Ainda não treinou'} há ${r.dias} dias`;
}
export function situacaoContato(c: Contato | null): string {
  if (!c) return 'Ninguém falou ainda';
  // A data vem antes: em tela estreita, o fim da linha é cortado.
  return `${c.retorno_em ? `Falar em ${mostrarData(c.retorno_em).slice(0, 5)}. ` : ''}${nomeResultado[c.resultado]}`;
}
/** Troca {nome}, {aluno} e {academia}. O que não existe na lista fica à vista, para a pessoa corrigir. */
export const preencher = (texto: string, v: { nome: string; aluno: string; academia: string }) => texto.replace(/\{(nome|aluno|academia)\}/g, (_, k: keyof typeof v) => v[k]);
export const linkWhatsApp = (telefone: string, texto: string) => `https://wa.me/55${telefone}?text=${encodeURIComponent(texto)}`;
export const retornoEm = (hoje: string, dias: number | null) => (dias === null ? null : somarDias(hoje, dias));
