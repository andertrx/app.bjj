import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useMinhaFicha } from '@/dados/familia';
import { Responder } from '@/telas/Saude';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

/** O questionário direto, para quem veio do aviso no início. */
export default function ResponderSaude() {
  const router = useRouter();
  const { academia, ehEquipe } = useAcademia();
  const { aluno: id } = useLocalSearchParams<{ aluno: string }>();
  const ficha = useMinhaFicha(id);
  const casa = `/a/${academia.id}${ehEquipe ? '/familia' : ''}`;
  const voltar = () => router.replace(casa as Href);
  const nome = ficha.data?.nome_social ?? ficha.data?.nome;
  return (
    <Pagina titulo={nome ? `Saúde de ${nome.split(' ')[0]}` : 'Saúde'} voltarPara={casa} estreita>
      <Consulta consulta={ficha}>{(f) => (f.cuida ? <Responder aluno={f.id} aoFechar={voltar} /> : <SemPermissao voltar={voltar} />)}</Consulta>
    </Pagina>
  );
}
