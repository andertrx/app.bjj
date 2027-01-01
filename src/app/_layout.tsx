import '@/global.css';

import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Casca } from '@/galeria/Casca';
import { TemaProvider, useTema } from '@/tema/Tema';
import { AvisoProvider } from '@/ui/Sobreposicao';

function App() {
  const { cores, temaAtual } = useTema();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: cores.fundo }}>
      <StatusBar style={temaAtual === 'escuro' ? 'light' : 'dark'} />
      <AvisoProvider>
        <Casca />
      </AvisoProvider>
    </GestureHandlerRootView>
  );
}

export default function Raiz() {
  const [prontas, falha] = useFonts({ Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold });
  // Se a fonte falhar, o app abre com a do aparelho em vez de travar.
  if (!prontas && !falha) return null;
  return (
    <SafeAreaProvider>
      <TemaProvider>
        <App />
      </TemaProvider>
    </SafeAreaProvider>
  );
}
