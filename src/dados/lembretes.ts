import { useQuery } from '@tanstack/react-query';

import { chamar } from './supabase';

export type Canal = 'email' | 'push';
export type Grupo = 'comunicados' | 'aulas' | 'graduacao' | 'pagamentos' | 'interessados';
export type Aparelho = { id: string; nome: string; plataforma: 'ios' | 'android'; visto_em: string };
export type Preferencias = { email: boolean; push: boolean; endereco: string; grupos: { grupo: Grupo; email: boolean; push: boolean }[]; aparelhos: Aparelho[] };
export const nomeGrupo: Record<Grupo, { titulo: string; detalhe: string }> = {
  comunicados: { titulo: 'Comunicados e eventos', detalhe: 'Recados da academia, eventos e mudanças de data' },
  aulas: { titulo: 'Aulas', detalhe: 'Cancelamento, vaga aberta e lembrete de aula reservada' },
  graduacao: { titulo: 'Graduação', detalhe: 'Cada graduação nova' },
  pagamentos: { titulo: 'Pagamentos e loja', detalhe: 'Vencimentos, confirmações e pedidos' },
  interessados: { titulo: 'Pedidos de aula experimental', detalhe: 'Quando alguém preenche o formulário da academia' },
};
export const usePreferencias = () => useQuery({ queryKey: ['preferencias'], queryFn: () => chamar<Preferencias>('ver_preferencias') });

export type TipoLembrete = 'vence' | 'venceu' | 'atrasada' | 'aula';
export type Regra = { ligado: boolean; quando: number; texto: string };
export type Lembretes = {
  email: boolean;
  push: boolean;
  demonstracao: boolean;
  regras: Record<TipoLembrete, Regra>;
  das: number;
  ate: number;
  envios: { email: number; push: number; fila: number; falhas: number };
  falhas: { id: number; nome: string; canal: Canal; erro: string | null; em: string }[];
};
export const useLembretes = (academia: string, ligado: boolean) => useQuery({ queryKey: ['lembretes', academia], enabled: ligado, queryFn: () => chamar<Lembretes>('ver_lembretes', { p_academia: academia }) });

export const tipos: { tipo: TipoLembrete; titulo: string; detalhe: string; opcoes: number[]; variaveis: string }[] = [
  { tipo: 'vence', titulo: 'Antes de vencer', detalhe: 'Para quem paga. Não sai para quem usa cartão automático', opcoes: [1, 2, 3, 5, 7], variaveis: '{nome}, {valor} e {vencimento}' },
  { tipo: 'venceu', titulo: 'Logo depois de vencer', detalhe: 'Não sai se houver comprovante em análise', opcoes: [1, 2, 3, 5], variaveis: '{nome}, {valor} e {vencimento}' },
  { tipo: 'atrasada', titulo: 'Se continuar em aberto', detalhe: 'Um segundo lembrete, uma única vez', opcoes: [5, 7, 10, 15, 30], variaveis: '{nome}, {valor} e {vencimento}' },
  { tipo: 'aula', titulo: 'Aula reservada', detalhe: 'Para o aluno ou o responsável, nas turmas com reserva', opcoes: [1, 2, 3, 6, 12], variaveis: '{nome}, {turma} e {quando}' },
];
export const mostrarPrazo = (tipo: TipoLembrete, n: number) => `${n} ${tipo === 'aula' ? (n === 1 ? 'hora' : 'horas') : n === 1 ? 'dia' : 'dias'} ${tipo === 'vence' || tipo === 'aula' ? 'antes' : 'depois'}`;
/** As opções da tela e, se for outro, o valor que já estava guardado. */
export const comAtual = (opcoes: number[], atual: number) => [...new Set([...opcoes, atual])].sort((a, b) => a - b);
export function conferirLembretes(l: Pick<Lembretes, 'regras'>): string | null {
  const curto = tipos.find(({ tipo }) => {
    const n = l.regras[tipo].texto.trim().length;
    return n > 0 && n < 10;
  });
  if (curto) return `${curto.titulo}: escreva ao menos 10 letras. Para voltar ao texto original, deixe vazio.`;
  return l.regras.venceu.ligado && l.regras.atrasada.ligado && l.regras.atrasada.quando <= l.regras.venceu.quando ? 'O segundo lembrete precisa sair depois do primeiro.' : null;
}
export function resumirEnvios(e: Lembretes['envios']): string {
  const partes = [`${e.email} ${e.email === 1 ? 'e-mail' : 'e-mails'}`, `${e.push} ${e.push === 1 ? 'notificação' : 'notificações'}`];
  return `${partes.join(' e ')} em 30 dias${e.fila > 0 ? `. ${e.fila} na fila` : ''}${e.falhas > 0 ? `. ${e.falhas} sem sucesso` : ''}`;
}
