import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useTema } from '@/tema/Tema';

type Props = {
  desenho: { cor: string; corAlternada?: string; corPonteira: string; corBordaPonteira?: string };
  /** Sem rótulo, é só enfeite: o nome está ao lado. */
  rotulo?: string;
  altura: number;
};

// Como a faixa: bem mais larga que a tela e presa à direita, onde ficam o nó e a ponta.
const L = 4000;
const A = 60;
const GOMO = 34;
const NO = L - 92;
// Um fio da trança: entra por baixo, cruza na diagonal e sai por cima.
const gomo = (x: number) => `M${x} 48 C${x + 6} 30 ${x + 24} 30 ${x + 30} 12 C${x + 46} 8 ${x + 60} 14 ${x + 62} 20 C${x + 56} 36 ${x + 38} 34 ${x + 32} 50 C${x + 20} 54 ${x + 6} 54 ${x} 48 Z`;
const FIOS = [14, 22, 30, 38, 46];

/** A corda de braço do muay thai (prajied): trança na cor do nível, nó e ponta desfiada. */
export function Corda({ desenho: d, rotulo, altura }: Props) {
  const { cores } = useTema();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View role={rotulo ? 'img' : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true} style={{ width: '100%', aspectRatio: 5.2, maxHeight: altura, overflow: 'hidden' }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="xMaxYMid slice" aria-hidden>
        <Defs>
          <LinearGradient id={`luz${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.1" stopColor="#fff" stopOpacity="0.22" />
            <Stop offset="0.5" stopColor="#fff" stopOpacity="0" />
            <Stop offset="0.95" stopColor="#000" stopOpacity="0.28" />
          </LinearGradient>
        </Defs>
        {/* Só os gomos que cabem numa tela larga */}
        {Array.from({ length: 70 }, (_, i) => {
          const caminho = gomo(NO - 40 - i * GOMO);
          return (
            <G key={i}>
              <Path d={caminho} fill={i % 2 === 1 && d.corAlternada ? d.corAlternada : d.cor} stroke={cores.bordaControle} strokeWidth={1.5} />
              <Path d={caminho} fill={`url(#luz${id})`} />
            </G>
          );
        })}
        {FIOS.map((y, i) => (
          <Path key={y} d={`M${NO + 12} ${24 + i * 3} Q${NO + 50} ${y - 2} ${L - 6} ${y}`} stroke={cores.bordaControle} strokeWidth={9.5} strokeLinecap="round" fill="none" />
        ))}
        {FIOS.map((y, i) => (
          <Path key={y} d={`M${NO + 12} ${24 + i * 3} Q${NO + 50} ${y - 2} ${L - 6} ${y}`} stroke={i % 2 === 1 && d.corBordaPonteira ? d.corBordaPonteira : d.corPonteira} strokeWidth={7} strokeLinecap="round" fill="none" />
        ))}
        <Rect x={NO} y={9} width={24} height={42} rx={10} fill={d.cor} stroke={cores.bordaControle} strokeWidth={1.5} />
        <Rect x={NO} y={9} width={24} height={42} rx={10} fill={`url(#luz${id})`} />
      </Svg>
    </View>
  );
}
