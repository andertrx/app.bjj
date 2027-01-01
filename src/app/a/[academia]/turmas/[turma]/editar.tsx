import { useLocalSearchParams, useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { useProfessores, useTurma } from '@/dados/turmas';
import { FormularioTurma } from '@/telas/FormularioTurma';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

export default function EditarTurma() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { turma: id } = useLocalSearchParams<{ turma: string }>();
  const turma = useTurma(id);
  const unidades = useUnidades(academia.id);
  const professores = useProfessores(academia.id, pode('turmas.gerenciar'));
  if (!pode('turmas.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Editar turma" voltarPara={`/a/${academia.id}/turmas/${id}`}>
      <Consulta consulta={turma}>
        {(t) => <Consulta consulta={unidades}>{(u) => <Consulta consulta={professores}>{(p) => <FormularioTurma turma={t} unidades={u} professores={p} />}</Consulta>}</Consulta>}
      </Consulta>
    </Pagina>
  );
}
