import { useQuery } from '@tanstack/react-query';

import { anotarRede } from './aparelho';
import { aberta, type Cobranca } from './financeiro';
import { chamar, supabase } from './supabase';

export type TipoPendencia = 'pago_em_dobro' | 'valor_menor' | 'contestada' | 'estorno_negado' | 'avisos_parados' | 'chave_recusada';
export type Pendencia = { id: string; tipo: TipoPendencia; valor: number | null; em: string; cobranca: string | null; numero: number | null; pagador: string | null };
export type Provedor = {
  demonstracao: boolean;
  conta: { ambiente: 'teste' | 'producao'; titular: string | null; aprovada: boolean; ligada_em: string; ultimo_aviso: string | null; abertas: number; cartoes: number; problema: TipoPendencia | null } | null;
};
export type MeuCartao = { disponivel: boolean; cartao: { bandeira: string | null; final: string | null; ativo: boolean } | null };

export const useProvedor = (academia: string, ligado: boolean) => useQuery({ queryKey: ['provedor', academia], enabled: ligado, queryFn: () => chamar<Provedor>('ver_provedor', { p_academia: academia }) });
export const usePendencias = (academia: string) => useQuery({ queryKey: ['pendencias-asaas', academia], queryFn: () => chamar<Pendencia[]>('ver_pendencias', { p_academia: academia }) });
export const useMeuCartao = (academia: string) => useQuery({ queryKey: ['meu-cartao', academia], queryFn: () => chamar<MeuCartao>('ver_meu_cartao', { p_academia: academia }) });

export const nomePendencia: Record<TipoPendencia, string> = {
  pago_em_dobro: 'Pagamento em dobro',
  valor_menor: 'Pagamento com valor menor',
  contestada: 'Compra contestada no cartão',
  estorno_negado: 'Devolução não concluída',
  avisos_parados: 'Avisos do Asaas parados',
  chave_recusada: 'Chave do Asaas recusada',
};
export const oQueFazer: Record<TipoPendencia, string> = {
  pago_em_dobro: 'A cobrança já estava paga ou cancelada quando este pagamento chegou. O dinheiro está na conta do Asaas. Devolva pelo painel do Asaas ou combine com a pessoa.',
  valor_menor: 'O valor pago é menor que o da cobrança, por isso ela continua em aberto. Combine a diferença com a pessoa e registre a baixa.',
  contestada: 'Quem pagou contestou a compra com o banco do cartão. Responda pelo painel do Asaas, dentro do prazo deles.',
  estorno_negado: 'O Asaas não concluiu a devolução. Veja o motivo no painel do Asaas e tente de novo.',
  avisos_parados: 'O Asaas não está conseguindo nos avisar dos pagamentos. As baixas ainda entram pela conferência diária, com atraso. Em Ajustes, Receber pelo app, conecte de novo.',
  chave_recusada: 'O Asaas deixou de aceitar a chave. Crie outra no painel do Asaas e troque em Ajustes, Receber pelo app.',
};

/** Pede algo às funções de servidor, que falam com o Asaas. A chave da academia nunca passa pelo app depois de salva. */
export async function pedirAsaas<T extends object>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T & { erro?: string }>('asaas', { body: corpo });
  const fora = error?.name === 'FunctionsFetchError';
  anotarRede(!fora);
  if (fora) throw { message: 'failed to fetch' };
  if (error || !data) throw error ?? new Error('sem resposta');
  if (data.erro) throw { code: 'P0001', message: data.erro };
  return data;
}

/** Antes de receber no balcão ou cancelar, tira do Asaas o que está aberto. Verdadeiro quando a pessoa já tinha pago. */
export async function encerrarOnline(c: Cobranca): Promise<boolean> {
  if (!aberta(c) || !c.online.aberto) return false;
  return (await pedirAsaas<{ paga: boolean }>({ acao: 'liberar', cobranca: c.id })).paga;
}

/** A bandeira chega em maiúsculas. */
export const nomeCartao = (bandeira: string | null, final: string | null) => `${bandeira && bandeira !== 'UNKNOWN' ? bandeira[0] + bandeira.slice(1).toLowerCase() : 'Cartão'} final ${final ?? '????'}`;
