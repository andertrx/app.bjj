import { Text, type TextProps } from 'react-native';

import { useTema } from '@/tema/Tema';
import { tipografia, type Cores, type VarianteTexto } from '@/tema/tokens';

type Props = TextProps & { variante?: VarianteTexto; cor?: keyof Cores; centro?: boolean };

const TITULOS: VarianteTexto[] = ['titulo', 'subtitulo'];

export function Texto({ variante = 'corpo', cor = 'texto', centro, style, ...resto }: Props) {
  const { cores } = useTema();
  const numerico = variante === 'numero' || variante === 'numeroGigante';
  return (
    <Text
      role={TITULOS.includes(variante) ? 'heading' : undefined}
      aria-level={variante === 'titulo' ? 1 : variante === 'subtitulo' ? 2 : undefined}
      {...resto}
      style={[
        tipografia[variante],
        { color: cores[cor] },
        centro && { textAlign: 'center' },
        numerico && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}
