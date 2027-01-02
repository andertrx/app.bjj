import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { chamar } from './supabase';
import { horaValida, lerData } from './validar';

export type TipoAviso = 'comunicado' | 'aula' | 'vaga' | 'graduacao' | 'pagamento' | 'vencimento' | 'lembrete_aula' | 'pedido' | 'evento' | 'interessado';
export type Aviso = { id: number; tipo: TipoAviso; titulo: string; texto: string; destino: string | null; lido_em: string | null; criado_em: string; por: string | null };
type Caixa = { nao_lidos: number; avisos: Aviso[] };
const PAGINA = 30;

/** A mesma consulta alimenta o sino, o Início e a tela de avisos. */
export const useAvisos = (academia: string) =>
  useInfiniteQuery({
    queryKey: ['avisos', academia],
    initialPageParam: null as number | null,
    refetchInterval: 120_000,
    queryFn: ({ pageParam }) => chamar<Caixa>('ver_avisos', { p_academia: academia, p_antes_de: pageParam }),
    getNextPageParam: (ultima) => (ultima.avisos.length === PAGINA ? ultima.avisos[PAGINA - 1].id : undefined),
  });

/** Marcar como lido acontece por trás: se falhar, o aviso só continua como novo. */
export function useMarcar(academia: string) {
  const cache = useQueryClient();
  return (id: number) =>
    void chamar('marcar_avisos', { p_academia: academia, p_avisos: [id] }).then(
      () => cache.invalidateQueries({ queryKey: ['avisos', academia] }),
      () => undefined,
    );
}

export type Publico = 'todos' | 'turmas' | 'unidades' | 'equipe';
export type Comunicado = {
  id: string;
  titulo: string;
  texto: string;
  publico: Publico;
  publicar_em: string | null;
  publicado_em: string | null;
  retirado_em: string | null;
  por: string;
  alvos: { id: string; nome: string }[];
  contas: number;
  lidos: number;
};
export type ComunicadoCompleto = Comunicado & { alunos: number; quem: { nome: string; lido_em: string | null }[]; sem_acesso: { id: string; nome: string }[] };
export type Previa = { alunos: number; contas: number; sem_acesso: number };

const PAGINA_COMUNICADOS = 30;
export const useComunicados = (academia: string, ligado = true) =>
  useInfiniteQuery({
    queryKey: ['comunicados', academia],
    enabled: ligado,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => chamar<Comunicado[]>('listar_comunicados', { p_academia: academia, p_pular: pageParam }),
    getNextPageParam: (ultima, todas) => (ultima.length === PAGINA_COMUNICADOS ? todas.length * PAGINA_COMUNICADOS : undefined),
  });
export const useComunicado = (id: string, ligado = true) => useQuery({ queryKey: ['comunicado', id], enabled: ligado, queryFn: () => chamar<ComunicadoCompleto>('ver_comunicado', { p_comunicado: id }) });
/** Falso: escreve como professor, só para as próprias turmas. */
export const useFalaComTodos = (academia: string, ligado: boolean) => useQuery({ queryKey: ['fala-com-todos', academia], enabled: ligado, queryFn: () => chamar<boolean>('fala_com_todos', { p_academia: academia }) });
export const usePrevia = (academia: string, publico: Publico | undefined, alvos: string[]) =>
  useQuery({ queryKey: ['previa-comunicado', academia, publico, ...[...alvos].sort()], enabled: publico !== undefined && (!comAlvos(publico) || alvos.length > 0), queryFn: () => chamar<Previa>('prever_comunicado', { p_academia: academia, p_publico: publico, p_alvos: alvos }) });

export const comAlvos = (p: Publico) => p === 'turmas' || p === 'unidades';
export const nomePublico: Record<Publico, string> = { todos: 'Todos os alunos', turmas: 'Turmas', unidades: 'Unidades', equipe: 'Equipe' };
export const descreverPublico = (c: Pick<Comunicado, 'publico' | 'alvos'>) => (comAlvos(c.publico) ? c.alvos.map((a) => a.nome).join(', ') : nomePublico[c.publico]);
const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
export const alcance = (c: Pick<Comunicado, 'contas' | 'lidos'>) => (c.contas === 0 ? 'Não chegou a ninguém' : `Chegou a ${pessoas(c.contas)}. ${c.lidos === 0 ? 'Ninguém leu ainda' : c.lidos === c.contas ? (c.contas === 1 ? 'Já leu' : 'Todas leram') : `${c.lidos} ${c.lidos === 1 ? 'leu' : 'leram'}`}`);
export function descreverPrevia(p: Previa, publico: Publico): string {
  if (publico !== 'equipe' && p.alunos === 0) return 'Nenhum aluno ativo neste público.';
  const base = p.contas === 0 ? 'Ninguém deste público tem acesso ao app ainda.' : `Vai chegar a ${pessoas(p.contas)}.`;
  return p.sem_acesso > 0 && p.contas > 0 ? `${base} ${p.sem_acesso === 1 ? '1 aluno fica de fora, porque ele e o responsável não têm' : `${p.sem_acesso} alunos ficam de fora, porque eles e os responsáveis não têm`} acesso ao app.` : base;
}

/** Data e hora no fuso das academias, para mostrar e para preencher o formulário. */
const partes = (iso: string) => Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
export const dataDe = (iso: string) => (({ day, month, year }) => `${day}/${month}/${year}`)(partes(iso));
export const horaDe = (iso: string) => (({ hour, minute }) => `${hour}:${minute}`)(partes(iso));
export const mostrarQuando = (iso: string) => `${dataDe(iso)} às ${horaDe(iso)}`;

export type Rascunho = { titulo: string; texto: string; publico?: Publico; alvos: string[]; agendar: boolean; data: string; hora: string };
/** O que falta, antes de mandar ao servidor. `agora` no formato "2027-01-31 19:05". */
export function conferirComunicado(r: Rascunho, agora: string): string | null {
  const t = r.titulo.trim().length;
  if (t < 3 || t > 80) return 'Dê um título de 3 a 80 letras.';
  if (r.texto.trim().length < 3) return 'Escreva o comunicado.';
  if (!r.publico || (comAlvos(r.publico) && r.alvos.length === 0)) return 'Escolha quem vai receber.';
  if (!r.agendar) return null;
  const data = lerData(r.data);
  if (!data) return 'Data: use o formato dia/mês/ano.';
  if (!horaValida(r.hora)) return 'Hora: use o formato 18:30.';
  if (`${data} ${r.hora}` <= agora) return 'Escolha um horário que ainda não passou.';
  return `${Number(data.slice(0, 4)) - 1}${data.slice(4)}` >= agora.slice(0, 10) ? 'Agende para até um ano.' : null;
}
