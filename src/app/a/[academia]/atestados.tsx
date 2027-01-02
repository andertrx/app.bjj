import { useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { situacaoAtestado, useAtestados } from '@/dados/atrasados';
import { FotoAluno } from '@/telas/FotoAluno';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { CircleCheck } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

export default function Atestados() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const base = `/a/${academia.id}`;
  const consulta = useAtestados(academia.id, pode('alunos.contato'));
  if (!pode('alunos.contato')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  return (
    <Pagina estreita titulo="Atestados" texto="Vencidos há até 90 dias e os que vencem em 15. Some daqui quando um atestado novo entra na ficha." voltarPara={base}>
      <Consulta consulta={consulta}>
        {(lista) => (
          <Cartao semPreenchimento>
            {lista.length === 0 && <Mensagem icone={CircleCheck} titulo="Tudo em dia" texto="Só aparecem atestados guardados na ficha com data de validade." />}
            {lista.map((a, i) => (
              <Item key={a.aluno} titulo={a.nome} detalhe={situacaoAtestado(a)} inicio={<FotoAluno nome={a.nome} foto={a.foto} />} fim={a.dias < 0 ? <Selo titulo="Vencido" tom="perigo" /> : undefined} aoTocar={() => router.push(`${base}/alunos/${a.aluno}` as Href)} ultimo={i === lista.length - 1} />
            ))}
          </Cartao>
        )}
      </Consulta>
    </Pagina>
  );
}
