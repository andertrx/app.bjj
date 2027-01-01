import type { Icone as TipoIcone } from '@/ui/icones';
import { ActivityIndicator, View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio, TOQUE_MINIMO, type Cores } from '@/tema/tokens';
import { Texto } from './Texto';
import { Toque } from './Toque';

type Variante = 'primario' | 'secundario' | 'discreto' | 'perigo';
type Props = {
  titulo: string;
  aoTocar: () => void;
  variante?: Variante;
  icone?: TipoIcone;
  carregando?: boolean;
  desativado?: boolean;
  /** Ocupa toda a largura. */
  largo?: boolean;
  dica?: string;
  /** Nome completo para o leitor de tela, quando há vários botões iguais. */
  rotulo?: string;
};

const aparencia: Record<Variante, { fundo?: keyof Cores; texto: keyof Cores | 'branco'; borda?: keyof Cores }> = {
  primario: { fundo: 'destaque', texto: 'sobreDestaque' },
  secundario: { fundo: 'superficie', texto: 'texto', borda: 'bordaControle' },
  discreto: { texto: 'destaqueTexto' },
  perigo: { fundo: 'perigoSolido', texto: 'branco' },
};

export function Botao({ titulo, aoTocar, variante = 'primario', icone: Icone, carregando, desativado, largo, dica, rotulo = titulo }: Props) {
  const { cores } = useTema();
  const a = aparencia[variante];
  const parado = desativado || carregando;
  const corTexto = desativado ? cores.textoSuave : a.texto === 'branco' ? '#ffffff' : cores[a.texto];
  return (
    <Toque
      onPress={aoTocar}
      disabled={parado}
      aria-disabled={parado}
      aria-busy={carregando}
      accessibilityHint={dica}
      aria-label={rotulo}
      fundoSobre={variante === 'discreto' || variante === 'secundario' ? cores.elevado : undefined}
      style={{
        minHeight: TOQUE_MINIMO,
        paddingHorizontal: variante === 'discreto' ? espaco.sm : espaco.lg,
        paddingVertical: espaco.sm,
        borderRadius: raio.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: espaco.xs,
        alignSelf: largo ? 'stretch' : 'flex-start',
        backgroundColor: desativado ? cores.elevado : a.fundo ? cores[a.fundo] : 'transparent',
        borderWidth: a.borda && !desativado ? 1 : 0,
        borderColor: a.borda ? cores[a.borda] : undefined,
      }}>
      {carregando ? (
        <ActivityIndicator size="small" color={corTexto} />
      ) : Icone ? (
        <Icone size={20} color={corTexto} strokeWidth={2} />
      ) : null}
      <Texto variante="destaque" style={{ color: corTexto, flexShrink: 1 }}>
        {titulo}
      </Texto>
    </Toque>
  );
}

export function BotaoIcone({ icone: Icone, rotulo, aoTocar, desativado }: { icone: TipoIcone; rotulo: string; aoTocar: () => void; desativado?: boolean }) {
  const { cores } = useTema();
  return (
    <Toque
      onPress={aoTocar}
      disabled={desativado}
      aria-label={rotulo}
      fundoSobre={cores.elevado}
      style={{ width: TOQUE_MINIMO, height: TOQUE_MINIMO, borderRadius: raio.md, alignItems: 'center', justifyContent: 'center', opacity: desativado ? 0.4 : 1 }}>
      <View aria-hidden>
        <Icone size={22} color={cores.texto} />
      </View>
    </Toque>
  );
}
