import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** Preenche o espaço de quem o contém com uma cor que passa para outra. */
export function Degrade({ de, ate, opacidade = [1, 1], vertical }: { de: string; ate: string; opacidade?: [number, number]; vertical?: boolean }) {
  const id = `d${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={vertical ? '0' : '1'} y2="1">
            <Stop offset="0" stopColor={de} stopOpacity={opacidade[0]} />
            <Stop offset="1" stopColor={ate} stopOpacity={opacidade[1]} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
