import type { Icone as TipoIcone } from '@/ui/icones';
import { ActivityIndicator, View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio, TOQUE_MINIMO, type Cores } from '@/tema/tokens';
import { useDentroDoCartao } from './superficie';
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

const aparencia: Record<Variante, { fundo?: keyof Cores | 'suave'; texto: keyof Cores | 'branco' }> = {
  primario: { fundo: 'solido', texto: 'sobreSolido' },
  secundario: { fundo: 'suave', texto: 'texto' },
  discreto: { texto: 'destaqueTexto' },
  perigo: { fundo: 'perigoSolido', texto: 'branco' },
};

export function Botao({ titulo, aoTocar, variante = 'primario', icone: Icone, carregando, desativado, largo, dica, rotulo = titulo }: Props) {
  const { cores } = useTema();
  const a = aparencia[variante];
  // Cinza dentro do cartão branco; sobre o fundo cinza, branco.
  const suave = useDentroDoCartao() ? cores.elevado : cores.superficie;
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
      fundoSobre={variante === 'discreto' ? cores.elevado : variante === 'secundario' ? cores.borda : undefined}
      style={{
        minHeight: TOQUE_MINIMO,
        paddingHorizontal: variante === 'discreto' ? espaco.sm : espaco.lg,
        paddingVertical: espaco.sm,
        borderRadius: raio.controle,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: espaco.xs,
        alignSelf: largo ? 'stretch' : 'flex-start',
        backgroundColor: desativado ? cores.elevado : a.fundo === 'suave' ? suave : a.fundo ? cores[a.fundo] : 'transparent',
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
      style={{ width: TOQUE_MINIMO, height: TOQUE_MINIMO, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', opacity: desativado ? 0.4 : 1 }}>
      <View aria-hidden>
        <Icone size={22} color={cores.texto} />
      </View>
    </Toque>
  );
}
