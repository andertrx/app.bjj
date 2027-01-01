import { View } from 'react-native';

import { Texto } from '@/ui/Texto';

/** Rótulo pequeno em cima, valor embaixo. Some quando não há valor. */
export function Linha({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  if (!valor) return null;
  return (
    <View>
      <Texto variante="legenda" cor="textoSuave">
        {rotulo}
      </Texto>
      <Texto selectable>{valor}</Texto>
    </View>
  );
}
