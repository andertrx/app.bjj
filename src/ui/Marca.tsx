import { Image } from 'expo-image';
import { View } from 'react-native';

import { urlLogo } from '@/dados/acesso';
import { useTema } from '@/tema/Tema';
import { raio } from '@/tema/tokens';
import { iniciais } from './Basicos';
import { Texto } from './Texto';

/** Logo da academia, ou as iniciais sobre a cor dela. */
export function Marca({ nome, logo, tamanho = 48 }: { nome: string; logo: string | null; tamanho?: number }) {
  const { cores } = useTema();
  const url = urlLogo(logo);
  return (
    <View aria-hidden style={{ width: tamanho, height: tamanho, borderRadius: raio.cheio, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: url ? '#ffffff' : cores.destaque }}>
      {url ? (
        <Image source={url} style={{ width: tamanho, height: tamanho }} contentFit="contain" transition={0} />
      ) : (
        <Texto variante={tamanho > 56 ? 'subtitulo' : 'destaque'} cor="sobreDestaque" role="none" maxFontSizeMultiplier={1.2}>
          {iniciais(nome)}
        </Texto>
      )}
    </View>
  );
}
