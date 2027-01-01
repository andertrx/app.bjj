import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { semInternet } from './erros';

/** Valor compartilhado entre telas, fora do React. */
export function criarLoja<T>(inicial: T) {
  let valor = inicial;
  const ouvintes = new Set<() => void>();
  const assinar = (f: () => void) => {
    ouvintes.add(f);
    return () => void ouvintes.delete(f);
  };
  const ler = () => valor;
  return {
    ler,
    mudar: (novo: T) => {
      if (Object.is(novo, valor)) return;
      valor = novo;
      ouvintes.forEach((f) => f());
    },
    usar: () => useSyncExternalStore(assinar, ler, ler),
  };
}

const rede = criarLoja(true);
/** O resultado da última conversa com o servidor: vale mais que o aviso do aparelho. */
export const anotarRede = rede.mudar;
export const useComRede = rede.usar;

const PREFIXO = 'copia:';
/**
 * Guarda a última resposta no aparelho e a devolve quando não há internet.
 * Use `enxugar` para não guardar dado sensível. Some ao sair da conta.
 */
export async function comCopia<T>(chave: string | null, buscar: () => Promise<T>, enxugar: (d: T) => T = (d) => d): Promise<T> {
  try {
    const dados = await buscar();
    if (chave) void AsyncStorage.setItem(PREFIXO + chave, JSON.stringify(enxugar(dados))).catch(() => undefined);
    return dados;
  } catch (e) {
    const guardado = chave && semInternet(e) ? await AsyncStorage.getItem(PREFIXO + chave) : null;
    if (guardado) return JSON.parse(guardado) as T;
    throw e;
  }
}
export async function esquecerCopias() {
  const chaves = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(chaves.filter((c) => c.startsWith(PREFIXO)));
}
