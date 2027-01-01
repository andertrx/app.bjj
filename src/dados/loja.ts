import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { escolherFoto, type Arquivo } from './arquivos';
import { reais } from './financeiro';
import { chamar, supabase } from './supabase';

export type Categoria = 'kimono' | 'faixa' | 'roupa' | 'protecao' | 'acessorio' | 'outro';
export const nomeCategoria: Record<Categoria, string> = { kimono: 'Kimonos', faixa: 'Faixas', roupa: 'Roupas', protecao: 'Proteção', acessorio: 'Acessórios', outro: 'Outros' };
type Modelo = { tamanho: string; cor: string };
export type Variacao = Modelo & { id: string; preco: number; livre: number };
export type ProdutoVitrine = { id: string; nome: string; descricao: string | null; categoria: Categoria; foto: string | null; variacoes: Variacao[] };
export type Vitrine = { aberta: boolean; prazo_dias: number; aviso: string | null; para: { id: string; nome: string }[]; produtos: ProdutoVitrine[] };
export type VariacaoEstoque = Modelo & { id: string; codigo: string | null; preco: number | null; ativa: boolean; livre: number; separadas: number };
export type Produto = { id: string; nome: string; descricao: string | null; categoria: Categoria; preco: number; avisar_em: number; foto: string | null; ativo: boolean; variacoes: VariacaoEstoque[] };
export type Catalogo = { aberta: boolean; prazo_dias: number; aviso: string | null; produtos: Produto[] };
export type Movimento = Modelo & { id: number; tipo: 'entrada' | 'ajuste' | 'perda' | 'venda' | 'retorno'; quantidade: number; motivo: string | null; em: string; pedido: number | null; por: string | null };

export type SituacaoPedido = 'novo' | 'pronto' | 'entregue' | 'cancelado' | 'devolvido';
export type Pagamento = 'aberta' | 'atrasada' | 'em_analise' | 'paga' | 'cancelada' | 'estornada' | 'estornada_parcial' | 'contestada';
export type ItemPedido = Modelo & { id: string; nome: string; preco: number; quantidade: number };
export type Pedido = { id: string; numero: number; situacao: SituacaoPedido; aluno: string; pagador: string; criado_em: string; total: number; pagamento: Pagamento; vencimento: string; itens: ItemPedido[] };
export type PedidoCompleto = Pedido & { equipe: boolean; minha: boolean; cobranca: string; motivo: string | null; entregue_em: string | null; pelo_app: boolean; por: string | null; trocas: Record<string, (Modelo & { id: string; livre: number })[]> };
type Lista = { contagem: Record<SituacaoPedido, number>; separar: number; pedidos: Pedido[] };

export const useLojaAberta = (academia: string, ligado: boolean) => useQuery({ queryKey: ['loja-aberta', academia], enabled: ligado, staleTime: 5 * 60_000, queryFn: () => chamar<boolean>('loja_aberta', { p_academia: academia }) }).data ?? false;
export const useVitrine = (academia: string) => useQuery({ queryKey: ['vitrine', academia], queryFn: () => chamar<Vitrine>('ver_loja', { p_academia: academia }) });
export const useCatalogo = (academia: string, ligado = true) => useQuery({ queryKey: ['catalogo', academia], enabled: ligado, queryFn: () => chamar<Catalogo>('listar_produtos', { p_academia: academia }) });
export const useMovimentos = (produto: string, ligado: boolean) => useQuery({ queryKey: ['movimentos', produto], enabled: ligado, queryFn: () => chamar<Movimento[]>('ver_movimentos', { p_produto: produto }) });
export const useMeusPedidos = (academia: string) => useQuery({ queryKey: ['meus-pedidos', academia], queryFn: () => chamar<Pedido[]>('meus_pedidos', { p_academia: academia }) });
export const usePedido = (id: string) => useQuery({ queryKey: ['pedido-loja', id], queryFn: () => chamar<PedidoCompleto>('ver_pedido_loja', { p_pedido: id }) });
const PAGINA = 50;
export const usePedidos = (academia: string, grupo: SituacaoPedido, ligado = true) =>
  useInfiniteQuery({
    queryKey: ['pedidos-loja', academia, grupo],
    enabled: ligado,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => chamar<Lista>('listar_pedidos_loja', { p_academia: academia, p_grupo: grupo, p_pular: pageParam }),
    getNextPageParam: (ultima, todas) => (ultima.pedidos.length === PAGINA ? todas.length * PAGINA : undefined),
  });
