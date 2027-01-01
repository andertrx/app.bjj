import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { nomeMovimento, useCaixa, useMovimentos, type Caixa, type Movimento, type ResumoCaixa } from '@/dados/caixa';
import { useUnidades } from '@/dados/consultas';
import { lerDinheiro, mascaraDinheiro, reais } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Linha } from '@/telas/Linha';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const hora = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

function Abrir() {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const unidades = useUnidades(academia.id);
  const [unidade, setUnidade] = useState<string>();
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState<string>();
  return (
    <Consulta consulta={unidades} linhas={2}>
      {(lista) => {
        const ativas = lista.filter((u) => u.ativa);
        const escolhida = unidade ?? ativas[0]?.id;
        return (
          <Cartao>
            <Texto>Abra o caixa no começo do turno. Todo dinheiro que você receber hoje entra nele, e no fim você confere a gaveta.</Texto>
            {ativas.length > 1 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                {ativas.map((u) => (
                  <Filtro key={u.id} titulo={u.nome} ativo={escolhida === u.id} aoMudar={() => setUnidade(u.id)} />
                ))}
              </View>
            )}
            <Campo rotulo="Dinheiro na gaveta agora (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" placeholder="0,00" ajuda="O troco inicial. Deixe vazio se não houver." />
            <Erro texto={erro} />
            <Botao titulo="Abrir caixa" largo carregando={executando} aoTocar={() => void executar(() => chamar('abrir_caixa', { p_academia: academia.id, p_unidade: escolhida, p_valor: lerDinheiro(valor) }), { sucesso: 'Caixa aberto.', aoErro: setErro })} />
          </Cartao>
        );
      }}
    </Consulta>
  );
}

function Mover({ tipo, aoFechar }: { tipo: 'reforco' | 'retirada'; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string>();
  return (
    <>
      <Texto>{tipo === 'reforco' ? 'Dinheiro que entrou na gaveta sem ser pagamento, como troco.' : 'Dinheiro que saiu da gaveta, como um depósito no banco. Para pagar uma conta, use Despesas.'}</Texto>
      <Campo rotulo="Valor (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" placeholder="0,00" />
      <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} />
      <Erro texto={erro} />
      <Botao titulo={tipo === 'reforco' ? 'Registrar reforço' : 'Registrar retirada'} largo carregando={executando} aoTocar={() => void executar(() => chamar('mover_meu_caixa', { p_academia: academia.id, p_tipo: tipo, p_valor: lerDinheiro(valor), p_motivo: motivo }), { sucesso: 'Registrado no caixa.', aoErro: setErro }).then((ok) => ok && aoFechar())} />
    </>
  );
}

