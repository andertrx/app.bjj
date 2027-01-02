import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';

import { comCopia, criarLoja } from './aparelho';
import { mensagemDoErro, semInternet } from './erros';
import type { Nivel } from './graduacao';
import { chamar } from './supabase';
import type { Aula } from './turmas';

export type SituacaoPresenca = 'pendente' | 'confirmada' | 'recusada';
export type AlunoChamada = {
  id: string;
  nome: string;
  foto: string | null;
  nascimento: string | null;
  /** A própria pessoa que está fazendo a chamada. */
  eu: boolean;
  lugar: 'fixo' | 'reserva' | 'espera' | 'inscrito' | null;
  situacao: SituacaoPresenca | null;
  origem: 'botao' | 'qr' | 'chamada' | null;
  atrasado: boolean;
  checkin: string | null;
  treinos30: number | null;
  ultimo: string | null;
  alerta: string | null;
  faixa?: (Nivel & { grau: number }) | null;
};
/** Aula experimental marcada para esta aula. Nulo: ninguém disse se veio. */
export type Visita = { id: string; nome: string; veio: boolean | null };
export type Chamada = Aula & {
  /** Falta nas cópias guardadas no aparelho antes desta versão. */
  visitas?: Visita[];
  abre: string; abre_em: string; encerrada_por: string | null; idade_min: number | null; idade_max: number | null; alunos: AlunoChamada[] };

export type Marca = { situacao: 'confirmada' | 'recusada' | 'limpar'; em: string; nome: string };
/** O que foi marcado neste aparelho e o servidor ainda não recebeu. */
export type Pendente = { aula: string; academia: string; titulo: string; marcas: Record<string, Marca>; encerrar: string | null; erro: string | null };
type Fila = Record<string, Pendente>;

/** Junta a lista do servidor com as marcas que ainda não foram enviadas. */
export function aplicar(c: Chamada, p: Pendente | undefined): Chamada {
  if (!p) return c;
  const alunos = c.alunos.map((a): AlunoChamada => {
    const m = p.marcas[a.id];
    const situacao = !m ? a.situacao : m.situacao !== 'limpar' ? m.situacao : a.checkin ? 'pendente' : null;
    return { ...a, situacao: p.encerrar && situacao === 'pendente' && !a.eu ? 'recusada' : situacao };
  });
  for (const [id, m] of Object.entries(p.marcas))
    if (m.situacao !== 'limpar' && !c.alunos.some((a) => a.id === id))
      alunos.push({ id, nome: m.nome, foto: null, nascimento: null, eu: false, lugar: null, situacao: m.situacao, origem: 'chamada', atrasado: false, checkin: null, treinos30: null, ultimo: null, alerta: null });
  return { ...c, alunos, chamada_encerrada: c.chamada_encerrada || p.encerrar !== null };
}

/** Tira da fila só o que foi enviado: a pessoa pode ter marcado mais enquanto isso. */
export function restante(atual: Pendente, enviado: Pendente): Pendente | null {
  const marcas = Object.fromEntries(Object.entries(atual.marcas).filter(([id, m]) => enviado.marcas[id]?.em !== m.em));
  const encerrar = atual.encerrar === enviado.encerrar ? null : atual.encerrar;
  return Object.keys(marcas).length > 0 || encerrar ? { ...atual, marcas, encerrar } : null;
}

const fila = criarLoja<Fila>({});
export const useFila = fila.usar;
let dono: string | null = null;
const chave = (usuario: string) => `chamadas:${usuario}`;

function mudar(aula: string, novo: Pendente | null) {
  const { [aula]: _, ...resto } = fila.ler();
  fila.mudar(novo ? { ...resto, [aula]: novo } : resto);
  if (dono) void AsyncStorage.setItem(chave(dono), JSON.stringify(fila.ler())).catch(() => undefined);
}

