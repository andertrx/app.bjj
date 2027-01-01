import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { dataDe } from '@/dados/avisos';
import { explicarRisco, nomeFim, situacaoContato, useRetencao, type Retencao, type Risco } from '@/dados/retencao';
import { FolhaContato } from '@/telas/Contato';
import { FotoAluno } from '@/telas/FotoAluno';
import { useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { CalendarCheck, CircleCheck, Clock, History, Settings, type Icone } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

type Grupo = 'falar' | 'esperando' | 'encerrados';
const vazios: Record<Grupo, { icone: Icone; titulo: string; texto: string }> = {
  falar: { icone: CircleCheck, titulo: 'Ninguém para chamar agora', texto: 'Quando alguém parar de treinar ou treinar bem menos, aparece aqui.' },
  esperando: { icone: Clock, titulo: 'Ninguém aguardando', texto: 'Depois de um contato, o aluno fica aqui até a data de falar de novo.' },
  encerrados: { icone: History, titulo: 'Nada nos últimos 30 dias', texto: 'Aqui fica quem voltou a treinar, trancou ou saiu.' },
};

function Conteudo({ d }: { d: Retencao }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const [grupo, setGrupo] = useState<Grupo>('falar');
  const [pessoa, setPessoa] = useState<Risco | null>(null);
  const [aberta, setAberta] = useState(false);
  if (!d.usa_presenca)
    return (
      <Cartao semPreenchimento>
        <Mensagem icone={CalendarCheck} titulo="Falta a presença" texto="Esta lista nasce da chamada e do check-in. Depois dos primeiros treinos confirmados, quem faltar aparece sozinho." acao={{ titulo: 'Abrir a agenda', aoTocar: () => router.push(`/a/${academia.id}/agenda` as Href) }} />
      </Cartao>
    );
  const falar = d.abertos.filter((r) => r.falar);
  const esperando = d.abertos.filter((r) => !r.falar);
  const voltaram = d.encerrados.filter((e) => e.fim === 'voltou');
  const comContato = voltaram.filter((e) => e.contatos > 0).length;
  const lista = grupo === 'falar' ? falar : esperando;
  const vazio = (grupo === 'encerrados' ? d.encerrados : lista).length === 0;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        <Filtro titulo="Falar agora" quantidade={falar.length} ativo={grupo === 'falar'} aoMudar={() => setGrupo('falar')} />
        <Filtro titulo="Aguardando" quantidade={esperando.length} ativo={grupo === 'esperando'} aoMudar={() => setGrupo('esperando')} />
        <Filtro titulo="Encerrados" quantidade={d.encerrados.length} ativo={grupo === 'encerrados'} aoMudar={() => setGrupo('encerrados')} />
      </View>
      {grupo === 'encerrados' && voltaram.length > 0 && (
        <Texto cor="textoSuave">
          {voltaram.length === 1 ? '1 pessoa voltou' : `${voltaram.length} pessoas voltaram`} a treinar em 30 dias, {comContato === 0 ? 'sem contato antes' : comContato === 1 ? '1 depois de um contato' : `${comContato} depois de um contato`}.
        </Texto>
      )}
      <Cartao semPreenchimento>
        {vazio && <Mensagem {...vazios[grupo]} />}
        {grupo === 'encerrados'
          ? d.encerrados.map((e, i) => (
              <Item
                key={e.id}
                titulo={e.nome}
                detalhe={`${nomeFim[e.fim]} em ${dataDe(e.em)}\n${e.contatos === 0 ? 'Sem contato antes' : e.contatos === 1 ? 'Depois de 1 contato' : `Depois de ${e.contatos} contatos`}`}
                inicio={<FotoAluno nome={e.nome} foto={e.foto} />}
                aoTocar={() => router.push(`/a/${academia.id}/alunos/${e.aluno}` as Href)}
                ultimo={i === d.encerrados.length - 1}
              />
            ))
          : lista.map((r, i) => (
              <Item
                key={r.id}
                titulo={r.nome}
                detalhe={`${explicarRisco(r)}\n${situacaoContato(r.contato)}`}
                inicio={<FotoAluno nome={r.nome} foto={r.foto} />}
                aoTocar={() => {
                  setPessoa(r);
                  setAberta(true);
                }}
                ultimo={i === lista.length - 1}
              />
            ))}
      </Cartao>
      {pessoa && <FolhaContato aluno={pessoa.aluno} nome={pessoa.nome} aberta={aberta} aoFechar={() => setAberta(false)} verFicha={() => router.push(`/a/${academia.id}/alunos/${pessoa.aluno}` as Href)} />}
    </>
  );
}

export default function EmRisco() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const celular = useFormato() === 'celular';
  const consulta = useRetencao(academia.id, pode('retencao.ver'));
  if (!pode('retencao.ver')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina
      titulo="Alunos em risco"
      texto={consulta.data ? `Quem está há ${consulta.data.dias_sem_treino} dias ou mais sem treinar, ou treinou bem menos nas últimas 4 semanas.` : undefined}
      voltarPara={celular ? `/a/${academia.id}/ajustes` : undefined}
      acao={pode('academia.editar') ? <Botao titulo="Ajustar" icone={Settings} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/ajustes/retencao` as Href)} /> : undefined}>
      <Consulta consulta={consulta}>{(d) => <Conteudo d={d} />}</Consulta>
    </Pagina>
  );
}
