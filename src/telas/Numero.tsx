import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Contado } from '@/ui/Contado';
import { Degrade } from '@/ui/Degrade';
import type { Icone as TipoIcone } from '@/ui/icones';
import { Texto } from '@/ui/Texto';

/** Um total para ler. Quando o número leva a outra tela, use Indicador. */
export function Numero({ titulo, valor, detalhe, icone: Icone, principal, contar }: { titulo: string; valor: number | string; detalhe: string; icone: TipoIcone; principal?: boolean; /** Conta até o valor na primeira vez. */ contar?: boolean }) {
  const { cores } = useTema();
  const cor = principal ? { color: cores.sobrePainel } : null;
  return (
    <View style={{ flexGrow: 1, flexBasis: `${valor}`.length > 8 ? 190 : 150, minHeight: 148, padding: 18, gap: espaco.sm, justifyContent: 'space-between', borderRadius: raio.lg, overflow: 'hidden', backgroundColor: principal ? cores.painelAte : cores.superficie }}>
      {principal && <Degrade de={cores.painelDe} ate={cores.painelAte} />}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espaco.xs }}>
        <Texto variante="rotulo" cor="textoSuave" style={[{ flex: 1 }, cor]}>
          {titulo}
        </Texto>
        <Icone size={20} color={principal ? cores.sobrePainel : cores.texto} strokeWidth={1.8} />
      </View>
      <View>
        {contar ? (
          <Contado chave={titulo} valor={`${valor}`} variante="numero" numberOfLines={1} adjustsFontSizeToFit style={cor} />
        ) : (
          <Texto variante="numero" numberOfLines={1} adjustsFontSizeToFit style={cor}>
            {valor}
          </Texto>
        )}
        <Texto variante="legenda" cor="textoSuave" style={cor}>
          {detalhe}
        </Texto>
      </View>
    </View>
  );
}
