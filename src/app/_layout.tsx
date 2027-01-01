import '@/global.css';

import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { renovarPush, useToqueEmNotificacao } from '@/dados/push';
import { SessaoProvider, useSessao } from '@/dados/Sessao';
import { semInternet } from '@/dados/erros';
import { TemaProvider, useTema } from '@/tema/Tema';
import { AvisoProvider } from '@/ui/Sobreposicao';

function App() {
  const { cores, temaAtual, semMovimento } = useTema();
  const router = useRouter();
  const { usuario } = useSessao();
  useToqueEmNotificacao(usuario !== null, useCallback((caminho: string) => router.push(caminho as Href), [router]));
  useEffect(() => {
    if (usuario) void renovarPush().catch(() => undefined); // tenta de novo na próxima abertura
  }, [usuario]);
  // Sem isto, a navegação pinta de claro o fundo entre uma tela e outra, mesmo no tema escuro.
  const base = temaAtual === 'escuro' ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: cores.fundo }}>
      <StatusBar style={temaAtual === 'escuro' ? 'light' : 'dark'} />
      <ThemeProvider value={{ ...base, colors: { ...base.colors, background: cores.fundo, card: cores.superficie, text: cores.texto, border: cores.borda } }}>
        <AvisoProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo }, animation: semMovimento ? 'none' : 'default' }} />
        </AvisoProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

export default function Raiz() {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, networkMode: 'always', retry: (n, e) => n < 2 && semInternet(e) } } }),
  );
  const [prontas, falha] = useFonts({ Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const s = AppState.addEventListener('change', (e) => focusManager.setFocused(e === 'active'));
    return () => s.remove();
  }, []);

  // Se a fonte falhar, o app abre com a do aparelho em vez de travar.
  if (!prontas && !falha) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={cache}>
        <SessaoProvider>
          <TemaProvider>
            <App />
          </TemaProvider>
        </SessaoProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
