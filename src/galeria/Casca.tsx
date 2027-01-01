import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { CircleDashed, Layers, Palette, RectangleEllipsis, Smartphone, type Icone as TipoIcone } from '@/ui/icones';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Texto } from '@/ui/Texto';

const abas = [
  { nome: 'base', href: '/', titulo: 'Base', icone: Palette },
  { nome: 'faixas', href: '/faixas', titulo: 'Faixas', icone: RectangleEllipsis },
  { nome: 'pecas', href: '/pecas', titulo: 'Peças', icone: Layers },
  { nome: 'estados', href: '/estados', titulo: 'Estados', icone: CircleDashed },
  { nome: 'telas', href: '/telas', titulo: 'Telas', icone: Smartphone },
] as const;

type AbaProps = Omit<TabTriggerSlotProps, 'ref'> & { titulo: string; icone: TipoIcone; formato: ReturnType<typeof useFormato> };

function Aba({ titulo, icone: Icone, formato, isFocused, ...resto }: AbaProps) {
  const { cores } = useTema();
  const celular = formato === 'celular';
  const cor = isFocused ? 'destaqueTexto' : 'textoSuave';
  return (
    <Pressable
      {...resto}
      role="link"
      aria-label={titulo}
      aria-current={isFocused ? 'page' : undefined}
      style={{
        flex: celular ? 1 : undefined,
        minHeight: celular ? 60 : 48,
        flexDirection: formato === 'computador' ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: formato === 'computador' ? 'flex-start' : 'center',
        gap: formato === 'computador' ? espaco.sm : 2,
        paddingHorizontal: formato === 'computador' ? espaco.sm : 2,
        paddingVertical: formato === 'tablet' ? espaco.xs : 0,
        borderRadius: raio.md,
        backgroundColor: isFocused && !celular ? cores.destaqueSuave : 'transparent',
      }}>
      <Icone size={22} color={cores[cor]} strokeWidth={isFocused ? 2.3 : 1.9} />
      <Texto variante={formato === 'computador' ? 'rotulo' : 'legenda'} cor={cor} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {titulo}
      </Texto>
    </Pressable>
  );
}

/** Mesmas rotas, três formatos: abas no celular, trilho no tablet, menu no computador. */
export function Casca() {
  const { cores } = useTema();
  const formato = useFormato();
  const margens = useSafeAreaInsets();
  const celular = formato === 'celular';

  return (
    <Tabs style={{ flex: 1, flexDirection: celular ? 'column' : 'row-reverse' }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        role="navigation"
        aria-label="Principal"
        style={{
          flexDirection: celular ? 'row' : 'column',
          justifyContent: 'flex-start',
          gap: celular ? 0 : espaco.xxs,
          width: celular ? undefined : formato === 'tablet' ? 92 : 232,
          padding: celular ? 0 : espaco.sm,
          paddingTop: celular ? 0 : margens.top + espaco.lg,
          paddingBottom: celular ? margens.bottom : espaco.md,
          backgroundColor: cores.superficie,
          borderColor: cores.borda,
          borderTopWidth: celular ? 1 : 0,
          borderRightWidth: celular ? 0 : 1,
        }}>
        {abas.map((a) => (
          <TabTrigger key={a.nome} name={a.nome} href={a.href} asChild>
            <Aba titulo={a.titulo} icone={a.icone} formato={formato} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}
