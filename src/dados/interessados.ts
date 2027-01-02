import { useQuery } from '@tanstack/react-query';

import type { PaginaMatricula } from './matricula';
import { chamar } from './supabase';
import { mostrarData } from './validar';

export type Origem = 'indicacao' | 'instagram' | 'google' | 'passou' | 'evento' | 'outro';
export type MotivoFim = 'preco' | 'horario' | 'distancia' | 'outra_academia' | 'sem_resposta' | 'outro';
export type CodigoMensagem = 'interessado' | 'experimental_lembrete' | 'experimental_depois' | 'experimental_faltou';
export type Mensagens = Record<CodigoMensagem, string>;
export type Interessado = {
  id: string; nome: string; telefone: string; origem: Origem; observacao: string | null; experimental_em: string | null; experimental_hora: string | null; veio: boolean | null;
  falar_em: string | null; contatado_em: string | null; criado_em: string; hoje: boolean; falar: boolean;
  turma_id: string | null; turma: string | null;
  /** A aula escolhida foi cancelada ou saiu da grade. */
  mudou: boolean;
};
export type InteressadoEncerrado = { id: string; nome: string; fim: 'aluno' | 'desistiu'; motivo: MotivoFim | null; aluno: string | null; em: string };
export type LinhaOrigem = { origem: Origem; total: number; vieram: number; alunos: number };
export type Interessados = { demonstracao: boolean; mensagens: Mensagens; abertos: Interessado[]; encerrados: InteressadoEncerrado[]; origens: LinhaOrigem[] };

export const useInteressados = (academia: string, ligado = true) => useQuery({ queryKey: ['interessados', academia], enabled: ligado, queryFn: () => chamar<Interessados>('ver_interessados', { p_academia: academia }) });
export const useMensagensInteressados = (academia: string, ligado: boolean) => useQuery({ queryKey: ['mensagens-interessados', academia], enabled: ligado, queryFn: () => chamar<Mensagens>('ver_mensagens_interessados', { p_academia: academia }) });

/** O formulário público, sem login. Nulo: fechado ou link trocado. */
export type PaginaExperimental = Pick<PaginaMatricula, 'academia' | 'cidade' | 'cor' | 'logo' | 'unidades' | 'turmas'>;
export const useExperimental = (codigo: string) => useQuery({ queryKey: ['experimental', codigo], queryFn: () => chamar<PaginaExperimental | null>('ver_experimental', { p_codigo: codigo }) });
export const useLinkExperimental = (academia: string, ligado: boolean) =>
  useQuery({ queryKey: ['link-experimental', academia], enabled: ligado, queryFn: () => chamar<{ codigo: string; aberta: boolean }>('link_experimental', { p_academia: academia }) });

export const nomeOrigem: Record<Origem, string> = { indicacao: 'Indicação', instagram: 'Instagram', google: 'Google', passou: 'Passou na frente', evento: 'Evento', outro: 'Outro' };
export const nomeMotivo: Record<MotivoFim, string> = { preco: 'Preço', horario: 'Horário', distancia: 'Distância', outra_academia: 'Foi para outra academia', sem_resposta: 'Parou de responder', outro: 'Outro' };
export const nomeMensagem: Record<CodigoMensagem, string> = { interessado: 'Primeiro contato', experimental_lembrete: 'Lembrete da aula experimental', experimental_depois: 'Depois da aula experimental', experimental_faltou: 'Faltou na aula experimental' };

const diaMes = (iso: string) => mostrarData(iso).slice(0, 5);
type Aula = Pick<Interessado, 'experimental_em' | 'experimental_hora' | 'hoje'>;
export const quandoAula = (i: Aula) => (i.experimental_em ? `${i.hoje ? 'hoje' : `dia ${diaMes(i.experimental_em)}`}${i.experimental_hora ? ` às ${i.experimental_hora}` : ''}` : '');

/** O dia da aula já chegou e ninguém disse se a pessoa veio. */
export const faltaResposta = (i: Pick<Interessado, 'experimental_em' | 'veio' | 'mudou'>, hoje: string) => !i.mudou && i.experimental_em !== null && i.veio === null && i.experimental_em <= hoje;

export function situacaoInteressado(i: Interessado, hoje: string): string {
  const turma = i.turma ? `, ${i.turma}` : '';
  if (i.mudou) return `A aula ${quandoAula(i)}${turma} saiu da agenda. Remarque.`;
  if (i.hoje) return `Experimental ${quandoAula(i)}${turma}`;
  if (faltaResposta(i, hoje)) return `Experimental foi ${quandoAula(i)}. Veio?`;
  if (i.experimental_em && i.veio === null) return `Experimental ${quandoAula(i)}${turma}`;
  const aula = i.veio === null ? '' : i.veio ? 'Fez a experimental' : 'Faltou na experimental';
  if (i.falar_em && !i.falar) return `Falar em ${diaMes(i.falar_em)}${aula && `. ${aula}`}`;
  return aula || (i.contatado_em ? 'Hora de falar de novo' : 'Ninguém falou ainda');
}

export function qualMensagem(i: Pick<Interessado, 'experimental_em' | 'veio'>): CodigoMensagem {
  if (!i.experimental_em) return 'interessado';
  return i.veio === null ? 'experimental_lembrete' : i.veio ? 'experimental_depois' : 'experimental_faltou';
}
export function montarConvite(i: Interessado, mensagens: Mensagens, academia: string): string {
  if (i.mudou) return `Oi, ${i.nome.split(' ')[0]}! Aqui é da ${academia}. A aula experimental ${quandoAula(i)} não vai mais acontecer nesse horário. Posso marcar outro dia para você?`;
  const v: Record<string, string> = { nome: i.nome.split(' ')[0], academia, quando: quandoAula(i) };
  return mensagens[qualMensagem(i)].replace(/\{(nome|academia|quando)\}/g, (tudo, k: string) => v[k] || tudo);
}
export const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
export const explicarOrigem = (o: LinhaOrigem) => `${pessoas(o.total)}. ${o.vieram} ${o.vieram === 1 ? 'fez' : 'fizeram'} a experimental, ${o.alunos} ${o.alunos === 1 ? 'virou aluno' : 'viraram alunos'}`;
