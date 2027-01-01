import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { anotarRede } from './aparelho';
import { semInternet } from './erros';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const chave = process.env.EXPO_PUBLIC_SUPABASE_KEY;

export const configurado = Boolean(url && chave);

// Sem configuração, o app mostra uma tela explicando; este endereço nunca é chamado.
export const supabase = createClient(url || 'http://nao-configurado.invalid', chave || 'nao-configurado', {
  // As telas já tentam de novo. Repetir aqui também só atrasa o aviso de sem internet.
  db: { retry: false },
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

if (configurado && Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}

/** Chama uma função do servidor e devolve o resultado, ou lança o erro. */
export async function chamar<T = void>(funcao: string, parametros?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(funcao, parametros);
  anotarRede(!(error && semInternet(error)));
  if (error) throw error;
  return data as T;
}
