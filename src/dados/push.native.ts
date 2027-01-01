import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { SituacaoPush } from './push';
import { chamar } from './supabase';

const GUARDADO = 'push.codigo';
// Vem do cadastro do app no serviço do Expo. Sem ele, o aparelho não consegue um código.
const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

export const codigoDoAparelho = () => AsyncStorage.getItem(GUARDADO);

export async function situacaoPush(): Promise<SituacaoPush> {
  if (!projectId) return 'indisponivel';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return (await codigoDoAparelho()) ? 'ligado' : 'desligado';
  return p.canAskAgain ? 'desligado' : 'negado';
}

async function registrar() {
  const { data: codigo } = await Notifications.getExpoPushTokenAsync({ projectId });
  const modelo = Platform.OS === 'android' ? Platform.constants.Model : Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'iPhone';
  await chamar('registrar_aparelho', { p_codigo: codigo, p_plataforma: Platform.OS, p_nome: modelo });
  const antes = await codigoDoAparelho();
  if (antes && antes !== codigo) await chamar('esquecer_aparelho', { p_codigo: antes });
  await AsyncStorage.setItem(GUARDADO, codigo);
}

export async function ligarPush(): Promise<SituacaoPush> {
  if (!projectId) return 'indisponivel';
  // No Android, o canal precisa existir antes do pedido de permissão.
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('avisos', { name: 'Avisos da academia', importance: Notifications.AndroidImportance.HIGH });
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? 'desligado' : 'negado';
  await registrar();
  return 'ligado';
}

export async function desligarPush(): Promise<void> {
  const codigo = await codigoDoAparelho();
  if (!codigo) return;
  await chamar('esquecer_aparelho', { p_codigo: codigo });
  await AsyncStorage.removeItem(GUARDADO);
}

export async function renovarPush(): Promise<void> {
  if ((await situacaoPush()) === 'ligado') await registrar();
}

export function useToqueEmNotificacao(pronto: boolean, abrir: (caminho: string) => void): void {
  const toque = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!pronto || !toque) return;
    const caminho = toque.notification.request.content.data?.caminho;
    Notifications.clearLastNotificationResponse();
    if (typeof caminho === 'string' && caminho.startsWith('/a/')) abrir(caminho);
  }, [pronto, toque, abrir]);
}
