import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { semInternet } from '@/dados/erros';
import { CarregandoLista, Erro, Mensagem, SemInternet } from './Estados';
import { WifiOff } from './icones';

/** Cuida de carregando, erro e sem internet. A tela só descreve o que fazer com os dados. */
export function Consulta<T>({ consulta, children, linhas, espera }: { consulta: UseQueryResult<T>; children: (dados: T) => ReactNode; linhas?: number; /** O que mostrar enquanto carrega, quando a tela não é uma lista. */ espera?: ReactNode }) {
  const { data, error, refetch, dataUpdatedAt, fetchStatus } = consulta;
  const fora = fetchStatus === 'paused' || (error !== null && semInternet(error));
  if (data !== undefined)
    return (
      <>
        {fora && <SemInternet atualizadoEm={new Date(dataUpdatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} />}
        {children(data)}
      </>
    );
  if (fora) return <Mensagem icone={WifiOff} titulo="Sem internet" texto="Confira a conexão do aparelho." acao={{ titulo: 'Tentar de novo', aoTocar: () => void refetch() }} />;
  if (error) return <Erro tentarDeNovo={() => void refetch()} />;
  return espera ?? <CarregandoLista linhas={linhas} />;
}
