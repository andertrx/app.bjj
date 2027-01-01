import AsyncStorage from '@react-native-async-storage/async-storage';

const CHAVE = 'destino-pendente';
type Destino = `/convite/${string}` | `/matricula/${string}` | `/checkin/${string}`;
/** Guarda o link aberto (convite ou matrícula) enquanto a pessoa cria a conta. */
export const guardarDestino = (destino: Destino) => AsyncStorage.setItem(CHAVE, destino);
export const lerDestino = () => AsyncStorage.getItem(CHAVE) as Promise<Destino | null>;
export const esquecerDestino = () => AsyncStorage.removeItem(CHAVE);
