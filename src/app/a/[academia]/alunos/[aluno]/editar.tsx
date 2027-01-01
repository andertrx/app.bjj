import { useLocalSearchParams, useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useAluno } from '@/dados/alunos';
import { useUnidades } from '@/dados/consultas';
import { FormularioAluno } from '@/telas/FormularioAluno';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

export default function EditarAluno() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { aluno: id } = useLocalSearchParams<{ aluno: string }>();
  const unidades = useUnidades(academia.id);
  const aluno = useAluno(id);
  if (!pode('alunos.editar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Editar aluno" voltarPara={`/a/${academia.id}/alunos/${id}`}>
      <Consulta consulta={aluno}>{(a) => <Consulta consulta={unidades}>{(u) => <FormularioAluno aluno={a} unidades={u} />}</Consulta>}</Consulta>
    </Pagina>
  );
}
