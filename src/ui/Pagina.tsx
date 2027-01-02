import { useRouter, type Href } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { BotaoIcone } from './Botao';
import { ArrowLeft } from './icones';
import { Texto } from './Texto';

type Props = {
  titulo: string;
  texto?: string;
  children: ReactNode;
  /** Mostra a seta e diz para onde ir quando não há tela anterior. */
  voltarPara?: string;
  /** Coluna estreita, para formulários. */
  estreita?: boolean;
  acao?: ReactNode;
  /** No meio da altura, no computador: para entrar e criar conta. */
  centrada?: boolean;
};

export function Pagina({ titulo, texto, children, voltarPara, estreita, acao, centrada }: Props) {
  const { cores } = useTema();
  const formato = useFormato();
  const celular = formato === 'celular';
  const margens = useSafeAreaInsets();
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS === 'web') document.title = titulo;
  }, [titulo]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: cores.fundo }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: '100%',
          maxWidth: estreita ? 560 : 1560,
          alignSelf: 'center',
          padding: celular ? espaco.md : espaco.lg,
          paddingTop: celular ? margens.top + espaco.lg : espaco.lg,
          paddingBottom: margens.bottom + espaco.xxxl,
          gap: espaco.lg,
          ...(centrada && formato === 'computador' ? { flexGrow: 1, justifyContent: 'center', maxWidth: 440 } : null),
        }}>
        <View style={{ gap: espaco.xs }}>
          {voltarPara && (
            <View style={{ marginLeft: -espaco.sm }}>
              <BotaoIcone icone={ArrowLeft} rotulo="Voltar" aoTocar={() => router.replace(voltarPara as Href)} />
            </View>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.sm }}>
            <Texto variante={formato === 'computador' && !estreita ? 'tituloGrande' : 'titulo'} style={{ flexGrow: 1, flexShrink: 1 }}>
              {titulo}
            </Texto>
            {acao}
          </View>
          {texto && (
            <Texto cor="textoSuave" style={{ maxWidth: 620 }}>
              {texto}
            </Texto>
          )}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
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
