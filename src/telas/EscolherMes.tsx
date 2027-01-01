import { View } from 'react-native';

import { nomeDoMes, somarMeses } from '@/dados/validar';
import { BotaoIcone } from '@/ui/Botao';
import { ChevronLeft, ChevronRight } from '@/ui/icones';
import { Texto } from '@/ui/Texto';

export function EscolherMes({ mes, aoMudar }: { mes: string; aoMudar: (m: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <BotaoIcone icone={ChevronLeft} rotulo="Mês anterior" aoTocar={() => aoMudar(somarMeses(mes, -1))} />
      <Texto variante="destaque" centro role="status" style={{ flex: 1 }}>
        {nomeDoMes(mes)}
      </Texto>
      <BotaoIcone icone={ChevronRight} rotulo="Próximo mês" aoTocar={() => aoMudar(somarMeses(mes, 1))} />
    </View>
  );
}
