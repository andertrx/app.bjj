import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { explicarDivida, situacaoCobranca, useAtrasados, type Atrasados, type Devedor } from '@/dados/atrasados';
import { abreFinanceiro } from '@/dados/acesso';
import { reais } from '@/dados/financeiro';
import { FolhaCobrar } from '@/telas/Cobrar';
import { FotoAluno } from '@/telas/FotoAluno';
import { Numero } from '@/telas/Numero';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { EsperaNumeros } from '@/ui/EsperaNumeros';
import { CarregandoLista, Mensagem, SemPermissao } from '@/ui/Estados';
import { CalendarClock, CircleAlert, CircleCheck, Clock, Settings, TrendingUp } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

function Espera() {
  const largo = useWindowDimensions().width >= 700;
  return (
    <>
      {largo && <EsperaNumeros cartoes="dnd" minimo={150} altura={148} />}
      <Cartao semPreenchimento>
        <CarregandoLista linhas={4} />
      </Cartao>
    </>
  );
}

function Conteudo({ d }: { d: Atrasados }) {
  const [esperando, setEsperando] = useState(false);
  const [pessoa, setPessoa] = useState<Devedor | null>(null);
  const [aberta, setAberta] = useState(false);
  const falar = d.devedores.filter((x) => x.falar);
  const aguardando = d.devedores.filter((x) => !x.falar);
  const lista = esperando ? aguardando : falar;
  // No celular a fila vem primeiro: é ela que pede ação.
  const largo = useWindowDimensions().width >= 700;
  const numeros = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
      <Numero contar principal titulo="Atrasado" valor={reais(d.total)} detalhe={d.devedores.length === 1 ? '1 pessoa' : `${d.devedores.length} pessoas`} icone={CircleAlert} />
      <Numero contar titulo="Prometido" valor={reais(d.prometido)} detalhe="Com data combinada" icone={CalendarClock} />
      <Numero contar titulo="Recuperado" valor={reais(d.recuperado)} detalhe="Pago em 30 dias, depois de um contato" icone={TrendingUp} />
    </View>
  );
  return (
    <>
      {largo && numeros}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        <Filtro titulo="Falar agora" quantidade={falar.length} ativo={!esperando} aoMudar={() => setEsperando(false)} />
        <Filtro titulo="Aguardando" quantidade={aguardando.length} ativo={esperando} aoMudar={() => setEsperando(true)} />
      </View>
      <Cartao semPreenchimento>
        {lista.length === 0 &&
          (esperando ? (
            <Mensagem icone={Clock} titulo="Ninguém aguardando" texto="Depois de um contato, a pessoa fica aqui até o dia combinado." />
          ) : (
            <Mensagem icone={CircleCheck} titulo="Ninguém para cobrar agora" texto={d.devedores.length > 0 ? 'Quem está atrasado já tem um dia combinado.' : 'Nenhuma cobrança vencida.'} />
          ))}
        {lista.map((x, i) => (
          <Item
            key={x.id}
            titulo={x.nome}
            detalhe={explicarDivida(x)}
            inicio={<FotoAluno nome={x.nome} foto={x.foto} />}
            fim={<Texto variante="destaque">{reais(x.total)}</Texto>}
            abaixo={x.quebrou ? <Selo titulo={situacaoCobranca(x)} tom="perigo" /> : <Texto variante="legenda" cor="textoSuave">{situacaoCobranca(x)}</Texto>}
            aoTocar={() => {
              setPessoa(x);
              setAberta(true);
            }}
            ultimo={i === lista.length - 1}
          />
        ))}
      </Cartao>
      {!largo && numeros}
      {pessoa && <FolhaCobrar pagador={pessoa.id} nome={pessoa.nome} aberta={aberta} aoFechar={() => setAberta(false)} />}
    </>
  );
}

export default function CobrarAtrasados() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const base = `/a/${academia.id}`;
  const consulta = useAtrasados(academia.id, pode('cobrancas.ver'));
  if (!pode('cobrancas.ver')) return <SemPermissao voltar={() => router.replace((abreFinanceiro(pode) ? `${base}/financeiro` : base) as Href)} />;
  return (
    <Pagina
      titulo="Cobrar atrasados"
      texto="Uma linha por quem paga. Comprovante em análise fica de fora."
      voltarPara={`${base}/financeiro`}
      acao={pode('financeiro.planos') ? <Botao titulo="Mensagens" rotulo="Mudar as mensagens de cobrança" icone={Settings} variante="secundario" aoTocar={() => router.push(`${base}/ajustes/cobranca` as Href)} /> : undefined}>
      <Consulta consulta={consulta} espera={<Espera />}>{(d) => <Conteudo d={d} />}</Consulta>
    </Pagina>
  );
}