export const useCompradores = (academia: string, busca: string) => useQuery({ queryKey: ['compradores', academia, busca], queryFn: () => chamar<{ id: string; nome: string; matricula: number }[]>('buscar_comprador', { p_academia: academia, p_busca: busca }) });
export const usePagadores = (aluno: string, ligado = true) => useQuery({ queryKey: ['pagadores-venda', aluno], enabled: ligado, queryFn: () => chamar<{ id: string; nome: string }[]>('pagadores_da_venda', { p_aluno: aluno }) });

export const mostrarModelo = (m: Modelo) => [m.tamanho, m.cor].filter(Boolean).join(', ');
export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
export function mostrarPreco(precos: number[]): string {
  if (precos.length === 0) return '';
  const menor = Math.min(...precos);
  return menor === Math.max(...precos) ? reais(menor) : `A partir de ${reais(menor)}`;
}
/** "A1, A2; A3" vira uma lista, sem vazios nem repetidos. */
export function separarLista(texto: string): string[] {
  const vistos = new Set<string>();
  return texto
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter((x) => x && !vistos.has(x.toLowerCase()) && vistos.add(x.toLowerCase()));
}
/** O que dizer do estoque de um produto na lista da equipe. */
export function resumirEstoque(p: Pick<Produto, 'variacoes' | 'avisar_em'>): { texto: string; tom: 'neutro' | 'alerta' | 'perigo' } {
  const ativas = p.variacoes.filter((v) => v.ativa);
  if (ativas.length === 0) return { texto: 'Sem tamanhos', tom: 'alerta' };
  const total = ativas.reduce((n, v) => n + v.livre, 0);
  if (total <= 0) return { texto: 'Esgotado', tom: 'perigo' };
  const baixas = ativas.filter((v) => v.livre <= p.avisar_em).length;
  return baixas > 0 ? { texto: `Acabando: ${baixas} de ${ativas.length}`, tom: 'alerta' } : { texto: contar(total, 'peça', 'peças'), tom: 'neutro' };
}
export function selarPedido(p: Pick<Pedido, 'situacao' | 'pagamento'>): { titulo: string; tom: 'neutro' | 'sucesso' | 'alerta' | 'perigo' } {
  if (p.situacao === 'cancelado') return { titulo: 'Cancelado', tom: 'neutro' };
  if (p.situacao === 'devolvido') return { titulo: 'Devolvido', tom: 'neutro' };
  if (p.pagamento === 'em_analise') return { titulo: 'Comprovante em análise', tom: 'alerta' };
  if (p.pagamento === 'aberta') return { titulo: 'Falta pagar', tom: 'alerta' };
  if (p.pagamento === 'atrasada') return { titulo: 'Pagamento atrasado', tom: 'perigo' };
  if (p.pagamento === 'contestada') return { titulo: 'Pagamento contestado', tom: 'perigo' };
  if (p.pagamento === 'cancelada') return { titulo: 'Cobrança cancelada', tom: 'neutro' };
  if (p.pagamento === 'estornada') return { titulo: 'Valor devolvido', tom: 'neutro' };
  return p.situacao === 'novo' ? { titulo: 'Pago', tom: 'sucesso' } : p.situacao === 'pronto' ? { titulo: 'Pronto para retirar', tom: 'sucesso' } : { titulo: 'Entregue', tom: 'sucesso' };
}
export const resumirItens = (itens: ItemPedido[]) => itens.map((i) => `${i.quantidade > 1 ? `${i.quantidade} x ` : ''}${i.nome}${mostrarModelo(i) ? ` (${mostrarModelo(i)})` : ''}`).join(', ');

