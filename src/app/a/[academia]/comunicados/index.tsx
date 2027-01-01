import { useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { alcance, descreverPublico, mostrarQuando, useComunicados, type Comunicado } from '@/dados/avisos';
import { useFormato } from '@/tema/Tema';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Megaphone, Plus } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';

function Lista({ itens }: { itens: Comunicado[] }) {
  const router = useRouter();
  const { academia } = useAcademia();
  return (
    <Cartao semPreenchimento>
      {itens.map((c, i) => (
        <Item
          key={c.id}
          titulo={c.titulo}
          detalhe={`${c.publicado_em ? alcance(c) : `Sai em ${mostrarQuando(c.publicar_em!)}`}\n${c.publicado_em ? `${mostrarQuando(c.publicado_em)}. ` : ''}${descreverPublico(c)}`}
          fim={c.retirado_em ? <Selo titulo="Retirado" /> : undefined}
          aoTocar={() => router.push(`/a/${academia.id}/comunicados/${c.id}` as Href)}
          ultimo={i === itens.length - 1}
        />
      ))}
    </Cartao>
  );
}

export default function Comunicados() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const celular = useFormato() === 'celular';
  const consulta = useComunicados(academia.id, pode('comunicados.enviar'));
  if (!pode('comunicados.enviar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  const escrever = () => router.push(`/a/${academia.id}/comunicados/escrever` as Href);
  return (
    <Pagina titulo="Comunicados" texto="O recado aparece no Início e em Avisos de quem você escolher." voltarPara={celular ? `/a/${academia.id}/ajustes` : undefined} acao={<Botao titulo="Escrever" icone={Plus} aoTocar={escrever} />}>
      <Consulta consulta={consulta}>
        {({ pages }) => {
          const todos = pages.flat();
          const agendados = todos.filter((c) => !c.publicado_em);
          const enviados = todos.filter((c) => c.publicado_em);
          if (todos.length === 0)
            return (
              <Cartao semPreenchimento>
                <Mensagem icone={Megaphone} titulo="Nenhum comunicado ainda" texto="Avise sobre seminários, mudanças de horário ou recados para uma turma." acao={{ titulo: 'Escrever o primeiro', aoTocar: escrever }} />
              </Cartao>
            );
          return (
            <>
              {agendados.length > 0 && (
                <Secao titulo="Agendados">
                  <Lista itens={agendados} />
                </Secao>
              )}
              {enviados.length > 0 && (
                <Secao titulo="Enviados">
                  <Lista itens={enviados} />
                </Secao>
              )}
            </>
          );
        }}
      </Consulta>
      {consulta.hasNextPage && <Botao titulo="Ver mais antigos" variante="secundario" largo carregando={consulta.isFetchingNextPage} aoTocar={() => void consulta.fetchNextPage()} />}
    </Pagina>
  );
}
