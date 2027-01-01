import { useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { nomes, ocupacao, resumoHorarios, useTurmas } from '@/dados/turmas';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { LayoutGrid, Plus } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

export default function Turmas() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const turmas = useTurmas(academia.id);
  const varias = (useUnidades(academia.id).data?.length ?? 0) > 1;
  const nova = () => router.push(`/a/${academia.id}/turmas/nova` as Href);
  return (
    <Pagina titulo="Turmas" acao={pode('turmas.gerenciar') ? <Botao titulo="Nova turma" icone={Plus} aoTocar={nova} /> : undefined}>
      <Consulta consulta={turmas}>
        {(lista) =>
          lista.length === 0 ? (
            <Mensagem icone={LayoutGrid} titulo="Nenhuma turma ainda" texto="Crie a turma com dias e horários, e a agenda se monta sozinha." acao={pode('turmas.gerenciar') ? { titulo: 'Criar turma', aoTocar: nova } : undefined} />
          ) : (
            <Cartao semPreenchimento>
              {lista.map((t, i) => (
                <Item
                  key={t.id}
                  titulo={t.nome}
                  detalhe={`${resumoHorarios(t.horarios)}. ${nomes(t.professores)}${varias ? `. ${t.unidade}` : ''}. ${t.exige_reserva ? `${t.inscritos} ${t.inscritos === 1 ? 'inscrito' : 'inscritos'}` : ocupacao({ ...t, ocupadas: t.inscritos })}`}
                  fim={!t.ativa ? <Selo titulo="Desativada" /> : t.minha ? <Selo titulo="Sua turma" tom="info" /> : undefined}
                  aoTocar={() => router.push(`/a/${academia.id}/turmas/${t.id}` as Href)}
                  ultimo={i === lista.length - 1}
                />
              ))}
            </Cartao>
          )
        }
      </Consulta>
    </Pagina>
  );
}
