import AsyncStorage from '@react-native-async-storage/async-storage';

const CHAVE = 'destino-pendente';
type Destino = '/criar-academia' | `/a/${string}` | '/notificacoes' | `/convite/${string}` | `/matricula/${string}` | `/checkin/${string}`;
/** Guarda o link aberto (convite, matrícula, e-mail da academia) enquanto a pessoa entra ou cria a conta. */
export const guardarDestino = (destino: Destino) => AsyncStorage.setItem(CHAVE, destino);
export const destinoInterno = (caminho: string): caminho is `/a/${string}` | '/notificacoes' => caminho.startsWith('/a/') || caminho === '/notificacoes';
/** Tela de dentro vale uma vez só: se a conta não tiver acesso a ela, não fica voltando. */
export async function lerDestino(): Promise<Destino | null> {
  const destino = (await AsyncStorage.getItem(CHAVE)) as Destino | null;
  if (destino && (destinoInterno(destino) || destino === '/criar-academia')) await esquecerDestino();
  return destino;
}
export const esquecerDestino = () => AsyncStorage.removeItem(CHAVE);
