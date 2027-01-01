import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { chamar } from './supabase';
import { mostrarData, nomeDoMes, somarDias, somarMeses } from './validar';

export type Forma = 'dinheiro' | 'pix' | 'cartao_credito' | 'cartao_debito' | 'boleto' | 'transferencia';
export type SituacaoCobranca = 'aberta' | 'atrasada' | 'paga' | 'cancelada' | 'estornada_parcial' | 'estornada' | 'contestada';
export type Plano = { id: string; nome: string; valor: number; meses: number; limite_semana: number | null; ativo: boolean; alunos: number };
export type Desconto = { id: string; nome: string; tipo: 'percentual' | 'valor'; valor: number; regra: 'manual' | 'familia'; ativo: boolean };
export type RegrasCobranca = { multa_pct: number; juros_mes_pct: number; carencia_dias: number; gerar_antes_dias: number; bloqueia: boolean; bloqueio_dias: number; junta_familia: boolean; pix_chave: string | null; pix_nome: string | null };
export type ResumoCobranca = { id: string; numero: number; pagador: string; vencimento: string; valor: number; multa: number; juros: number; situacao: SituacaoCobranca; alunos: string[]; descricao: string; comprovante: boolean; pago_em: string | null };
export type Pagamento = { id: string; valor: number; multa: number; juros: number; dispensado: number; forma: Forma; em: string; asaas: boolean; estorna_online: boolean; tarifa: number | null; observacao: string | null; por: string | null; estornos: { tipo: 'devolucao' | 'engano'; valor: number; em: string; motivo: string | null }[] };
export type Comprovante = { id: string; arquivo: string; situacao: 'enviado' | 'aprovado' | 'recusado'; motivo: string | null; em: string };
/** Pagamento pelo Asaas. `atual` diz se o código aberto ainda vale com o valor de hoje. */
export type Online = {
  disponivel: boolean; teste: boolean; estornando: number | null;
  aberto: { link: string | null; pix: string | null; linha: string | null; boleto: string | null; valor: number | null; vencimento: string | null; atual: boolean; falhas_cartao: number } | null;
};
export type Cobranca = ResumoCobranca & {
  minha: boolean; equipe: boolean; motivo: string | null; carencia_ate: string | null; pix: { chave: string; nome: string | null } | null; online: Online; pedido: { id: string; numero: number } | null; evento: { id: string; titulo: string } | null;
  itens: { aluno: string; aluno_id: string; descricao: string; referencia: string | null; valor: number; desconto: number }[];
  pagamentos: Pagamento[]; comprovantes: Comprovante[];
};
export type Contrato = { id: string; plano: string; plano_nome: string; pagador: string; pagador_nome: string; valor: number; meses: number; dia: number; inicio: string; proximo: string; desconto: number; descontos: { id: string; ate: string | null }[] };
export type FinanceiroAluno = { contrato: Contrato | null; pagadores: { id: string; nome: string; financeiro: boolean }[]; bloqueado: boolean; cobrancas: ResumoCobranca[] };
export type Resumo = { recebido: number; devolvido: number; previsto: number; a_receber: number; atrasado: number; devedores: number; sem_plano: number; tarifas: number; despesas: number; despesas_abertas: number; despesas_vencidas: number; formas: { forma: Forma; valor: number }[] };
export type GrupoCobranca = 'atrasadas' | 'abertas' | 'comprovantes' | 'pagas' | 'canceladas';
type Pagina = { contagem: Record<GrupoCobranca, number>; cobrancas: ResumoCobranca[] };

const PAGINA = 50;
export const useResumo = (academia: string, mes: string, ligado = true) => useQuery({ queryKey: ['resumo-financeiro', academia, mes], enabled: ligado, queryFn: () => chamar<Resumo>('resumo_financeiro', { p_academia: academia, p_mes: mes }) });
export const useSemPlano = (academia: string) => useQuery({ queryKey: ['sem-plano', academia], queryFn: () => chamar<{ id: string; nome: string }[]>('alunos_sem_plano', { p_academia: academia }) });
export const usePlanos = (academia: string, ligado = true) => useQuery({ queryKey: ['planos', academia], enabled: ligado, queryFn: () => chamar<{ planos: Plano[]; descontos: Desconto[] }>('ver_planos', { p_academia: academia }) });
export const useRegrasCobranca = (academia: string) => useQuery({ queryKey: ['regras-cobranca', academia], queryFn: () => chamar<RegrasCobranca>('ver_regras_cobranca', { p_academia: academia }) });
export const useFinanceiroAluno = (aluno: string, ligado: boolean) => useQuery({ queryKey: ['financeiro-aluno', aluno], enabled: ligado, queryFn: () => chamar<FinanceiroAluno>('ver_financeiro_aluno', { p_aluno: aluno }) });
export const useCobranca = (id: string) => useQuery({ queryKey: ['cobranca', id], queryFn: () => chamar<Cobranca>('ver_cobranca', { p_cobranca: id }), refetchInterval: (q) => (q.state.data?.minha && aberta(q.state.data) && q.state.data.online.aberto?.atual ? 8000 : false) });
export const useMinhasCobrancas = (academia: string) => useQuery({ queryKey: ['minhas-cobrancas', academia], queryFn: () => chamar<ResumoCobranca[]>('minhas_cobrancas', { p_academia: academia }) });
export const useCobrancas = (academia: string, grupo: GrupoCobranca, busca: string, ligado = true) =>
  useInfiniteQuery({
    queryKey: ['cobrancas', academia, grupo, busca],
    enabled: ligado,
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) => chamar<Pagina>('listar_cobrancas', { p_academia: academia, p_grupo: grupo, p_busca: busca, p_pular: pageParam }),
    getNextPageParam: (ultima, todas) => (ultima.cobrancas.length === PAGINA ? todas.length * PAGINA : undefined),
  });

