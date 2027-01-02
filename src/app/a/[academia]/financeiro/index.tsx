import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { abreFinanceiro } from '@/dados/acesso';
import { nomeForma, reais, useCobrancas, useResumo, type GrupoCobranca } from '@/dados/financeiro';
import { mensagemDoErro } from '@/dados/erros';
import { hojeIso } from '@/dados/validar';
import { EscolherMes } from '@/telas/EscolherMes';
import { CartaoGrafico, EsperaGrafico, Evolucao, GraficoDoMes } from '@/telas/Graficos';
import { LinhaCobranca } from '@/telas/LinhaCobranca';
import { Pendencias } from '@/telas/Pendencias';
import { useFormato, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Indicador, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { CarregandoLista, Mensagem, SemPermissao } from '@/ui/Estados';
import { BanknoteArrowDown, ChartColumn, CircleAlert, Clock, MessageCircle, TrendingUp, Wallet, type Icone } from '@/ui/icones';
import { EsperaNumeros } from '@/ui/EsperaNumeros';
import { BarrasDeitadas } from '@/ui/Grafico';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { useEspera } from '@/ui/useEspera';

const grupos: { valor: GrupoCobranca; titulo: string; vazio: string }[] = [
  { valor: 'atrasadas', titulo: 'Atrasadas', vazio: 'Nenhuma cobrança atrasada.' },
  { valor: 'abertas', titulo: 'A vencer', vazio: 'Nenhuma cobrança a vencer.' },
  { valor: 'comprovantes', titulo: 'Comprovantes', vazio: 'Nenhum comprovante para conferir.' },
  { valor: 'pagas', titulo: 'Pagas', vazio: 'Nenhuma cobrança paga ainda.' },
  { valor: 'canceladas', titulo: 'Canceladas', vazio: 'Nenhuma cobrança cancelada.' },
];

function Atalhos() {
  const router = useRouter();
  const { cores } = useTema();
  const { academia, pode } = useAcademia();
  const ve = pode('financeiro.ver');
  const itens: { rota: string; titulo: string; detalhe: string; icone: Icone }[] = [
    ...(pode('cobrancas.ver') ? [{ rota: 'atrasados', titulo: 'Cobrar atrasados', detalhe: 'Mensagem pronta, promessas e retorno', icone: MessageCircle }] : []),
    ...(ve || pode('caixa.operar') ? [{ rota: 'caixa', titulo: 'Caixa', detalhe: 'Abrir, conferir e fechar o dinheiro', icone: Wallet }] : []),
    ...(ve || pode('despesas.gerenciar') ? [{ rota: 'despesas', titulo: 'Despesas', detalhe: 'Contas do mês e as que se repetem', icone: BanknoteArrowDown }] : []),
    ...(ve ? [{ rota: 'fluxo', titulo: 'Fluxo', detalhe: 'O que entrou, saiu e ainda vence', icone: TrendingUp }, { rota: 'relatorio', titulo: 'Relatório do mês', detalhe: 'Comparação, PDF e planilha', icone: ChartColumn }] : []),
  ];
  if (itens.length === 0) return null;
  return (
    <Cartao semPreenchimento>
      {itens.map((o, i) => (
        <Item key={o.rota} titulo={o.titulo} detalhe={o.detalhe} inicio={<o.icone size={24} color={cores.destaqueTexto} />} aoTocar={() => router.push(`/a/${academia.id}/financeiro/${o.rota}` as Href)} ultimo={i === itens.length - 1} />
      ))}
    </Cartao>
  );
}

function Resumo({ aoFiltrar }: { aoFiltrar: (g: GrupoCobranca) => void }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const atual = `${hojeIso().slice(0, 7)}-01`;
  const [mes, setMes] = useState(atual);
  const consulta = useResumo(academia.id, mes);
  const celular = useFormato() === 'celular';
  return (
    <>
      <EscolherMes mes={mes} aoMudar={setMes} />
      <Consulta
        consulta={consulta}
        espera={
          <>
            <EsperaNumeros cartoes="ddddd" espacoEntre={espaco.sm} altura={celular ? 144 : 158} />
            <View style={{ flexDirection: 'row' }}>
              <EsperaGrafico titulo="Entradas e saídas" texto="Por semana do mês" series={2} />
            </View>
            <View style={{ flexDirection: 'row' }}>
              <EsperaGrafico titulo="Dinheiro" texto="Entradas e saídas, em 6 meses" series={2} />
            </View>
          </>
        }>
        {(r) => (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
              <Indicador contar principal icone={Wallet} titulo="Recebido no mês" valor={reais(r.recebido)} detalhe={r.devolvido > 0 ? `Já sem ${reais(r.devolvido)} devolvidos` : undefined} aoTocar={() => aoFiltrar('pagas')} />
              <Indicador contar icone={Clock} titulo="A vencer no mês" valor={reais(r.a_receber)} detalhe={`${reais(r.previsto)} cobrados com vencimento no mês`} aoTocar={() => aoFiltrar('abertas')} />
              <Indicador contar icone={CircleAlert} titulo="Atrasado, no total" valor={reais(r.atrasado)} detalhe={r.devedores > 0 ? (r.devedores === 1 ? '1 pessoa' : `${r.devedores} pessoas`) : undefined} tom="perigo" aoTocar={() => aoFiltrar('atrasadas')} />
              <Indicador contar icone={BanknoteArrowDown} titulo="Despesas pagas" valor={reais(r.despesas)} detalhe={r.despesas_vencidas > 0 ? `${r.despesas_vencidas === 1 ? '1 vencida' : `${r.despesas_vencidas} vencidas`}` : `${reais(r.despesas_abertas)} a pagar no mês`} tom={r.despesas_vencidas > 0 ? 'perigo' : undefined} aoTocar={() => router.push(`/a/${academia.id}/financeiro/despesas` as Href)} />
              <Indicador contar icone={TrendingUp} titulo="Resultado do mês" valor={reais(r.recebido - r.despesas - r.tarifas)} detalhe={r.tarifas > 0 ? `Já sem ${reais(r.tarifas)} de tarifas do Asaas` : undefined} aoTocar={() => router.push(`/a/${academia.id}/financeiro/relatorio` as Href)} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
              <GraficoDoMes mes={mes} style={{ flexGrow: 2 }} />
              {r.formas.length > 0 && (
                <CartaoGrafico titulo="Como pagaram" texto="Recebido no mês, antes das devoluções">
                  <BarrasDeitadas linhas={r.formas.map((f) => ({ nome: nomeForma[f.forma], valor: f.valor }))} formatar={reais} />
                </CartaoGrafico>
              )}
            </View>
            <Evolucao so="dinheiro" />
            {r.sem_plano > 0 && pode('financeiro.contratos') && (
              <Cartao semPreenchimento>
                <Item titulo={r.sem_plano === 1 ? '1 aluno ativo sem plano' : `${r.sem_plano} alunos ativos sem plano`} detalhe="Sem plano, a mensalidade não é gerada" aoTocar={() => router.push(`/a/${academia.id}/financeiro/sem-plano` as Href)} ultimo />
              </Cartao>
            )}
          </>
        )}
      </Consulta>
    </>
  );
}

export default function Financeiro() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const params = useLocalSearchParams<{ grupo?: GrupoCobranca }>();
  const grupo = grupos.find((g) => g.valor === params.grupo) ?? grupos[0];
  const [busca, setBusca] = useState('');
  const consulta = useCobrancas(academia.id, grupo.valor, useEspera(busca.trim()), pode('cobrancas.ver'));
  const base = `/a/${academia.id}`;
  const trocar = (g: GrupoCobranca) => router.setParams({ grupo: g });
  if (!abreFinanceiro(pode)) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  const lista = consulta.data?.pages.flatMap((p) => p.cobrancas);
  const contagem = consulta.data?.pages[0].contagem;
  return (
    <Pagina titulo="Financeiro" acao={pode('financeiro.planos') || pode('financeiro.contratos') ? <Botao titulo="Planos" rotulo="Planos e descontos" variante="secundario" aoTocar={() => router.push(`${base}/financeiro/planos` as Href)} /> : undefined}>
      {pode('cobrancas.ver') && <Pendencias />}
      {pode('financeiro.ver') && <Resumo aoFiltrar={trocar} />}
      <Atalhos />
      {pode('cobrancas.ver') && (
        <Secao titulo="Cobranças" texto="Para criar uma cobrança avulsa, abra a ficha do aluno.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {grupos.map((g) => (
              <Filtro key={g.valor} titulo={g.titulo} quantidade={contagem?.[g.valor]} ativo={g.valor === grupo.valor} aoMudar={() => trocar(g.valor)} />
            ))}
          </View>
          <Campo rotulo="Buscar cobrança" tipo="busca" placeholder="Nome ou número" valor={busca} aoMudar={setBusca} />
          <Cartao semPreenchimento>
            {!lista && !consulta.error && <CarregandoLista linhas={4} />}
            {!lista && consulta.error && <Mensagem icone={Wallet} titulo="Não carregou" texto={mensagemDoErro(consulta.error)} acao={{ titulo: 'Tentar de novo', aoTocar: () => void consulta.refetch() }} />}
            {lista?.length === 0 && <Mensagem icone={Wallet} titulo="Nada por aqui" texto={busca ? 'Mude a busca.' : grupo.vazio} />}
            {lista?.map((c, i) => (
              <LinhaCobranca key={c.id} c={c} base={`${base}/financeiro`} quem ultimo={i === lista.length - 1} />
            ))}
          </Cartao>
          {consulta.hasNextPage && <Botao titulo="Mostrar mais" variante="secundario" largo carregando={consulta.isFetchingNextPage} aoTocar={() => void consulta.fetchNextPage()} />}
        </Secao>
      )}
    </Pagina>
  );
}
