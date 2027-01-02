import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { dataDe } from '@/dados/avisos';
import { explicarOrigem, faltaResposta, nomeMotivo, nomeOrigem, situacaoInteressado, useInteressados, useLinkExperimental, type Interessados } from '@/dados/interessados';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso } from '@/dados/validar';
import { Divulgar } from '@/telas/Divulgar';
import { FolhaInteressado } from '@/telas/Interessado';
import { useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { CircleCheck, Clock, History, Settings, Share2, UserPlus, type Icone } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';

type Grupo = 'falar' | 'esperando' | 'encerrados';
const vazios: Record<Grupo, { icone: Icone; titulo: string; texto: string }> = {
  falar: { icone: CircleCheck, titulo: 'Ninguém para chamar agora', texto: 'Guarde aqui quem pergunta por preço, horário ou aula experimental.' },
  esperando: { icone: Clock, titulo: 'Ninguém aguardando', texto: 'Aqui fica quem tem aula marcada ou um dia combinado para falar de novo.' },
  encerrados: { icone: History, titulo: 'Nada nos últimos 90 dias', texto: 'Aqui fica quem virou aluno e quem não fechou.' },
};

function Conteudo({ d, aoNovo }: { d: Interessados; aoNovo: () => void }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar } = useAcao();
  const [grupo, setGrupo] = useState<Grupo>('falar');
  const [id, setId] = useState<string>();
  const [aberta, setAberta] = useState(false);
  const [chamar_, setChamar] = useState<{ id: string; nome: string } | null>(null);
  const hoje = hojeIso();
  const falar = d.abertos.filter((i) => i.falar);
  const esperando = d.abertos.filter((i) => !i.falar);
  const lista = grupo === 'falar' ? falar : esperando;
  const pessoa = d.abertos.find((i) => i.id === id);
  const nada = d.abertos.length + d.encerrados.length === 0;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        <Filtro titulo="Falar agora" quantidade={falar.length} ativo={grupo === 'falar'} aoMudar={() => setGrupo('falar')} />
        <Filtro titulo="Aguardando" quantidade={esperando.length} ativo={grupo === 'esperando'} aoMudar={() => setGrupo('esperando')} />
        <Filtro titulo="Encerrados" quantidade={d.encerrados.length} ativo={grupo === 'encerrados'} aoMudar={() => setGrupo('encerrados')} />
      </View>
      <Cartao semPreenchimento>
        {(grupo === 'encerrados' ? d.encerrados : lista).length === 0 && <Mensagem {...vazios[grupo]} acao={nada ? { titulo: 'Guardar o primeiro', aoTocar: aoNovo } : undefined} />}
        {grupo === 'encerrados'
          ? d.encerrados.map((e, i) => {
              const abrir = e.fim === 'desistiu' ? () => setChamar(e) : e.aluno && pode('alunos.ver') ? () => router.push(`/a/${academia.id}/alunos/${e.aluno}` as Href) : undefined;
              return <Item key={e.id} titulo={e.nome} detalhe={e.fim === 'aluno' ? `Virou aluno em ${dataDe(e.em)}` : `Não fechou: ${nomeMotivo[e.motivo!].toLowerCase()}, em ${dataDe(e.em)}`} inicio={<Avatar nome={e.nome} />} aoTocar={abrir} ultimo={i === d.encerrados.length - 1} />;
            })
          : lista.map((i, n) => (
              <Item
                key={i.id}
                titulo={i.nome}
                detalhe={`${situacaoInteressado(i, hoje)}\n${nomeOrigem[i.origem]}`}
                inicio={<Avatar nome={i.nome} />}
                abaixo={i.mudou || faltaResposta(i, hoje) ? <Selo titulo={i.mudou ? 'Remarcar' : i.hoje ? 'Aula hoje' : 'Diga se veio'} tom="alerta" /> : undefined}
                aoTocar={() => {
                  setId(i.id);
                  setAberta(true);
                }}
                ultimo={n === lista.length - 1}
              />
            ))}
      </Cartao>
      {d.origens.length > 0 && (
        <Secao titulo="De onde vêm" texto="Quem entrou na lista nos últimos 90 dias.">
          <Cartao semPreenchimento>
            {d.origens.map((o, i) => (
              <Item key={o.origem} titulo={nomeOrigem[o.origem]} detalhe={explicarOrigem(o)} ultimo={i === d.origens.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
      {pessoa && <FolhaInteressado key={pessoa.id} i={pessoa} d={d} aberta={aberta} aoFechar={() => setAberta(false)} />}
      <Confirmacao
        aberta={chamar_ !== null}
        titulo={chamar_ ? `Chamar ${chamar_.nome.split(' ')[0]} de novo?` : ''}
        texto="A pessoa volta para Falar agora, com o mesmo telefone."
        acao="Chamar de novo"
        tom="primario"
        aoFechar={() => setChamar(null)}
        aoConfirmar={() => {
          const alvo = chamar_?.id;
          setChamar(null);
          void executar(() => chamar('reabrir_interessado', { p_interessado: alvo }), { sucesso: 'De volta à lista.' }).then((ok) => ok && setGrupo('falar'));
        }}
      />
    </>
  );
}

export default function TelaInteressados() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const celular = useFormato() === 'celular';
  const consulta = useInteressados(academia.id, pode('interessados.gerenciar'));
  const [novo, setNovo] = useState(false);
  const [divulgar, setDivulgar] = useState(false);
  const link = useLinkExperimental(academia.id, divulgar && pode('interessados.gerenciar'));
  const base = `/a/${academia.id}`;
  if (!pode('interessados.gerenciar')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  return (
    <Pagina
      titulo="Interessados"
      texto="Quem procurou a academia e ainda não é aluno."
      voltarPara={celular ? `${base}/ajustes` : undefined}
      acao={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs, flexShrink: 1 }}>
          <Botao titulo="Novo" rotulo="Novo interessado" icone={UserPlus} aoTocar={() => setNovo(true)} />
          <Botao titulo="Formulário" rotulo="Formulário de aula experimental" icone={Share2} variante="secundario" aoTocar={() => setDivulgar(true)} />
          {pode('academia.editar') && <Botao titulo="Mensagens" rotulo="Mudar as mensagens para interessados" icone={Settings} variante="secundario" aoTocar={() => router.push(`${base}/ajustes/interessados` as Href)} />}
        </View>
      }>
      <Consulta consulta={consulta}>
        {(d) => (
          <>
            <Conteudo d={d} aoNovo={() => setNovo(true)} />
            <FolhaInteressado d={d} aberta={novo} aoFechar={() => setNovo(false)} />
          </>
        )}
      </Consulta>
      <Folha aberta={divulgar} titulo="Formulário de aula experimental" aoFechar={() => setDivulgar(false)}>
        {divulgar && (
          <Divulgar
            link={link}
            rpc="mudar_link_experimental"
            caminho="experimental"
            explicacao="Um link para o Instagram ou o WhatsApp. A pessoa deixa nome e telefone, sem criar conta, e aparece em Falar agora para você combinar o dia."
            interruptor="Receber pedidos pelo formulário"
            abriu="Formulário aberto."
            fechou="Formulário fechado."
            qr="Código para abrir o formulário com a câmera"
            convite={`Marque sua aula experimental na ${academia.nome}:`}
          />
        )}
      </Folha>
    </Pagina>
  );
}
