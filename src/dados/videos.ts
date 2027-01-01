import { useQuery } from '@tanstack/react-query';

import type { Nivel } from './graduacao';
import { chamar } from './supabase';

export type Endereco = { origem: 'youtube' | 'vimeo'; codigo: string; chave: string | null; em_pe: boolean };
export type Video = Endereco & { id: string; titulo: string; descricao: string | null; assunto: string; para_todos: boolean; publicado_em: string | null; /** Quem da família pode assistir. */ para: string[]; faixas: Nivel[] };
export type Videos = { equipe: boolean; pessoas: { id: string; nome: string; ativo: boolean; faixa: (Nivel & { grau: number }) | null }[]; videos: Video[] };

export const useVideos = (academia: string, ligado = true) => useQuery({ queryKey: ['videos', academia], enabled: ligado, queryFn: () => chamar<Videos>('ver_videos', { p_academia: academia }) });
export const nomeOrigem = { youtube: 'YouTube', vimeo: 'Vimeo' } as const;

/** Entende os links que o YouTube e o Vimeo dão ao tocar em Compartilhar. */
export function lerLink(texto: string): Endereco | null {
  const t = texto.trim().replace(/^https?:\/\//i, '').replace(/^(www|m|music)\./i, '');
  const yt = /^(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:(shorts)\/|embed\/|live\/|v\/|watch\?(?:[^#]*&)?v=))([\w-]{11})(?![\w-])/i.exec(t);
  if (yt) return { origem: 'youtube', codigo: yt[2], chave: null, em_pe: Boolean(yt[1]) };
  const vi = /^(?:player\.)?vimeo\.com\/(?:video\/|manage\/videos\/|channels\/[\w-]+\/)?(\d{6,12})(?:\/([0-9a-f]{6,20}))?(?![\w])(?:[^#]*[?&]h=([0-9a-f]{6,20}))?/i.exec(t);
  return vi ? { origem: 'vimeo', codigo: vi[1], chave: (vi[2] ?? vi[3] ?? null)?.toLowerCase() ?? null, em_pe: false } : null;
}
export const linkDoVideo = (v: Endereco) => (v.origem === 'youtube' ? `https://www.youtube.com/${v.em_pe ? 'shorts/' : 'watch?v='}${v.codigo}` : `https://vimeo.com/${v.codigo}${v.chave ? `/${v.chave}` : ''}`);
/** Versões sem cookies de propaganda. */
export const linkDoTocador = (v: Endereco) =>
  v.origem === 'youtube' ? `https://www.youtube-nocookie.com/embed/${v.codigo}?autoplay=1&rel=0&playsinline=1&hl=pt-BR` : `https://player.vimeo.com/video/${v.codigo}?autoplay=1&dnt=1${v.chave ? `&h=${v.chave}` : ''}`;
export const capaDoVideo = (v: Endereco) => (v.origem === 'youtube' ? `https://i.ytimg.com/vi/${v.codigo}/hqdefault.jpg` : null);

export const paraQuem = (v: Pick<Video, 'para_todos' | 'faixas'>) => (v.para_todos ? 'Todas as faixas' : v.faixas.length === 0 ? 'Nenhuma faixa' : [...new Set(v.faixas.map((f) => f.nome))].join(', '));
export const assuntos = (lista: Pick<Video, 'assunto'>[]) => [...new Set(lista.map((v) => v.assunto))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
export const maisNovos = (lista: Video[], quantos: number) => lista.filter((v) => v.publicado_em).sort((a, b) => b.publicado_em!.localeCompare(a.publicado_em!)).slice(0, quantos);
