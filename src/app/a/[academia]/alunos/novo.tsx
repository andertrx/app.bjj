import { useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { FormularioAluno } from '@/telas/FormularioAluno';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

export default function NovoAluno() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const unidades = useUnidades(academia.id);
  if (!pode('alunos.editar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Novo aluno" voltarPara={`/a/${academia.id}/alunos`}>
      <Consulta consulta={unidades}>{(u) => <FormularioAluno unidades={u} />}</Consulta>
    </Pagina>
  );
}
