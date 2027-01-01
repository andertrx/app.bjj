import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { reais } from '@/dados/financeiro';
import { mostrarModelo, selarPedido, usePedido, type ItemPedido, type PedidoCompleto } from '@/dados/loja';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { mostrarData } from '@/dados/validar';
import { Linha } from '@/telas/Linha';
import { Quantidade } from '@/telas/Loja';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

type Acao = 'cancelar' | 'devolver' | 'entregar';

function Trocar({ p, item, aoFechar }: { p: PedidoCompleto; item: ItemPedido; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const opcoes = p.trocas[item.id] ?? [];
  const [para, setPara] = useState<string>();
  const [quantidade, setQuantidade] = useState(item.quantidade);
  const [erro, setErro] = useState<string>();
  const livre = opcoes.find((o) => o.id === para)?.livre ?? item.quantidade;
  const q = Math.min(quantidade, livre);
  return (
    <>
      <Texto>
        {item.nome}, {mostrarModelo(item)}. A peça que volta entra no estoque.
      </Texto>
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo">Trocar por</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {opcoes.map((o) => (
            <Filtro key={o.id} titulo={mostrarModelo(o) || 'Único'} ativo={o.id === para} aoMudar={() => setPara(o.id)} />
          ))}
        </View>
      </View>
      {item.quantidade > 1 && <Quantidade nome="peças" valor={q} maximo={Math.min(item.quantidade, livre)} aoMudar={setQuantidade} />}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Confirmar troca" largo carregando={executando} aoTocar={() => (para ? void executar(() => chamar('trocar_item', { p_item: item.id, p_variacao: para, p_quantidade: q }), { sucesso: 'Troca feita.', aoErro: setErro }).then((ok) => ok && aoFechar()) : setErro('Escolha o novo tamanho ou cor.'))} />
    </>
  );
}

