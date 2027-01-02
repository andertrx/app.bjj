import AsyncStorage from '@react-native-async-storage/async-storage';

/** Por qual botão da página de venda a pessoa chegou. Só muda os textos: o que cada um acessa é decidido no servidor. */
export type Area = 'aluno' | 'equipe' | 'dono';
const CHAVE = 'area-de-entrada';
export const areaDe = (v: unknown): Area | null => (v === 'aluno' || v === 'equipe' || v === 'dono' ? v : null);
export const guardarArea = (area: Area) => AsyncStorage.setItem(CHAVE, area);
export const lerArea = async () => areaDe(await AsyncStorage.getItem(CHAVE));
