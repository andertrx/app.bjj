import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Bloco } from './Estados';
import { useDentroDoCartao } from './superficie';

/** O lugar de um número de painel enquanto ele chega. `dinheiro`: valor comprido, que pede cartão mais largo. */
export function EsperaNumero({ dinheiro, minimo = 140, altura = 140 }: { dinheiro?: boolean; minimo?: number; altura?: number }) {
  const { cores } = useTema();
  const dentro = useDentroDoCartao();
  return (
    <View aria-hidden style={{ flexGrow: 1, flexBasis: dinheiro ? 190 : minimo, minHeight: altura, padding: 18, gap: espaco.sm, justifyContent: 'space-between', borderRadius: raio.lg, backgroundColor: dentro ? cores.fundo : cores.superficie }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Bloco largura="52%" altura={13} />
        <Bloco largura={34} altura={34} redondo />
      </View>
      <View style={{ gap: 10 }}>
        <Bloco largura="44%" altura={26} />
        <Bloco largura="66%" altura={11} />
      </View>
    </View>
  );
}

/** Vários de uma vez, na mesma grade dos prontos. Cada letra é um cartão: `d` para dinheiro, `n` para número simples. */
export function EsperaNumeros({ cartoes, espacoEntre = espaco.md, ...medidas }: { cartoes: string; espacoEntre?: number; minimo?: number; altura?: number }) {
  return (
    <View role="status" aria-label="Carregando" aria-busy style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacoEntre }}>
      {[...cartoes].map((c, i) => (
        <EsperaNumero key={i} dinheiro={c === 'd'} {...medidas} />
      ))}
    </View>
  );
}
