import { Link, usePathname, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import type { Icone as TipoIcone } from './icones';
import { Texto } from './Texto';

export type ItemMenu = { href: string; titulo: string; icone: TipoIcone; /** Só ativo no endereço exato. */ exato?: boolean; /** Outros endereços que também acendem esta aba. */ tambem?: string[] };

function Aba({ href, titulo, icone: Icone, ativo }: ItemMenu & { ativo: boolean }) {
  const { cores } = useTema();
  const formato = useFormato();
  const [celular, computador] = [formato === 'celular', formato === 'computador'];
  const cor = ativo ? 'destaqueTexto' : 'textoSuave';
  return (
    <Link href={href as Href} replace={Platform.OS !== 'web'} asChild>
      <Pressable
        role="link"
        aria-label={titulo}
        aria-current={ativo ? 'page' : undefined}
        style={{
          flex: celular ? 1 : undefined,
          minHeight: celular ? 60 : 48,
          flexDirection: computador ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: computador ? 'flex-start' : 'center',
          gap: computador ? espaco.sm : 2,
          paddingHorizontal: computador ? espaco.sm : 2,
          paddingVertical: formato === 'tablet' ? espaco.xs : 0,
          borderRadius: raio.md,
          backgroundColor: ativo && !celular ? cores.destaqueSuave : 'transparent',
        }}>
        <Icone size={22} color={cores[cor]} strokeWidth={ativo ? 2.3 : 1.9} />
        <Texto variante={computador ? 'rotulo' : 'legenda'} cor={cor} maxFontSizeMultiplier={1.3} numberOfLines={1} style={formato === 'celular' && { fontSize: 12, letterSpacing: 0 }}>
          {titulo}
        </Texto>
      </Pressable>
    </Link>
  );
}

/** Mesmas rotas, três formatos: abas no celular, trilho no tablet, menu no computador. */
export function Navegacao({ itens, topo, children }: { itens: ItemMenu[]; topo?: ReactNode; children: ReactNode }) {
  const { cores } = useTema();
  const formato = useFormato();
  const margens = useSafeAreaInsets();
  const caminho = usePathname();
  const celular = formato === 'celular';
  const abas = itens.map((i) => <Aba key={i.href} {...i} ativo={caminho === i.href || [...(i.exato ? [] : [i.href]), ...(i.tambem ?? [])].some((h) => caminho === h || caminho.startsWith(`${h}/`))} />);
  return (
    <View style={{ flex: 1, flexDirection: celular ? 'column' : 'row-reverse', backgroundColor: cores.fundo }}>
      <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>{children}</View>
      <View
        role="navigation"
        aria-label="Principal"
        style={{
          flexDirection: celular ? 'row' : 'column',
          gap: celular ? 0 : espaco.xxs,
          width: celular ? undefined : formato === 'tablet' ? 92 : 240,
          padding: celular ? 0 : espaco.sm,
          paddingTop: celular ? 0 : margens.top + espaco.lg,
          paddingBottom: celular ? margens.bottom : espaco.md,
          backgroundColor: cores.superficie,
          borderColor: cores.borda,
          borderTopWidth: celular ? 1 : 0,
          borderRightWidth: celular ? 0 : 1,
        }}>
        {formato === 'computador' && topo}
        {/* Em tela baixa o menu não cabe inteiro: rola sozinho. */}
        {celular ? abas : <ScrollView contentContainerStyle={{ gap: espaco.xxs }}>{abas}</ScrollView>}
      </View>
    </View>
  );
}