function Cancelar({ p, aoFechar }: { p: PedidoCompleto; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string>();
  const cancelar = async () => {
    if (!p.minha && motivo.trim().length < 5) return setErro('Escreva o motivo. Quem comprou vai ler.');
    if (await executar(() => chamar('cancelar_pedido', { p_pedido: p.id, p_motivo: motivo }), { sucesso: 'Pedido cancelado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Texto>As peças voltam para a loja e a cobrança deixa de valer.</Texto>
      {!p.minha && <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} ajuda="Quem comprou lê este texto." />}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Cancelar pedido" variante="perigo" largo carregando={executando} aoTocar={() => void cancelar()} />
    </>
  );
}

function Devolver({ p, aoFechar }: { p: PedidoCompleto; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [volta, setVolta] = useState(true);
  return (
    <>
      <Texto>Registre quando a pessoa trouxer as peças de volta.</Texto>
      <Interruptor titulo="As peças voltam ao estoque" descricao="Desligue se não dá para vender de novo" ligado={volta} aoMudar={setVolta} />
      <Botao titulo="Registrar devolução" largo carregando={executando} aoTocar={() => void executar(() => chamar('devolver_pedido', { p_pedido: p.id, p_volta: volta }), { sucesso: 'Devolução registrada.' }).then((ok) => ok && aoFechar())} />
    </>
  );
}

function Detalhe({ p }: { p: PedidoCompleto }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [acao, setAcao] = useState<Acao | null>(null);
  const [troca, setTroca] = useState<ItemPedido | null>(null);
  const selo = selarPedido(p);
  const andando = p.situacao === 'novo' || p.situacao === 'pronto';
  const emAberto = p.pagamento === 'aberta' || p.pagamento === 'atrasada';
  const pago = p.pagamento === 'paga' || p.pagamento === 'estornada_parcial';
  const mudar = (para: string, sucesso: string) => void executar(() => chamar('mudar_pedido', { p_pedido: p.id, p_para: para }), { sucesso });
  const verCobranca = p.minha || pode('cobrancas.ver');
  const cobranca = p.minha ? `/a/${academia.id}/pagamentos/${p.cobranca}` : `/a/${academia.id}/financeiro/${p.cobranca}`;
  return (
    <>
      <Cartao>
        <View style={{ gap: espaco.xs }}>
          <Texto variante="numero">{reais(p.total)}</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            <Selo titulo={selo.titulo} tom={selo.tom} />
            {p.situacao === 'pronto' && !pago && <Selo titulo="Pronto para retirar" tom="sucesso" />}
            {p.situacao === 'entregue' && !pago && <Selo titulo="Entregue" />}
          </View>
        </View>
        {p.minha && andando && (
          <Texto cor="textoSuave">
            {emAberto ? `Pague até ${mostrarData(p.vencimento)} para garantir as peças.` : p.situacao === 'pronto' ? 'Retire na recepção.' : pago ? 'A academia vai separar e avisar quando estiver pronto.' : 'A academia está conferindo o comprovante.'}
          </Texto>
        )}
        {p.minha && emAberto && p.situacao !== 'cancelado' ? (
          <Botao titulo="Pagar" largo aoTocar={() => router.push(cobranca as Href)} />
        ) : (
          verCobranca && <Botao titulo={p.equipe && emAberto && pode('cobrancas.receber') ? 'Receber' : 'Ver a cobrança'} variante={p.equipe && emAberto ? 'primario' : 'secundario'} aoTocar={() => router.push(cobranca as Href)} />
        )}
        <Linha rotulo="Para" valor={p.aluno} />
        {p.pagador !== p.aluno && <Linha rotulo="Quem paga" valor={p.pagador} />}
        <Linha rotulo="Pedido em" valor={`${new Date(p.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}${p.equipe ? (p.pelo_app ? ', pelo app' : `, no balcão${p.por ? ` por ${p.por}` : ''}`) : ''}`} />
        {p.entregue_em && <Linha rotulo="Entregue em" valor={new Date(p.entregue_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} />}
        <Linha rotulo="Motivo do cancelamento" valor={p.motivo} />
      </Cartao>

      <Secao titulo="Produtos">
        <Cartao semPreenchimento>
          {p.itens.map((i, n) => (
            <View key={i.id}>
              <Item titulo={`${i.quantidade > 1 ? `${i.quantidade} x ` : ''}${i.nome}`} detalhe={mostrarModelo(i) || undefined} fim={<Texto variante="destaque">{reais(i.preco * i.quantidade)}</Texto>} ultimo={n === p.itens.length - 1 || Boolean(p.trocas[i.id])} />
              {p.trocas[i.id] && (
                <View style={{ paddingHorizontal: espaco.md, paddingBottom: espaco.sm, flexDirection: 'row' }}>
                  <Botao titulo="Trocar tamanho ou cor" rotulo={`Trocar tamanho ou cor: ${i.nome} ${mostrarModelo(i)}`} variante="secundario" aoTocar={() => setTroca(i)} />
                </View>
              )}
            </View>
          ))}
        </Cartao>
      </Secao>

      {p.equipe && andando && (
        <Secao titulo="Entrega">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {p.situacao === 'novo' && <Botao titulo="Está separado" carregando={executando} aoTocar={() => mudar('pronto', 'Separado. Quem comprou foi avisado.')} />}
            <Botao titulo="Entregar" variante={p.situacao === 'novo' ? 'secundario' : 'primario'} carregando={executando} aoTocar={() => (pago ? mudar('entregue', 'Entregue.') : setAcao('entregar'))} />
            {p.situacao === 'pronto' && <Botao titulo="Ainda não está separado" variante="discreto" desativado={executando} aoTocar={() => mudar('novo', 'Voltou para os novos.')} />}
          </View>
        </Secao>
      )}
      {andando && emAberto && (p.minha || p.equipe) && <Botao titulo="Cancelar pedido" variante="secundario" aoTocar={() => setAcao('cancelar')} />}
      {p.equipe && andando && pago && <Texto cor="textoSuave">Para cancelar, devolva o pagamento na cobrança. As peças voltam ao estoque sozinhas.</Texto>}
      {p.equipe && p.situacao === 'entregue' &&
        (p.pagamento === 'estornada' || p.pagamento === 'cancelada' ? (
          <Botao titulo="Registrar devolução das peças" variante="secundario" aoTocar={() => setAcao('devolver')} />
        ) : (
          <Texto cor="textoSuave">Se a pessoa devolver as peças, primeiro {emAberto ? 'cancele a cobrança' : 'devolva o pagamento'}. Depois registre aqui a volta ao estoque.</Texto>
        ))}

      <Folha aberta={acao === 'cancelar' || acao === 'devolver'} titulo={acao === 'devolver' ? 'Devolução das peças' : 'Cancelar pedido'} aoFechar={() => setAcao(null)}>
        {acao === 'cancelar' && <Cancelar p={p} aoFechar={() => setAcao(null)} />}
        {acao === 'devolver' && <Devolver p={p} aoFechar={() => setAcao(null)} />}
      </Folha>
      <Folha aberta={troca !== null} titulo="Trocar tamanho ou cor" aoFechar={() => setTroca(null)}>
        {troca && <Trocar p={p} item={troca} aoFechar={() => setTroca(null)} />}
      </Folha>
      <Confirmacao
        aberta={acao === 'entregar'}
        titulo="Entregar sem receber?"
        texto="Este pedido ainda não foi pago. A cobrança continua aberta no nome de quem comprou."
        acao="Entregar mesmo assim"
        tom="primario"
        aoFechar={() => setAcao(null)}
        aoConfirmar={() => {
          setAcao(null);
          mudar('entregue', 'Entregue. Falta receber.');
        }}
      />
    </>
  );
}

export default function TelaPedido() {
  const { pedido, de } = useLocalSearchParams<{ pedido: string; de?: string }>();
  const { academia } = useAcademia();
  const consulta = usePedido(pedido);
  return (
    <Pagina estreita titulo={consulta.data ? `Pedido ${consulta.data.numero}` : 'Pedido'} voltarPara={`/a/${academia.id}/${de === 'vendas' || (consulta.data && !consulta.data.minha) ? 'vendas' : 'loja'}`}>
      <Consulta consulta={consulta}>{(p) => <Detalhe p={p} />}</Consulta>
    </Pagina>
  );
}
