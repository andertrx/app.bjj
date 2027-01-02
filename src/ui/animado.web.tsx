import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

// Mesmas peças de `animado.tsx`, com as animações do navegador: a biblioteca usada no celular pesaria um quinto do carregamento.
type Quadro = { opacity?: number; transform?: Record<string, number>[] };
type Solto = Record<string, unknown>;

const tempo = (v: unknown) => (typeof v === 'number' ? `${v}ms` : v);
const quadro = ({ transform, ...resto }: Quadro) => ({ ...resto, ...(transform && { transform: transform.map((t) => Object.entries(t).map(([k, v]) => `${k}(${v}${k.startsWith('translate') ? 'px' : ''})`)).join(' ') }) });

// O React Native Web só aceita quadros registrados antes. São poucos e fixos, então cada um é registrado uma vez.
const registrados = new WeakMap<object, StyleProp<ViewStyle>>();
function registrar(quadros: Record<string, Quadro>): StyleProp<ViewStyle> {
  let pronto = registrados.get(quadros);
  if (!pronto) {
    pronto = StyleSheet.create({ q: { animationKeyframes: Object.fromEntries(Object.entries(quadros).map(([k, q]) => [k, quadro(q)])) } as ViewStyle }).q;
    registrados.set(quadros, pronto);
  }
  return pronto;
}

function paraWeb(estilo: unknown): StyleProp<ViewStyle> {
  const { animationName, animationDuration, animationDelay, transitionDuration, ...resto } = (StyleSheet.flatten(estilo as StyleProp<ViewStyle>) ?? {}) as Solto;
  return [
    { ...resto, ...(animationName ? { animationDuration: tempo(animationDuration), ...(animationDelay ? { animationDelay: tempo(animationDelay) } : null) } : null), ...(transitionDuration ? { transitionDuration: tempo(transitionDuration) } : null) } as ViewStyle,
    animationName ? registrar(animationName as Record<string, Quadro>) : null,
  ];
}

export function Vista({ style, ...resto }: ViewProps) {
  return <View {...resto} style={paraWeb(style)} />;
}
export function Tocavel({ style, ...resto }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return <Pressable {...resto} style={paraWeb(style)} />;
}
export const curva = (...p: [number, number, number, number]) => `cubic-bezier(${p.join(', ')})`;

const consulta = () => window.matchMedia('(prefers-reduced-motion: reduce)');
const ouvir = (mudou: () => void) => {
  const c = consulta();
  c.addEventListener('change', mudou);
  return () => c.removeEventListener('change', mudou);
};
export function useMovimentoReduzido(): boolean {
  return useSyncExternalStore(ouvir, () => consulta().matches, () => false);
}
