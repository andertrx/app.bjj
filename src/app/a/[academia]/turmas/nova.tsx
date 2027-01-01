import { useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { useProfessores } from '@/dados/turmas';
import { FormularioTurma } from '@/telas/FormularioTurma';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

export default function NovaTurma() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const unidades = useUnidades(academia.id);
  const professores = useProfessores(academia.id, pode('turmas.gerenciar'));
  if (!pode('turmas.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Nova turma" voltarPara={`/a/${academia.id}/turmas`}>
      <Consulta consulta={unidades}>{(u) => <Consulta consulta={professores}>{(p) => <FormularioTurma unidades={u} professores={p} />}</Consulta>}</Consulta>
    </Pagina>
  );
}
