import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { fimDaAula, nomes, ocupacao, type Aula } from '@/dados/turmas';
import { Item, Selo } from '@/ui/Basicos';
import { Texto } from '@/ui/Texto';

export function seloDaAula(a: Aula) {
  if (a.situacao === 'cancelada') return <Selo titulo="Cancelada" tom="perigo" />;
  if (a.terminou) return <Selo titulo="Encerrada" />;
  if (a.ocupadas >= a.vagas) return <Selo titulo="Lotada" tom="alerta" />;
  return undefined;
}

export function LinhaAula({ aula, ultimo, comUnidade }: { aula: Aula; ultimo: boolean; comUnidade: boolean }) {
  const router = useRouter();
  const { academia } = useAcademia();
  return (
    <Item
      titulo={aula.turma}
      detalhe={`${nomes(aula.professores)}${aula.substituta ? ' (substituto)' : ''}. ${aula.situacao === 'cancelada' ? (aula.motivo ?? 'Aula cancelada') : ocupacao(aula)}${comUnidade ? `. ${aula.unidade}` : ''}`}
      inicio={
        <View style={{ width: 52 }}>
          <Texto variante="destaque">{aula.hora}</Texto>
          <Texto variante="legenda" cor="textoSuave">
            {fimDaAula(aula)}
          </Texto>
        </View>
      }
      fim={seloDaAula(aula)}
      aoTocar={() => router.push(`/a/${academia.id}/agenda/${aula.id}` as Href)}
      ultimo={ultimo}
    />
  );
}
