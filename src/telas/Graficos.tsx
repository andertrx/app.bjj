import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useFluxo } from '@/dados/caixa';
import { porMes, porSemana, semanaAtual, semanasDoFluxo, useEvolucao, vazio, type Evolucao as Evolucoes } from '@/dados/evolucao';
import { reais } from '@/dados/financeiro';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Colunas, EsperaColunas, curto, type Ponto, type Serie } from '@/ui/Grafico';
import { Texto } from '@/ui/Texto';

/** Centavos no banco, reais no eixo. */
const eixoReais = (centavos: number) => curto(centavos / 100);
const DINHEIRO: Serie[] = [{ nome: 'Entrou', cor: 'destaque' }, { nome: 'Saiu', cor: 'solido' }];

export function CartaoGrafico({ titulo, texto, children, style }: { titulo: string; texto?: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <Cartao style={[{ flexGrow: 1, flexBasis: 280 }, style]}>
      <View style={{ gap: 2 }}>
        <Texto variante="subtitulo">{titulo}</Texto>
        {texto && (
          <Texto variante="legenda" cor="textoSuave">
            {texto}
          </Texto>
        )}
      </View>
      {children}
    </Cartao>
  );
}

export const EsperaGrafico = ({ titulo, texto, series }: { titulo: string; texto: string; series?: number }) => (
  <CartaoGrafico titulo={titulo} texto={texto}>
    <EsperaColunas series={series} />
  </CartaoGrafico>
);

function OuVazio({ pontos, texto, children }: { pontos: Ponto[]; texto: string; children: ReactNode }) {
  return vazio(pontos) ? <Texto cor="textoSuave">{texto}</Texto> : children;
}

/** O mês em semanas: o que já entrou e saiu, e o que ainda vence. */
export function GraficoDoMes({ mes, style }: { mes: string; style?: ViewStyle }) {
  const { academia, pode } = useAcademia();
  const consulta = useFluxo(academia.id, mes, pode('financeiro.ver'));
  if (!pode('financeiro.ver')) return null;
  return (
    <CartaoGrafico titulo="Entradas e saídas" texto="Por semana do mês" style={style}>
      <Consulta consulta={consulta} espera={<EsperaColunas series={2} />}>
        {({ semanas }) => {
          const pontos = semanasDoFluxo(semanas);
          return (
            <OuVazio pontos={pontos} texto="Nenhum pagamento nem despesa neste mês.">
              <Colunas rotulo="Entradas e saídas por semana" series={DINHEIRO} pontos={pontos} atual={semanaAtual(semanas)} formatar={reais} eixo={eixoReais} />
            </OuVazio>
          );
        }}
      </Consulta>
    </CartaoGrafico>
  );
}

/** Últimos seis meses e oito semanas. Cada gráfico só aparece para quem pode ver aquele dado. */
export function Evolucao({ so }: { so?: 'dinheiro' }) {
  const { academia, pode } = useAcademia();
  const ve = pode('alunos.ver') || pode('financeiro.ver');
  const consulta = useEvolucao(academia.id, ve);
  if (!ve) return null;
  return (
    <Consulta
      consulta={consulta}
      espera={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
          {!so && pode('alunos.ver') && <EsperaGrafico titulo="Presenças" texto="Confirmadas, nas últimas 8 semanas" />}
          {!so && pode('alunos.ver') && <EsperaGrafico titulo="Alunos" texto="Quem entrou e quem saiu, em 6 meses" series={2} />}
          {pode('financeiro.ver') && <EsperaGrafico titulo="Dinheiro" texto="Entradas e saídas, em 6 meses" series={2} />}
        </View>
      }>
      {(data) => <GraficosDaEvolucao data={data} so={so} />}
    </Consulta>
  );
}

function GraficosDaEvolucao({ data, so }: { data: Evolucoes; so?: 'dinheiro' }) {
  const dinheiro = data.dinheiro && porMes(data.dinheiro, (m) => [m.entrou, m.saiu]);
  const alunos = data.alunos && porMes(data.alunos, (m) => [m.entraram, m.sairam]);
  const presencas = data.presencas && porSemana(data.presencas);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
      {!so && presencas && (
        <CartaoGrafico titulo="Presenças" texto="Confirmadas, nas últimas 8 semanas">
          <OuVazio pontos={presencas} texto="Nenhuma presença confirmada nas últimas semanas.">
            <Colunas rotulo="Presenças por semana" series={[{ nome: 'Presenças', cor: 'destaque' }]} pontos={presencas} formatar={(n) => `${n}`} />
          </OuVazio>
        </CartaoGrafico>
      )}
      {!so && alunos && (
        <CartaoGrafico titulo="Alunos" texto="Quem entrou e quem saiu, em 6 meses">
          <OuVazio pontos={alunos} texto="Nenhuma entrada nem saída nos últimos meses.">
            <Colunas rotulo="Alunos por mês" series={[{ nome: 'Entraram', cor: 'destaque' }, { nome: 'Saíram', cor: 'solido' }]} pontos={alunos} formatar={(n) => `${n}`} />
          </OuVazio>
        </CartaoGrafico>
      )}
      {dinheiro && (
        <CartaoGrafico titulo="Dinheiro" texto="Entradas e saídas, em 6 meses">
          <OuVazio pontos={dinheiro} texto="Nenhum pagamento nem despesa nos últimos meses.">
            <Colunas rotulo="Entradas e saídas por mês" series={DINHEIRO} pontos={dinheiro} formatar={reais} eixo={eixoReais} />
          </OuVazio>
        </CartaoGrafico>
      )}
    </View>
  );
}
