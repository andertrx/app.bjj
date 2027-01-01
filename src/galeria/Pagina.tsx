import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Texto } from '@/ui/Texto';

export function Pagina({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  const { cores } = useTema();
  const celular = useFormato() === 'celular';
  const margens = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: cores.fundo }}
      contentContainerStyle={{ width: '100%', maxWidth: 1040, alignSelf: 'center', padding: celular ? espaco.md : espaco.xl, paddingTop: margens.top + (celular ? espaco.lg : espaco.xl), paddingBottom: espaco.xxxl, gap: espaco.xl }}>
      <View style={{ gap: espaco.xs }}>
        <Texto variante="titulo">{titulo}</Texto>
        <Texto cor="textoSuave" style={{ maxWidth: 620 }}>
          {texto}
        </Texto>
      </View>
      {children}
    </ScrollView>
  );
}

export function Secao({ titulo, texto, children }: { titulo: string; texto?: string; children: ReactNode }) {
  return (
    <View style={{ gap: espaco.md }}>
      <View style={{ gap: espaco.xxs }}>
        <Texto variante="subtitulo">{titulo}</Texto>
        {texto && (
          <Texto variante="rotulo" cor="textoSuave" style={{ maxWidth: 620 }}>
            {texto}
          </Texto>
        )}
      </View>
      {children}
    </View>
  );
}
