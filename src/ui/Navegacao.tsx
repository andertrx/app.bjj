import { Link, usePathname, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco, raio, TOQUE_MINIMO } from '@/tema/tokens';
import { Avatar } from './Basicos';
import { BotaoIcone } from './Botao';
import { Degrade } from './Degrade';
import { Moon, Sun, type Icone as TipoIcone } from './icones';
import { Texto } from './Texto';

export type ItemMenu = {
  href: string;
  titulo: string;
  icone: TipoIcone;
  /** Só ativo no endereço exato. */
  exato?: boolean;
  /** Outros endereços que também acendem esta aba. */
  tambem?: string[];
  /** Nas telas grandes, fica na coluna ao lado em vez do topo. */
  lado?: boolean;
};

const PILULA = 60;

function useAtivo() {
  const caminho = usePathname();
  return (i: Omit<ItemMenu, 'titulo' | 'icone'>) => caminho === i.href || [...(i.exato ? [] : [i.href]), ...(i.tambem ?? [])].some((h) => caminho === h || caminho.startsWith(`${h}/`));
}

/** Um destino do menu. `onde` muda o desenho: barra do celular, pílula no topo ou coluna ao lado. */
function Aba({ href, titulo, icone: Icone, ativo, onde }: ItemMenu & { ativo: boolean; onde: 'barra' | 'topo' | 'lado' }) {
  const { cores } = useTema();
  const estreito = useWindowDimensions().width < 360;
  const topo = onde === 'topo';
  return (
    <Link href={href as Href} replace={Platform.OS !== 'web'} asChild>
      <Pressable
        role="link"
        aria-label={titulo}
        aria-current={ativo ? 'page' : undefined}
        style={
          topo
            ? { height: TOQUE_MINIMO, paddingHorizontal: 17, justifyContent: 'center', borderRadius: raio.cheio, backgroundColor: ativo ? cores.solido : 'transparent' }
            : { flex: onde === 'barra' ? 1 : undefined, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3 }
        }>
        {!topo && (
          <View style={{ width: onde === 'barra' ? 52 : 42, height: onde === 'barra' ? 32 : 38, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', backgroundColor: ativo ? cores.solido : 'transparent' }}>
            <Icone size={20} color={ativo ? cores.sobreSolido : cores.texto} strokeWidth={1.8} />
          </View>
        )}
        <Texto
          variante={topo ? 'destaque' : 'legenda'}
          cor={topo ? (ativo ? 'sobreSolido' : 'texto') : ativo ? 'texto' : 'textoSuave'}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          style={topo ? null : { fontSize: estreito ? 10.5 : 11.5, lineHeight: 15, letterSpacing: -0.2 }}>
          {titulo}
        </Texto>
      </Pressable>
    </Link>
  );
}

type Props = {
  itens: ItemMenu[];
  /** Logo e nome, no canto das telas grandes. */
  topo?: ReactNode;
  /** Atalhos ao lado do tema, nas telas grandes. */
  ferramentas?: ReactNode;
  /** Quem está usando: leva à conta, nas telas grandes. */
  pessoa?: { nome: string; detalhe: string; href: string; tambem?: string[] };
  children: ReactNode;
};

/** Mesmas rotas, dois formatos: barra embaixo no celular; topo e coluna ao lado nas telas grandes. */
export function Navegacao({ itens, topo, ferramentas, pessoa, children }: Props) {
  const { cores, temaAtual, mudar } = useTema();
  const formato = useFormato();
  const margens = useSafeAreaInsets();
  const ativo = useAtivo();
  const celular = formato === 'celular';
  const computador = formato === 'computador';
  const lado = celular ? [] : itens.filter((i) => i.lado);
  const pilula = { height: PILULA, borderRadius: raio.cheio, flexDirection: 'row', alignItems: 'center', backgroundColor: cores.superficie } as const;
  // As telas ficam sempre no mesmo lugar da árvore: virar o tablet não perde o que estava sendo digitado.
  return (
    <View style={{ flex: 1, backgroundColor: cores.moldura, padding: computador ? espaco.md : 0 }}>
      <View style={{ flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: cores.fundo, borderRadius: computador ? raio.xl : 0 }}>
        {!celular && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm, paddingHorizontal: computador ? 20 : espaco.md, paddingTop: margens.top + (computador ? 20 : espaco.md), paddingBottom: espaco.xs, zIndex: 2 }}>
            {topo && <View style={[pilula, { paddingLeft: espaco.xs, paddingRight: computador ? espaco.lg : espaco.xs, gap: 10, maxWidth: 230 }]}>{topo}</View>}
            <View role="navigation" aria-label="Principal" style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
              <View style={[pilula, { maxWidth: '100%', overflow: 'hidden' }]}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 6, gap: computador ? espaco.xxs : 0 }}>
                  {itens.filter((i) => !i.lado).map((i) => (
                    <Aba key={i.href} {...i} ativo={ativo(i)} onde="topo" />
                  ))}
                </ScrollView>
              </View>
            </View>
            <View style={[pilula, { paddingHorizontal: 6 }]}>
              {ferramentas}
              <BotaoIcone icone={temaAtual === 'escuro' ? Sun : Moon} rotulo={temaAtual === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} aoTocar={() => mudar({ tema: temaAtual === 'escuro' ? 'claro' : 'escuro' })} />
            </View>
            {pessoa && (
              <Link href={pessoa.href as Href} replace={Platform.OS !== 'web'} asChild>
                <Pressable role="link" aria-label={`Conta de ${pessoa.nome}`} aria-current={ativo(pessoa) ? 'page' : undefined} style={{ ...pilula, gap: 10, paddingLeft: espaco.xs, paddingRight: computador ? 20 : espaco.xs }}>
                  <Avatar nome={pessoa.nome} />
                  {computador && (
                    <View style={{ maxWidth: 120 }}>
                      <Texto variante="destaque" numberOfLines={1}>
                        {pessoa.nome.split(' ')[0]}
                      </Texto>
                      <Texto variante="legenda" cor="textoSuave" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16 }}>
                        {pessoa.detalhe}
                      </Texto>
                    </View>
                  )}
                </Pressable>
              </Link>
            )}
          </View>
        )}
        <View style={{ flex: 1, minHeight: 0, flexDirection: 'row' }}>
          {lado.length > 0 && (
            <View role="navigation" aria-label="Mais áreas" style={{ paddingLeft: computador ? 20 : espaco.md, paddingTop: espaco.md, paddingBottom: margens.bottom + espaco.md }}>
              {/* Em tela baixa a coluna não cabe inteira: rola sozinha. */}
              <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0, width: 88, borderRadius: 30, backgroundColor: cores.superficie }} contentContainerStyle={{ paddingVertical: 10, gap: 2 }}>
                {lado.map((i) => (
                  <Aba key={i.href} {...i} ativo={ativo(i)} onde="lado" />
                ))}
              </ScrollView>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>{children}</View>
        </View>
        {celular && (
          <View role="navigation" aria-label="Principal" style={{ paddingHorizontal: espaco.xs, paddingBottom: Math.max(margens.bottom, espaco.xs) }}>
            {/* O conteúdo some aos poucos atrás da barra, sem corte seco. */}
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -28, height: 28 }}>
              <Degrade vertical de={cores.fundo} ate={cores.fundo} opacidade={[0, 1]} />
            </View>
            <View style={{ flexDirection: 'row', padding: 6, borderRadius: raio.xl, backgroundColor: cores.superficie, boxShadow: cores.sombra }}>
              {itens.map((i) => (
                <Aba key={i.href} {...i} ativo={ativo(i)} onde="barra" />
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}