// ---------------------------------------------------------------- carrinho

export type NoCarrinho = Modelo & { variacao: string; nome: string; preco: number; livre: number; quantidade: number };
const VAZIO: NoCarrinho[] = [];
const carrinhos = new Map<string, NoCarrinho[]>();
const ouvintes = new Set<() => void>();
function gravar(chave: string, itens: NoCarrinho[]) {
  carrinhos.set(chave, itens);
  ouvintes.forEach((f) => f());
}
export function porNoCarrinho(itens: NoCarrinho[], novo: NoCarrinho): NoCarrinho[] {
  const ja = itens.find((i) => i.variacao === novo.variacao);
  const quantidade = Math.min((ja?.quantidade ?? 0) + novo.quantidade, novo.livre);
  return ja ? itens.map((i) => (i === ja ? { ...novo, quantidade } : i)) : [...itens, { ...novo, quantidade }];
}
export const totalDoCarrinho = (itens: NoCarrinho[]) => itens.reduce((n, i) => n + i.preco * i.quantidade, 0);
export const pecas = (itens: { quantidade: number }[]) => itens.reduce((n, i) => n + i.quantidade, 0);
/** Fica só na memória: o preço e o estoque valem na hora do pedido. */
export function useCarrinho(chave: string) {
  const itens = useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => carrinhos.get(chave) ?? VAZIO,
    () => VAZIO,
  );
  return {
    itens,
    por: (novo: NoCarrinho) => gravar(chave, porNoCarrinho(carrinhos.get(chave) ?? VAZIO, novo)),
    mudar: (variacao: string, quantidade: number) => gravar(chave, (carrinhos.get(chave) ?? VAZIO).flatMap((i) => (i.variacao !== variacao ? [i] : quantidade > 0 ? [{ ...i, quantidade }] : []))),
    esvaziar: () => gravar(chave, VAZIO),
  };
}
/** Quem sai da conta não deixa o carrinho para a próxima pessoa. */
export function esquecerCarrinhos() {
  carrinhos.clear();
  ouvintes.forEach((f) => f());
}
/** O mesmo carrinho enviado duas vezes, por internet ruim, não vira dois pedidos. */
export const novaChave = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
export const paraEnviar = (itens: NoCarrinho[]) => itens.map((i) => ({ variacao: i.variacao, quantidade: i.quantidade }));

// ---------------------------------------------------------------- foto

const balde = () => supabase.storage.from('produtos');
export const urlProduto = (foto: string | null) => (foto ? balde().getPublicUrl(foto).data.publicUrl : null);
const TIPOS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
/** Falso: a pessoa desistiu. */
export async function trocarFotoProduto(academia: string, produto: string): Promise<boolean> {
  const a: Arquivo | null = await escolherFoto();
  if (!a) return false;
  if (!TIPOS[a.tipo]) throw { code: 'P0001', message: 'Use uma imagem PNG, JPG ou WebP.' };
  if (a.dados.byteLength > 5 * 1024 * 1024) throw { code: 'P0001', message: 'A imagem precisa ter até 5 MB.' };
  const caminho = `${academia}/${novaChave()}.${TIPOS[a.tipo]}`;
  const { error } = await balde().upload(caminho, a.dados, { contentType: a.tipo });
  if (error) throw error;
  await gravarFoto(produto, caminho);
  return true;
}
async function gravarFoto(produto: string, caminho: string | null) {
  const antiga = await chamar<string | null>('gravar_foto_produto', { p_produto: produto, p_arquivo: caminho });
  if (antiga) await balde().remove([antiga]);
}
export const tirarFotoProduto = (produto: string) => gravarFoto(produto, null);
