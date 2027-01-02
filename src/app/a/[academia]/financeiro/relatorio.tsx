import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { salvarTexto } from '@/dados/arquivos';
import { comparar, csvLancamentos, htmlRelatorio, useRelatorio, type Lancamento } from '@/dados/caixa';
import { nomeForma, reais, type Forma } from '@/dados/financeiro';
import { imprimir } from '@/dados/imprimir';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { formatarCnpj, hojeIso } from '@/dados/validar';
import { EscolherMes } from '@/telas/EscolherMes';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { BarrasDeitadas } from '@/ui/Grafico';
import { Download, Printer } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

type Linha = { titulo: string; valor: number; detalhe?: string };
const Lista = ({ linhas }: { linhas: Linha[] }) => (
  <Cartao semPreenchimento>
    {linhas.map((l, i) => (
      <Item key={l.titulo} titulo={l.titulo} detalhe={l.detalhe} fim={<Texto variante="destaque">{reais(l.valor)}</Texto>} ultimo={i === linhas.length - 1} />
    ))}
  </Cartao>
);

export default function TelaRelatorio() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const voltar = `/a/${academia.id}/financeiro`;
  const [mes, setMes] = useState(`${hojeIso().slice(0, 7)}-01`);
  const consulta = useRelatorio(academia.id, mes, pode('financeiro.ver'));
  if (!pode('financeiro.ver')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina titulo="Relatório do mês" voltarPara={voltar}>
      <EscolherMes mes={mes} aoMudar={setMes} />
      <Consulta consulta={consulta} linhas={5}>
        {(r) => {
          const { mes: m, anterior: a } = r;
          return (
            <>
              <Cartao>
                <Texto variante="rotulo" cor="textoSuave">
                  Resultado{mes.slice(0, 7) === hojeIso().slice(0, 7) ? ' até hoje' : ''}
                </Texto>
                <Texto variante="numero" cor={m.resultado < 0 ? 'perigo' : 'texto'}>
                  {reais(m.resultado)}
                </Texto>
                <Texto cor="textoSuave">{comparar(m.resultado, a.resultado)}</Texto>
              </Cartao>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                <Botao titulo="Imprimir ou salvar em PDF" icone={Printer} aoTocar={() => void executar(() => imprimir(htmlRelatorio(academia.nome, mes, r, r.cnpj && formatarCnpj(r.cnpj))))} />
                <Botao titulo="Baixar planilha (CSV)" icone={Download} variante="secundario" carregando={executando} aoTocar={() => void executar(async () => salvarTexto(`lancamentos-${mes.slice(0, 7)}.csv`, csvLancamentos(await chamar<Lancamento[]>('ver_lancamentos', { p_academia: academia.id, p_mes: mes })), 'text/csv'))} />
              </View>
              <Secao titulo="Entradas e saídas">
                <Lista
                  linhas={[
                    { titulo: 'Recebido', valor: m.recebido, detalhe: comparar(m.recebido, a.recebido) },
                    { titulo: 'Devolvido', valor: -m.devolvido },
                    { titulo: 'Despesas pagas', valor: -m.despesas, detalhe: comparar(m.despesas, a.despesas) },
                    ...(m.tarifas > 0 ? [{ titulo: 'Tarifas do Asaas', valor: -m.tarifas, detalhe: 'Descontadas em cada pagamento pelo app' }] : []),
                  ]}
                />
              </Secao>
              {m.formas.length > 0 && (
                <Secao titulo="Recebido por forma" texto="Antes das devoluções.">
                  <Cartao>
                    <BarrasDeitadas linhas={m.formas.map((f) => ({ nome: nomeForma[f.nome as Forma], valor: f.valor }))} formatar={reais} />
                  </Cartao>
                </Secao>
              )}
              {m.categorias.length > 0 && (
                <Secao titulo="Despesas por categoria">
                  <Cartao>
                    <BarrasDeitadas linhas={m.categorias} formatar={reais} />
                  </Cartao>
                </Secao>
              )}
              <Secao titulo="Cobranças com vencimento no mês">
                <Lista
                  linhas={[
                    { titulo: 'Total cobrado', valor: m.cobrado, detalhe: comparar(m.cobrado, a.cobrado) },
                    { titulo: 'Vencido e não pago', valor: m.nao_pago },
                    { titulo: 'Multa e juros recebidos', valor: m.encargos },
                    { titulo: 'Multa e juros dispensados', valor: m.dispensado },
                  ]}
                />
              </Secao>
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
