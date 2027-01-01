import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Platform, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '@/tema/Tema';
import { movimento } from '@/tema/tokens';
import { curva, Tocavel } from './animado';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Cor de fundo quando o mouse está em cima (web). */
  fundoSobre?: string;
  vibrar?: boolean;
};

/** Base de tudo que é tocável: resposta imediata ao toque e vibração opcional. */
export function Toque({ children, style, fundoSobre, vibrar, onPress, disabled, ...resto }: Props) {
  const { semMovimento } = useTema();
  const [apertado, setApertado] = useState(false);
  const [sobre, setSobre] = useState(false);

  return (
    <Tocavel
      role="button"
      disabled={disabled}
      pressRetentionOffset={16}
      {...resto}
      onPressIn={() => setApertado(true)}
      onPressOut={() => setApertado(false)}
      onHoverIn={() => setSobre(true)}
      onHoverOut={() => setSobre(false)}
      onPress={(e) => {
        if (vibrar && Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      style={[
        style,
        sobre && !disabled && fundoSobre ? { backgroundColor: fundoSobre } : null,
        semMovimento
          ? { opacity: apertado ? 0.75 : 1 }
          : {
              transform: [{ scale: apertado ? 0.97 : 1 }],
              transitionProperty: 'transform',
              transitionDuration: movimento.toque,
              transitionTimingFunction: curva(...movimento.curva),
            },
      ]}>
      {children}
    </Tocavel>
  );
}
