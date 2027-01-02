import { useLocalSearchParams, useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { useInteressados } from '@/dados/interessados';
import { FormularioAluno } from '@/telas/FormularioAluno';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

export default function NovoAluno() {
  const router = useRouter();
  const { interessado } = useLocalSearchParams<{ interessado?: string }>();
  const { academia, pode } = useAcademia();
  const unidades = useUnidades(academia.id);
  const comInteressado = Boolean(interessado) && pode('interessados.gerenciar');
  const interessados = useInteressados(academia.id, comInteressado);
  if (!pode('alunos.editar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Novo aluno" texto={comInteressado ? 'Ao cadastrar, sai da lista de interessados. Se o aluno for criança, troque o nome pelo dela.' : undefined} voltarPara={`/a/${academia.id}/${comInteressado ? 'interessados' : 'alunos'}`}>
      <Consulta consulta={unidades}>
        {(u) => (comInteressado ? <Consulta consulta={interessados}>{(d) => <FormularioAluno unidades={u} interessado={d.abertos.find((i) => i.id === interessado)} />}</Consulta> : <FormularioAluno unidades={u} />)}
      </Consulta>
    </Pagina>
  );
}