export const nomeForma: Record<Forma, string> = { pix: 'Pix', dinheiro: 'Dinheiro', cartao_credito: 'Cartão de crédito', cartao_debito: 'Cartão de débito', transferencia: 'Transferência', boleto: 'Boleto' };
export const nomeCobranca: Record<SituacaoCobranca, string> = { aberta: 'Em aberto', atrasada: 'Atrasada', paga: 'Paga', cancelada: 'Cancelada', estornada_parcial: 'Devolvida em parte', estornada: 'Devolvida', contestada: 'Contestada' };
export const nomePeriodo: Record<number, string> = { 1: 'por mês', 3: 'por trimestre', 6: 'por semestre', 12: 'por ano' };

/** Centavos para texto. O espaço fixo não deixa o símbolo se separar do número. */
export function reais(centavos: number): string {
  const n = Math.abs(centavos);
  const inteiro = `${Math.floor(n / 100)}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${centavos < 0 ? '-' : ''}R$\u00a0${inteiro},${`${n % 100}`.padStart(2, '0')}`;
}
/** Os dígitos entram pela direita, como na maquininha. */
export const mascaraDinheiro = (v: string): string => {
  const n = Number(v.replace(/\D/g, '').slice(0, 9));
  return n === 0 ? '' : reais(n).slice(3);
};
export const lerDinheiro = (v: string): number => Number(v.replace(/\D/g, ''));
/** "2,5" vira 2.5; nulo quando não é número. */
export function lerPorcento(v: string): number | null {
  const t = v.trim().replace(',', '.');
  return /^\d{1,3}(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}
export const mostrarPorcento = (n: number) => `${n}`.replace('.', ',');
export const descreverDesconto = (d: Pick<Desconto, 'tipo' | 'valor'>) => (d.tipo === 'percentual' ? `${mostrarPorcento(d.valor / 100)}%` : reais(d.valor));

export const nomeDoMesCurto = (iso: string) => nomeDoMes(iso).toLowerCase();

export const total = (c: Pick<ResumoCobranca, 'valor' | 'multa' | 'juros'>) => c.valor + c.multa + c.juros;
export const aberta = (c: Pick<ResumoCobranca, 'situacao'>) => c.situacao === 'aberta' || c.situacao === 'atrasada';
export function quando(c: ResumoCobranca): string {
  if (c.pago_em) return `Paga em ${mostrarData(c.pago_em)}`;
  return `${c.situacao === 'atrasada' ? 'Venceu' : 'Vence'} em ${mostrarData(c.vencimento)}`;
}
/** Próxima data com o dia escolhido, a partir de hoje. */
export function proximoDia(dia: number, hoje: string): string {
  const neste = `${hoje.slice(0, 7)}-${`${dia}`.padStart(2, '0')}`;
  return neste >= hoje ? neste : `${somarMeses(`${hoje.slice(0, 7)}-01`, 1).slice(0, 7)}-${`${dia}`.padStart(2, '0')}`;
}
/** O aviso da família: o que venceu e o que vence em até uma semana. */
export const paraAvisar = (lista: ResumoCobranca[], hoje: string) => lista.filter((c) => aberta(c) && !c.comprovante && c.vencimento <= somarDias(hoje, 7));
/** Nada para pagar agora. Nulo quando há algo a avisar ou quando a pessoa não paga nada pelo app. */
export function emDia(lista: ResumoCobranca[], hoje: string): { titulo: string; detalhe: string } | null {
  if (lista.length === 0 || paraAvisar(lista, hoje).length > 0) return null;
  const esperando = lista.find((c) => aberta(c) && c.comprovante);
  if (esperando) return { titulo: 'Comprovante em conferência', detalhe: `${esperando.descricao}: ${reais(total(esperando))}` };
  const proxima = lista.filter(aberta).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  return { titulo: 'Pagamentos em dia', detalhe: proxima ? `O próximo vence em ${mostrarData(proxima.vencimento)}` : 'Nada em aberto' };
}