function Fechar({ x, aoFechar }: { x: ResumoCaixa; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [valor, setValor] = useState('');
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string>();
  return (
    <>
      <Texto>Conte o dinheiro da gaveta, com o troco, e escreva o total. O sistema compara depois de você contar.</Texto>
      <Campo rotulo="Total contado (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v) || (v.includes('0') ? '0,00' : ''))} inputMode="numeric" placeholder="0,00" />
      <Campo rotulo="Observação" valor={nota} aoMudar={setNota} maxLength={300} ajuda="Só é obrigatória se a contagem não bater." />
      <Erro texto={erro} />
      <Botao
        titulo="Fechar caixa"
        largo
        carregando={executando}
        aoTocar={() => {
          if (!valor) return setErro('Informe quanto há em dinheiro. Se estiver vazia, escreva 0.');
          setErro(undefined);
          void executar(async () => {
            const r = await chamar<{ fechado: boolean }>('fechar_caixa', { p_caixa: x.id, p_contado: lerDinheiro(valor), p_observacao: nota });
            if (!r.fechado) throw { code: 'P0001', message: 'A contagem não bate com os lançamentos. Conte de novo ou explique na observação.' };
          }, { sucesso: 'Caixa fechado.', aoErro: setErro }).then((ok) => ok && aoFechar());
        }}
      />
    </>
  );
}

function Movimentos({ lista }: { lista: Movimento[] }) {
  return (
    <Cartao semPreenchimento>
      {lista.length === 0 && (
        <View style={{ padding: espaco.md }}>
          <Texto cor="textoSuave">Nenhum movimento em dinheiro.</Texto>
        </View>
      )}
      {lista.map((m, i) => (
        <Item key={m.id} titulo={nomeMovimento[m.tipo]} detalhe={`${m.descricao}. ${hora(m.em)}`} fim={<Texto variante="destaque">{reais(m.valor)}</Texto>} ultimo={i === lista.length - 1} />
      ))}
    </Cartao>
  );
}

function Diferenca({ x }: { x: ResumoCaixa }) {
  const d = (x.contado ?? 0) - (x.esperado ?? 0);
  return <Selo titulo={d === 0 ? 'Bateu' : `${d > 0 ? 'Sobrou' : 'Faltou'} ${reais(Math.abs(d))}`} tom={d === 0 ? 'sucesso' : d > 0 ? 'alerta' : 'perigo'} />;
}

function Detalhe({ x, aoFechar }: { x: ResumoCaixa; aoFechar: () => void }) {
  const consulta = useMovimentos(x.id);
  const [fechando, setFechando] = useState(false);
  if (fechando) return <Fechar x={x} aoFechar={aoFechar} />;
  return (
    <>
      <Linha rotulo="Unidade" valor={x.unidade} />
      <Linha rotulo="Aberto" valor={`${hora(x.aberto_em)}, com ${reais(x.abertura)}`} />
      {x.fechado_em && (
        <>
          <Linha rotulo="Fechado" valor={`${hora(x.fechado_em)}${x.fechado_por ? `, por ${x.fechado_por}` : ''}`} />
          <Linha rotulo="Esperado e contado" valor={`${reais(x.esperado ?? 0)} e ${reais(x.contado ?? 0)}`} />
          <View style={{ flexDirection: 'row' }}>
            <Diferenca x={x} />
          </View>
          <Linha rotulo="Observação" valor={x.observacao} />
        </>
      )}
      <Consulta consulta={consulta} linhas={2}>
        {(l) => <Movimentos lista={l} />}
      </Consulta>
      {!x.fechado_em && <Botao titulo="Fechar este caixa" variante="secundario" largo aoTocar={() => setFechando(true)} />}
    </>
  );
}

function Conteudo({ d }: { d: Caixa }) {
  const { pode } = useAcademia();
  const [folha, setFolha] = useState<{ tipo: 'reforco' | 'retirada' } | { tipo: 'fechar' | 'ver'; x: ResumoCaixa } | null>(null);
  const fechar = () => setFolha(null);
  const titulo = !folha ? '' : folha.tipo === 'ver' ? `Caixa de ${folha.x.operador}` : { reforco: 'Reforço', retirada: 'Retirada', fechar: 'Fechar caixa' }[folha.tipo];
  return (
    <>
      {d.aberto ? (
        <Secao titulo="Seu caixa">
          <Cartao>
            <View style={{ flexDirection: 'row' }}>
              <Selo titulo="Aberto" tom="sucesso" />
            </View>
            <Linha rotulo="Unidade" valor={d.aberto.unidade} />
            <Linha rotulo="Aberto" valor={`${hora(d.aberto.aberto_em)}, com ${reais(d.aberto.abertura)}`} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              <Botao titulo="Fechar caixa" aoTocar={() => setFolha({ tipo: 'fechar', x: d.aberto! })} />
              <Botao titulo="Retirada" variante="secundario" aoTocar={() => setFolha({ tipo: 'retirada' })} />
              <Botao titulo="Reforço" variante="secundario" aoTocar={() => setFolha({ tipo: 'reforco' })} />
            </View>
          </Cartao>
          <Movimentos lista={d.aberto.movimentos} />
        </Secao>
      ) : (
        pode('caixa.operar') && <Abrir />
      )}
      {d.outros.length > 0 && (
        <Secao titulo="Outros caixas abertos">
          <Cartao semPreenchimento>
            {d.outros.map((x, i) => (
              <Item key={x.id} titulo={x.operador} detalhe={`${x.unidade}. Desde ${hora(x.aberto_em)}`} aoTocar={() => setFolha({ tipo: 'ver', x })} ultimo={i === d.outros.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
      {d.fechados.length > 0 && (
        <Secao titulo="Últimos fechamentos">
          <Cartao semPreenchimento>
            {d.fechados.map((x, i) => (
              <Item key={x.id} titulo={x.operador} detalhe={`${hora(x.fechado_em!)}. Contado ${reais(x.contado ?? 0)}`} fim={<Diferenca x={x} />} aoTocar={() => setFolha({ tipo: 'ver', x })} ultimo={i === d.fechados.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
      <Folha aberta={folha !== null} titulo={titulo} aoFechar={fechar}>
        {(folha?.tipo === 'reforco' || folha?.tipo === 'retirada') && <Mover tipo={folha.tipo} aoFechar={fechar} />}
        {folha?.tipo === 'fechar' && <Fechar x={folha.x} aoFechar={fechar} />}
        {folha?.tipo === 'ver' && <Detalhe x={folha.x} aoFechar={fechar} />}
      </Folha>
    </>
  );
}

export default function TelaCaixa() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const voltar = `/a/${academia.id}/financeiro`;
  const ve = pode('caixa.operar') || pode('financeiro.ver');
  const consulta = useCaixa(academia.id, ve);
  if (!ve) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina titulo="Caixa" texto="Só o dinheiro em espécie. Pix e cartão não passam pela gaveta." voltarPara={voltar}>
      <Consulta consulta={consulta} linhas={3}>
        {(d) => <Conteudo d={d} />}
      </Consulta>
    </Pagina>
  );
}
