import '@/global.css';

import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { renovarPush, useToqueEmNotificacao } from '@/dados/push';
import { SessaoProvider, useSessao } from '@/dados/Sessao';
import { semInternet } from '@/dados/erros';
import { TemaProvider, useTema } from '@/tema/Tema';
import { useFimDaAbertura } from '@/ui/Abertura';
import { AvisoProvider } from '@/ui/Sobreposicao';

function App() {
  const { cores, temaAtual, semMovimento } = useTema();
  const router = useRouter();
  const { usuario } = useSessao();
  useFimDaAbertura();
  useToqueEmNotificacao(usuario !== null, useCallback((caminho: string) => router.push(caminho as Href), [router]));
  useEffect(() => {
    if (usuario) void renovarPush().catch(() => undefined); // tenta de novo na próxima abertura
  }, [usuario]);
  // Sem isto, a navegação pinta de claro o fundo entre uma tela e outra, mesmo no tema escuro.
  const base = temaAtual === 'escuro' ? DarkTheme : DefaultTheme;
  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      <StatusBar style={temaAtual === 'escuro' ? 'light' : 'dark'} />
      <ThemeProvider value={{ ...base, colors: { ...base.colors, background: cores.fundo, card: cores.superficie, text: cores.texto, border: cores.borda } }}>
        <AvisoProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo }, animation: semMovimento ? 'none' : 'default' }} />
        </AvisoProvider>
      </ThemeProvider>
    </View>
  );
}

export default function Raiz() {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, networkMode: 'always', retry: (n, e) => n < 2 && semInternet(e) } } }),
  );
  const [prontas, falha] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const s = AppState.addEventListener('change', (e) => focusManager.setFocused(e === 'active'));
    return () => s.remove();
  }, []);

  // Até aqui a tela de abertura continua por cima. Se a fonte falhar, o app abre com a do aparelho em vez de travar.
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
