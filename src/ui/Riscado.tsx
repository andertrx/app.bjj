import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';

/** Textura de riscos: marca o que ainda não aconteceu. */
export function Riscado({ cor, fundo = 'transparent' }: { cor: string; fundo?: string }) {
  const id = `r${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
            <Line x1="0.6" y1="0" x2="0.6" y2="5" stroke={cor} strokeWidth="1.2" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={fundo} />
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
