import AsyncStorage from '@react-native-async-storage/async-storage';

const CHAVE = 'convite-pendente';
/** Guarda o convite enquanto a pessoa cria a conta. */
export const guardarConvite = (codigo: string) => AsyncStorage.setItem(CHAVE, codigo);
export const lerConvite = () => AsyncStorage.getItem(CHAVE);
export const esquecerConvite = () => AsyncStorage.removeItem(CHAVE);
