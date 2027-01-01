import { useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { useSemPlano } from '@/dados/financeiro';
import { Avatar, Cartao, Item } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Check } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

export default function SemPlano() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const voltar = `/a/${academia.id}/financeiro`;
  const consulta = useSemPlano(academia.id);
  if (!pode('financeiro.contratos')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina titulo="Alunos sem plano" texto="Abra a ficha para aplicar um plano." voltarPara={voltar}>
      <Cartao semPreenchimento>
        <Consulta consulta={consulta} linhas={4}>
          {(l) => (l.length === 0 ? <Mensagem icone={Check} titulo="Todos com plano" texto="Cada aluno ativo já tem um plano." /> : l.map((a, i) => <Item key={a.id} titulo={a.nome} inicio={<Avatar nome={a.nome} />} aoTocar={() => router.push(`/a/${academia.id}/alunos/${a.id}` as Href)} ultimo={i === l.length - 1} />))}
        </Consulta>
      </Cartao>
    </Pagina>
  );
}