/** Recupera o que ficou guardado de outra vez. Cada conta tem a sua fila. */
export async function abrirFila(usuario: string) {
  if (dono === usuario) return;
  dono = usuario;
  fila.mudar({});
  const guardada = await AsyncStorage.getItem(chave(usuario));
  if (guardada && dono === usuario) fila.mudar({ ...(JSON.parse(guardada) as Fila), ...fila.ler() });
}

type DaAula = Pick<Pendente, 'aula' | 'academia' | 'titulo'>;
const daAula = (c: DaAula): Pendente => fila.ler()[c.aula] ?? { ...c, marcas: {}, encerrar: null, erro: null };
export function marcar(c: DaAula, alunos: { id: string; nome: string }[], situacao: Marca['situacao']) {
  const p = daAula(c);
  const em = new Date().toISOString();
  mudar(c.aula, { ...p, erro: null, marcas: { ...p.marcas, ...Object.fromEntries(alunos.map((a) => [a.id, { situacao, em, nome: a.nome }])) } });
}
export const encerrar = (c: DaAula) => mudar(c.aula, { ...daAula(c), erro: null, encerrar: new Date().toISOString() });
/** Encerrada aqui, mas ainda não enviada: reabre sem precisar do servidor. */
export function reabrirNoAparelho(c: DaAula): boolean {
  const p = fila.ler()[c.aula];
  if (!p?.encerrar) return false;
  mudar(c.aula, Object.keys(p.marcas).length > 0 ? { ...p, encerrar: null, erro: null } : null);
  return true;
}
export const descartar = (aula: string) => mudar(aula, null);
export function tentarDeNovo(aula: string) {
  const p = fila.ler()[aula];
  if (p) mudar(aula, { ...p, erro: null });
}

export type Recusada = { nome: string; motivo: string };
let enviando = false;
/** Envia tudo que está na fila, uma aula por vez. Sem internet, para e deixa guardado. */
export async function enviarFila(aoEnviar: (p: Pendente, recusadas: Recusada[]) => Promise<unknown>) {
  if (enviando) return;
  enviando = true;
  try {
    for (;;) {
      const p = Object.values(fila.ler()).find((x) => !x.erro);
      if (!p) return;
      try {
        const r = await chamar<{ recusadas: { aluno: string; motivo: string }[] }>('salvar_chamada', {
          p_aula: p.aula,
          p_marcas: Object.entries(p.marcas).map(([aluno, m]) => ({ aluno, situacao: m.situacao, em: m.em })),
          p_encerrar: p.encerrar,
          p_relogio: new Date().toISOString(),
        });
        // Atualiza a tela antes de esquecer a marca, para ela não piscar.
        await aoEnviar(p, r.recusadas.map((x) => ({ nome: p.marcas[x.aluno]?.nome ?? 'Aluno', motivo: x.motivo })));
        const atual = fila.ler()[p.aula];
        if (atual) mudar(p.aula, restante(atual, p));
      } catch (e) {
        if (semInternet(e)) return;
        const atual = fila.ler()[p.aula];
        if (atual) mudar(p.aula, { ...atual, erro: mensagemDoErro(e) });
      }
    }
  } finally {
    enviando = false;
  }
}

/** Dado de saúde e nascimento não ficam guardados no aparelho. */
const semSensivel = (c: Chamada): Chamada => ({ ...c, alunos: c.alunos.map((a) => ({ ...a, alerta: null, nascimento: null })) });
export const useChamada = (aula: string, ligado = true) =>
  useQuery({ queryKey: ['chamada', aula], enabled: ligado, refetchInterval: 15_000, queryFn: () => comCopia(`chamada:${aula}`, () => chamar<Chamada>('ver_chamada', { p_aula: aula }), semSensivel) });

/** A aula para abrir a chamada: a que está acontecendo ou a próxima; depois, as que ficaram abertas. */
export function aulaDaVez(aulas: Aula[], soMinhas: boolean): Aula | undefined {
  const l = aulas.filter((a) => a.situacao === 'agendada' && !a.chamada_encerrada && (!soMinhas || a.minha));
  return l.find((a) => !a.terminou) ?? l.filter((a) => a.pode_chamar).at(-1);
}
