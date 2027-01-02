import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useMinhaFicha, useTreinos } from '@/dados/familia';
import { resumoHorarios } from '@/dados/turmas';
import { Presencas } from '@/telas/Presencas';
import { Cartao } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { CalendarCheck } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

/** Só os treinos de uma pessoa: a ficha completa tem muita coisa antes deles. */
export default function TreinosDaPessoa() {
  const router = useRouter();
  const { academia, ehEquipe } = useAcademia();
  const { aluno: id } = useLocalSearchParams<{ aluno: string }>();
  const ficha = useMinhaFicha(id);
  const treinos = useTreinos(academia.id);
  const nunca = treinos.data?.some((t) => t.id === id && t.ultimo === null);
  const nome = ficha.data?.nome_social ?? ficha.data?.nome;
  return (
    <Pagina titulo={nome && !ficha.data?.eu ? `Treinos de ${nome.split(' ')[0]}` : 'Seus treinos'} voltarPara={`/a/${academia.id}${ehEquipe ? '/familia' : ''}`}>
      <Consulta consulta={ficha}>
        {(f) => {
          const turmas = f.turmas.filter((t) => t.situacao === 'inscrito');
          return (
            <>
              {nunca && (
                <Cartao semPreenchimento>
                  <Mensagem
                    icone={CalendarCheck}
                    titulo="O primeiro treino ainda vem"
                    texto={
                      turmas.length === 0
                        ? 'Falta entrar em uma turma. Fale com a academia para escolher o horário.'
                        : `${turmas.map((t) => `${t.nome}: ${resumoHorarios(t.horarios)}`).join('. ')}. No dia da aula, o check-in aparece no Início. Depois que o professor confirma, o treino entra aqui.`
                    }
                    acao={{ titulo: 'Ver a agenda', aoTocar: () => router.push(`/a/${academia.id}/agenda` as Href) }}
                  />
                </Cartao>
              )}
              <Presencas aluno={f.id} />
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
