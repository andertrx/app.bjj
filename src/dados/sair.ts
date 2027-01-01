import AsyncStorage from '@react-native-async-storage/async-storage';

import { esquecerCarrinhos } from './loja';
import { codigoDoAparelho, desligarPush } from './push';
import { chamar, supabase } from './supabase';

/** Sai deste aparelho. Antes, ele deixa de receber as notificações desta conta. */
export async function sairDaConta(): Promise<void> {
  // Sem internet, a saída acontece do mesmo jeito.
  await Promise.race([desligarPush().catch(() => undefined), new Promise((r) => setTimeout(r, 3000))]);
  await AsyncStorage.removeItem('push.codigo').catch(() => undefined);
  esquecerCarrinhos();
  await supabase.auth.signOut({ scope: 'local' });
}

/** Tira a conta dos outros aparelhos, com as notificações junto. */
export async function sairDosOutros(): Promise<void> {
  await chamar('manter_so_este_aparelho', { p_codigo: await codigoDoAparelho() });
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) throw error;
}
