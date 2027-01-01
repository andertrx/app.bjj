import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { alcance, descreverPublico, mostrarQuando, useComunicado, type ComunicadoCompleto } from '@/dados/avisos';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Linha } from '@/telas/Linha';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const MOSTRAR = 20;

function Detalhe({ c }: { c: ComunicadoCompleto }) {
  const router = useRouter();
  const { academia, veAlunos } = useAcademia();
  const { executar, executando } = useAcao();
  const [retirar, setRetirar] = useState(false);
  const [todos, setTodos] = useState(false);
  const lista = `/a/${academia.id}/comunicados`;
  const agendado = !c.publicado_em;
  const quem = todos ? c.quem : c.quem.slice(0, MOSTRAR);
  return (
    <>
      <Cartao>
        <Texto selectable>{c.texto}</Texto>
      </Cartao>
      <Cartao>
        <Linha rotulo="Para" valor={descreverPublico(c)} />
        <Linha rotulo={agendado ? 'Sai em' : 'Enviado em'} valor={mostrarQuando((c.publicado_em ?? c.publicar_em)!)} />
        <Linha rotulo="Por" valor={c.por} />
        {!agendado && <Linha rotulo="Alcance" valor={alcance(c)} />}
        {c.retirado_em && <Linha rotulo="Retirado em" valor={mostrarQuando(c.retirado_em)} />}
      </Cartao>
      {agendado && <Botao titulo="Editar" variante="secundario" aoTocar={() => router.push(`${lista}/escrever?id=${c.id}` as Href)} />}
      {!c.retirado_em && <Botao titulo={agendado ? 'Cancelar envio' : 'Retirar comunicado'} variante="secundario" carregando={executando} aoTocar={() => setRetirar(true)} />}
      {c.quem.length > 0 && (
        <Secao titulo="Quem recebeu">
          <Cartao semPreenchimento>
            {quem.map((q, i) => (
              <Item key={`${q.nome}${i}`} titulo={q.nome} detalhe={q.lido_em ? `Leu em ${mostrarQuando(q.lido_em)}` : undefined} fim={q.lido_em ? undefined : <Selo titulo="Não leu" />} ultimo={i === quem.length - 1} />
            ))}
          </Cartao>
          {quem.length < c.quem.length && <Botao titulo={`Ver todos (${c.quem.length})`} variante="secundario" aoTocar={() => setTodos(true)} />}
        </Secao>
      )}
      {c.sem_acesso.length > 0 && (
        <Secao titulo="Não foi possível avisar" texto="Nem o aluno nem o responsável tem acesso ao app. Convide pela ficha do aluno.">
          <Cartao semPreenchimento>
            {c.sem_acesso.map((a, i) => (
              <Item key={a.id} titulo={a.nome} aoTocar={veAlunos ? () => router.push(`/a/${academia.id}/alunos/${a.id}` as Href) : undefined} ultimo={i === c.sem_acesso.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
      <Confirmacao
        aberta={retirar}
        titulo={agendado ? 'Cancelar este envio?' : 'Retirar este comunicado?'}
        texto={agendado ? 'O comunicado é apagado e ninguém recebe.' : 'Ele some dos avisos de quem recebeu. Quem já leu, leu. Não dá para desfazer.'}
        acao={agendado ? 'Cancelar envio' : 'Retirar comunicado'}
        aoFechar={() => setRetirar(false)}
        aoConfirmar={() => {
          setRetirar(false);
          void executar(() => chamar('retirar_comunicado', { p_comunicado: c.id }), { sucesso: agendado ? 'Envio cancelado.' : 'Comunicado retirado.', esquecer: agendado ? ['comunicado'] : undefined }).then((ok) => ok && agendado && router.replace(lista as Href));
        }}
      />
    </>
  );
}

export default function VerComunicado() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { comunicado: id } = useLocalSearchParams<{ comunicado: string }>();
  const c = useComunicado(id, pode('comunicados.enviar'));
  if (!pode('comunicados.enviar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina titulo={c.data?.titulo ?? 'Comunicado'} voltarPara={`/a/${academia.id}/comunicados`}>
      <Consulta consulta={c}>{(x) => <Detalhe c={x} />}</Consulta>
    </Pagina>
  );
}
