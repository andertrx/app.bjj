import { useQuery } from '@tanstack/react-query';

import { DIAS } from './horarios';
import { contar } from './loja';
import { chamar } from './supabase';
import { diaDaSemana, horaValida, lerData, mostrarData } from './validar';

export type TipoEvento = 'seminario' | 'competicao' | 'encontro';
export type Colocacao = 'ouro' | 'prata' | 'bronze' | 'participou';
export type Resultado = { id: string; categoria: string; colocacao: Colocacao };
type Pagamento = 'aberta' | 'paga' | 'cancelada' | 'estornada' | 'estornada_parcial' | 'contestada';
export type Inscricao = { id: string; aluno_id: string; nome: string; cobranca: string | null; pagamento: Pagamento | null; vencimento: string | null; comprovante?: boolean; presente: boolean | null; resultados: Resultado[] };
export type Evento = {
  id: string; tipo: TipoEvento; titulo: string; descricao: string | null; local: string; link: string | null;
  /** No fuso da academia: 2027-03-12 09:00 */
  comeca: string; termina: string | null; comecou: boolean; acabou: boolean;
  inscricoes_ate: string | null; vagas: number | null; inscritos: number; preco: number; idade_min: number | null; idade_max: number | null;
  publicado: boolean; cancelado: boolean; motivo: string | null; minhas: Inscricao[];
};
export type EventoCompleto = Evento & { pessoas: { id: string; nome: string; impede: string | null }[]; /** Só para quem cuida de eventos. */ lista: Inscricao[] | null };
export type Candidato = { id: string; nome: string; matricula: number; na_idade: boolean; pagadores: { id: string; nome: string }[] };
export type Competicao = { id: string; titulo: string; data: string; resultados: Resultado[] };

export const useEventos = (academia: string, ligado = true) => useQuery({ queryKey: ['eventos', academia], enabled: ligado, queryFn: () => chamar<Evento[]>('ver_eventos', { p_academia: academia }) });
export const useEvento = (id: string) => useQuery({ queryKey: ['evento', id], queryFn: () => chamar<EventoCompleto>('ver_evento', { p_evento: id }) });
export const useCandidatos = (evento: string, busca: string) => useQuery({ queryKey: ['candidatos-evento', evento, busca], queryFn: () => chamar<Candidato[]>('buscar_para_evento', { p_evento: evento, p_busca: busca }) });
export const useCompeticoes = (aluno: string) => useQuery({ queryKey: ['competicoes', aluno], queryFn: () => chamar<Competicao[]>('ver_competicoes', { p_aluno: aluno }) });

export const nomeTipo: Record<TipoEvento, string> = { seminario: 'Seminário', competicao: 'Competição', encontro: 'Encontro' };
export const nomeColocacao: Record<Colocacao, string> = { ouro: 'Ouro', prata: 'Prata', bronze: 'Bronze', participou: 'Participou' };

/** "Sábado, 12/03/2027, das 09:00 às 12:00" */
export function quandoEvento(e: Pick<Evento, 'comeca' | 'termina'>): string {
  const [dia, hora] = e.comeca.split(' ');
  const inicio = `${DIAS[diaDaSemana(dia)]}, ${mostrarData(dia)}`;
  if (!e.termina) return `${inicio}, às ${hora}`;
  const [diaFim, horaFim] = e.termina.split(' ');
  return diaFim === dia ? `${inicio}, das ${hora} às ${horaFim}` : `${inicio}, às ${hora}, até ${mostrarData(diaFim)}, às ${horaFim}`;
}
export function idadesDoEvento(e: Pick<Evento, 'idade_min' | 'idade_max'>): string {
  if (e.idade_min && e.idade_max) return `De ${e.idade_min} a ${e.idade_max} anos`;
  if (e.idade_min) return `A partir de ${contar(e.idade_min, 'ano', 'anos')}`;
  return e.idade_max ? `Até ${contar(e.idade_max, 'ano', 'anos')}` : 'Todas as idades';
}
export function vagasDoEvento(e: Pick<Evento, 'vagas' | 'inscritos'>): string {
  if (e.vagas === null) return 'Sem limite de vagas';
  const livres = e.vagas - e.inscritos;
  return livres <= 0 ? 'Vagas esgotadas' : livres === 1 ? 'Resta 1 vaga' : `Restam ${livres} vagas`;
}
/** Pagamento confirmado, mesmo que parte já tenha sido devolvida. */
export const pago = (i: Pick<Inscricao, 'pagamento'>) => i.pagamento === 'paga' || i.pagamento === 'estornada_parcial' || i.pagamento === 'contestada';
export function situacaoInscricao(i: Inscricao): string {
  if (i.comprovante) return 'Comprovante em análise';
  if (i.pagamento === 'aberta') return `A pagar até ${mostrarData(i.vencimento!)}`;
  if (i.pagamento === 'estornada') return 'Pagamento devolvido';
  return pago(i) ? 'Pago' : 'Inscrição confirmada';
}
export const mostrarResultados = (r: Resultado[]) => r.map((x) => `${nomeColocacao[x.colocacao]} em ${x.categoria}`).join('. ');
/** "2 ouros, 1 bronze". Vazio quando ninguém subiu ao pódio. */
export function quadroDeMedalhas(listas: Pick<Inscricao, 'resultados'>[]): string {
  const todos = listas.flatMap((l) => l.resultados);
  const quantos = (c: Colocacao) => todos.filter((r) => r.colocacao === c).length;
  return ([['ouro', 'ouros'], ['prata', 'pratas'], ['bronze', 'bronzes']] as [Colocacao, string][]).flatMap(([um, varios]) => (quantos(um) ? [contar(quantos(um), um, varios)] : [])).join(', ');
}
export const separarEventos = (lista: Evento[]) => ({
  rascunhos: lista.filter((e) => !e.publicado),
  proximos: lista.filter((e) => e.publicado && !e.acabou),
  anteriores: lista.filter((e) => e.publicado && e.acabou).reverse(),
});

