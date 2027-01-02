import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { nomeEstado, type MinhaAula } from '@/dados/familia';
import { fimDaAula, nomes, ocupacao, type Aula } from '@/dados/turmas';
import { useFormato } from '@/tema/Tema';
import { Item, Selo } from '@/ui/Basicos';
import { Texto } from '@/ui/Texto';

/** "Caio: Reservado. Lia: Na espera" */
export const daFamilia = (aula: string, minhas: MinhaAula[] = []) =>
  minhas
    .filter((m) => m.aula_id === aula)
    .map((m) => `${m.nome.split(' ')[0]}: ${nomeEstado[m.estado].toLowerCase()}`)
    .join('. ');

export function seloDaAula(a: Aula) {
  if (a.situacao === 'cancelada') return <Selo titulo="Cancelada" tom="perigo" />;
  if (a.pode_chamar && a.terminou && !a.chamada_encerrada) return <Selo titulo="Chamada aberta" tom="alerta" />;
  if (a.terminou || a.chamada_encerrada) return <Selo titulo="Encerrada" />;
  if (a.ocupadas >= a.vagas) return <Selo titulo="Lotada" tom="alerta" />;
  return undefined;
}

export function LinhaAula({ aula, ultimo, comUnidade, minhas }: { aula: Aula; minhas?: MinhaAula[]; ultimo: boolean; comUnidade: boolean }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const estreita = useFormato() !== 'computador';
  const selo = seloDaAula(aula);
  return (
    <Item
      titulo={aula.turma}
      detalhe={`${daFamilia(aula.id, minhas) ? `${daFamilia(aula.id, minhas)}. ` : ''}${nomes(aula.professores)}${aula.substituta ? ' (substituto)' : ''}. ${aula.situacao === 'cancelada' ? (aula.motivo ?? 'Aula cancelada') : (aula.presentes > 0 ? `${aula.presentes} ${aula.presentes === 1 ? 'presente' : 'presentes'}` : ocupacao(aula))}${comUnidade ? `. ${aula.unidade}` : ''}`}
      inicio={
        <View style={{ width: 52 }}>
          <Texto variante="destaque">{aula.hora}</Texto>
          <Texto variante="legenda" cor="textoSuave">
            {fimDaAula(aula)}
          </Texto>
        </View>
      }
      fim={estreita ? undefined : selo}
      abaixo={estreita ? selo : undefined}
      aoTocar={() => router.push(`/a/${academia.id}/agenda/${aula.id}` as Href)}
      ultimo={ultimo}
    />
  );
}
