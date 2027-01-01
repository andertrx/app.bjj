import { Pressable } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';

// No celular, as animações rodam fora da linha principal do app. Na web, `animado.web.tsx` usa as do próprio navegador.
export const Vista = Animated.View;
export const Tocavel = Animated.createAnimatedComponent(Pressable);
export const curva = cubicBezier;
export const useMovimentoReduzido = useReducedMotion;