export type Rascunho = { tipo: TipoEvento; titulo: string; descricao: string; local: string; link: string; dia: string; hora: string; diaFim: string; horaFim: string; ate: string; vagas: string; preco: number; idadeMin: string; idadeMax: string; publicado: boolean };
/** O que impede de salvar, ou nada. `antes`: começo já gravado, que pode estar no passado. */
export function conferirEvento(r: Rascunho, agora: string, antes?: string): string | null {
  const dia = lerData(r.dia);
  if (r.titulo.trim().length < 2) return 'Dê um nome ao evento.';
  if (!dia) return 'Confira o dia.';
  if (!horaValida(r.hora)) return 'Confira a hora.';
  const comeca = `${dia} ${r.hora}`;
  if (r.publicado && comeca <= agora && comeca !== antes) return 'Escolha um dia e uma hora que ainda não passaram.';
  if (r.diaFim && !lerData(r.diaFim)) return 'Confira o dia em que termina.';
  if (r.diaFim && !r.horaFim) return 'Informe a hora em que termina.';
  if (r.horaFim && !horaValida(r.horaFim)) return 'Confira a hora em que termina.';
  if (r.horaFim && `${lerData(r.diaFim) ?? dia} ${r.horaFim}` <= comeca) return 'O fim precisa ser depois do começo.';
  if (r.local.trim().length < 2) return 'Informe o local.';
  if (r.link.trim() && !/^(https?:\/\/)?[^\s"<>/]+\.[^\s"<>]{2,}$/i.test(r.link.trim())) return 'Confira o link do organizador.';
  const ate = r.ate ? lerData(r.ate) : null;
  if (r.ate && !ate) return 'Confira o último dia de inscrição.';
  if (ate && ate > dia) return 'O prazo de inscrição vai até o dia do evento.';
  if (r.vagas !== '' && !(Number(r.vagas) >= 1 && Number(r.vagas) <= 5000)) return 'Confira as vagas.';
  if (r.preco > 0 && r.preco < 100) return 'O preço começa em R$ 1,00.';
  if (r.preco > 1000000) return 'O preço vai até R$ 10.000,00.';
  const [de, a] = [r.idadeMin, r.idadeMax].map((x) => (x === '' ? null : Number(x)));
  if ([de, a].some((x) => x !== null && !(x >= 1 && x <= 99)) || (de !== null && a !== null && a < de)) return 'Confira as idades.';
  return null;
}
export function paraSalvar(r: Rascunho, avisar: boolean) {
  const dia = lerData(r.dia)!;
  const link = r.link.trim();
  return {
    tipo: r.tipo, titulo: r.titulo, descricao: r.descricao, local: r.local, link: link ? `https://${link.replace(/^https?:\/\//i, '')}` : null,
    comeca: `${dia} ${r.hora}`, termina: r.horaFim ? `${lerData(r.diaFim) ?? dia} ${r.horaFim}` : null, inscricoes_ate: r.ate ? lerData(r.ate) : null,
    vagas: r.vagas || null, preco: r.preco, idade_min: r.idadeMin || null, idade_max: r.idadeMax || null, publicado: r.publicado, avisar,
  };
}
