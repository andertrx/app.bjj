import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Texto } from './Texto';
import { Vista } from './animado';

const girar = { '0%': { transform: [{ rotate: '0deg' }] }, '100%': { transform: [{ rotate: '360deg' }] } };
const surgir = { '0%': { opacity: 0 }, '100%': { opacity: 1 } };

/** No celular, a imagem de abertura do aparelho cobre o começo; esta aparece se os dados demorarem. Na web, veja `Abertura.web.tsx`. */
export function Abertura() {
  const { cores, semMovimento } = useTema();
  return (
    <View role="status" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco.lg, backgroundColor: cores.fundo }}>
      <Vista style={[{ alignItems: 'center', gap: espaco.lg }, !semMovimento && { animationName: surgir, animationDuration: 300, animationDelay: 280, animationFillMode: 'both' }]}>
        <Vista
          style={[
            { width: 56, height: 56, borderRadius: raio.cheio, borderWidth: 3, borderColor: cores.borda, borderTopColor: cores.destaque },
            !semMovimento && { animationName: girar, animationDuration: 1100, animationIterationCount: 'infinite', animationTimingFunction: 'linear' },
          ]}
        />
        <Texto variante="rotulo" cor="textoSuave">
          Carregando
        </Texto>
      </Vista>
    </View>
  );
}

export const useFimDaAbertura = () => undefined;
