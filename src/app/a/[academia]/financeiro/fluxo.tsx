import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { previsto, useFluxo, type Semana } from '@/dados/caixa';
import { reais } from '@/dados/financeiro';
import { hojeIso } from '@/dados/validar';
import { EscolherMes } from '@/telas/EscolherMes';
import { GraficoDoMes } from '@/telas/Graficos';
import { Linha } from '@/telas/Linha';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

const dia = (d: string) => Number(d.slice(8));

function CartaoSemana({ s }: { s: Semana }) {
  const saldo = previsto([s]);
  const hoje = hojeIso();
  const par = (titulo: string, entra: number, sai: number) => (
    <View style={{ flexGrow: 1, flexBasis: 200, gap: espaco.xxs }}>
      <Texto variante="rotulo" cor="textoSuave">
        {titulo}
      </Texto>
      <Texto>Entradas: {reais(entra)}</Texto>
      <Texto>Saídas: {reais(sai)}</Texto>
    </View>
  );
  return (
    <Cartao>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: espaco.xs }}>
        <Texto variante="destaque">
          Dias {dia(s.de)} a {dia(s.ate)}
          {s.de <= hoje && hoje <= s.ate ? ', esta semana' : ''}
        </Texto>
        <Texto variante="destaque" cor={saldo < 0 ? 'perigo' : 'texto'}>
          {reais(saldo)}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {(s.de <= hoje || s.entrou + s.saiu > 0) && par('Aconteceu', s.entrou, s.saiu)}
        {s.ate >= hoje && par('Ainda vence', s.a_entrar, s.a_sair)}
      </View>
    </Cartao>
  );
}

export default function TelaFluxo() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const voltar = `/a/${academia.id}/financeiro`;
  const [mes, setMes] = useState(`${hojeIso().slice(0, 7)}-01`);
  const consulta = useFluxo(academia.id, mes, pode('financeiro.ver'));
  if (!pode('financeiro.ver')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina titulo="Fluxo" texto="O que entrou, o que saiu e o que ainda vence." voltarPara={voltar}>
      <EscolherMes mes={mes} aoMudar={setMes} />
      <Consulta consulta={consulta} linhas={4}>
        {(f) => (
          <>
            <Cartao>
              <Linha rotulo="Resultado até agora" valor={reais(f.semanas.reduce((n, s) => n + s.entrou - s.saiu, 0))} />
              <Linha rotulo="Se tudo o que vence no mês for pago" valor={reais(previsto(f.semanas))} />
              <Texto variante="legenda" cor="textoSuave">
                Não inclui o saldo da conta do banco nem mensalidades que ainda não foram geradas.
              </Texto>
            </Cartao>
            <GraficoDoMes mes={mes} />
            <Secao titulo="Por semana">
              {f.semanas.map((s) => (
                <CartaoSemana key={s.de} s={s} />
              ))}
            </Secao>
            {f.atrasado_entrar + f.atrasado_sair > 0 && (
              <Secao titulo="Atrasados, sem data certa" texto="De todos os meses. Ficam fora da previsão.">
                <Cartao>
                  <Linha rotulo="A receber" valor={reais(f.atrasado_entrar)} />
                  <Linha rotulo="A pagar" valor={reais(f.atrasado_sair)} />
                </Cartao>
              </Secao>
            )}
          </>
        )}
      </Consulta>
    </Pagina>
  );
}
