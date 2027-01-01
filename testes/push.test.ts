import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { desligarPush, ligarPush, renovarPush, situacaoPush } from '@/dados/push';
import { sairDaConta } from '@/dados/sair';
import { chamar, supabase } from '@/dados/supabase';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'projeto' } } } } }));
jest.mock('@/dados/supabase', () => ({ chamar: jest.fn(async () => undefined), supabase: { auth: { signOut: jest.fn(async () => ({ error: null })) } } }));

const permitir = (granted: boolean, canAskAgain = true) => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted, canAskAgain } as never);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({ granted, canAskAgain } as never);
};
const chamadas = () => jest.mocked(chamar).mock.calls.map(([f, p]) => `${f} ${(p as { p_codigo: string }).p_codigo}`);
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(chamar).mockReset();
  jest.mocked(supabase.auth.signOut).mockClear();
});

test('permissão negada não registra nada', async () => {
  permitir(false, false);
  expect([await ligarPush(), await situacaoPush()]).toEqual(['negado', 'negado']);
  expect(chamadas()).toEqual([]);
});
test('ligar guarda o aparelho; desligar tira', async () => {
  permitir(true);
  expect(await situacaoPush()).toBe('desligado');
  expect(await ligarPush()).toBe('ligado');
  expect(await situacaoPush()).toBe('ligado');
  await desligarPush();
  expect(await situacaoPush()).toBe('desligado');
  expect(chamadas()).toEqual(['registrar_aparelho ExponentPushToken[um]', 'esquecer_aparelho ExponentPushToken[um]']);
});
test('código que mudou sozinho troca o antigo, e quem não ligou não é registrado ao abrir', async () => {
  permitir(true);
  await renovarPush();
  expect(chamadas()).toEqual([]);
  await ligarPush();
  jest.mocked(Notifications.getExpoPushTokenAsync).mockResolvedValueOnce({ data: 'ExponentPushToken[dois]' } as never);
  await renovarPush();
  expect(chamadas().slice(1)).toEqual(['registrar_aparelho ExponentPushToken[dois]', 'esquecer_aparelho ExponentPushToken[um]']);
});
test('sair da conta tira o aparelho antes, e funciona mesmo sem internet', async () => {
  permitir(true);
  await ligarPush();
  jest.mocked(chamar).mockRejectedValue(new Error('sem rede'));
  await sairDaConta();
  expect(chamadas().at(-1)).toBe('esquecer_aparelho ExponentPushToken[um]');
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(await situacaoPush()).toBe('desligado');
});
