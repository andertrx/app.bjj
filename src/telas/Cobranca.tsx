import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { abrirComprovante, enviarComprovante, escolherDocumento } from '@/dados/arquivos';
import { htmlRecibo, useCaixa, type Recibo } from '@/dados/caixa';
import { aberta, lerDinheiro, mascaraDinheiro, nomeDoMesCurto, nomeForma, quando, reais, total, useCobranca, type Cobranca as Dados, type Forma } from '@/dados/financeiro';
import { imprimir } from '@/dados/imprimir';
import { encerrarOnline, pedirAsaas } from '@/dados/provedor';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { formatarCnpj, hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Copy, FileUp, Printer } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro, Interruptor, Segmentado } from '@/ui/Selecao';
import { Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Linha } from './Linha';
import { LinkDePagamento, PagarPeloApp } from './PagarPeloApp';
import { SeloCobranca } from './LinhaCobranca';

type Acao = 'receber' | 'aprovar' | 'recusar' | 'cancelar' | 'estornar';
const titulos: Record<Acao, string> = { receber: 'Receber', aprovar: 'Aprovar comprovante', recusar: 'Recusar comprovante', cancelar: 'Cancelar cobrança', estornar: 'Estornar pagamento' };
const formas: Forma[] = ['pix', 'dinheiro', 'cartao_credito', 'cartao_debito', 'transferencia'];

const JA_PAGOU = 'A pessoa já tinha pago pelo app. A baixa entrou.';

const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

/** Receber no balcão e aprovar comprovante pedem quase o mesmo. */
function Receber({ c, aprovar, aoFechar }: { c: Dados; aprovar: boolean; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [forma, setForma] = useState<Forma>('pix');
  const [data, setData] = useState(mostrarData(hojeIso()));
  const [dispensar, setDispensar] = useState(false);
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string>();
  const { academia, pode } = useAcademia();
  const caixa = useCaixa(academia.id, pode('caixa.operar') || pode('financeiro.ver'));
  const encargos = c.multa + c.juros;
  const em = lerData(data);
  const mudouData = em !== null && em !== hojeIso() && encargos > 0;
  const avisar = useAviso();
  const salvar = async () => {
    if (!em) return setErro('Use o formato dia/mês/ano.');
    setErro(undefined);
    const ok = await executar(
      async () => {
        if (await encerrarOnline(c)) return avisar({ texto: JA_PAGOU });
        await (aprovar
          ? chamar('avaliar_comprovante', { p_cobranca: c.id, p_aprovar: true, p_em: em, p_dispensar: dispensar })
          : chamar('receber_cobranca', { p_cobranca: c.id, p_forma: forma, p_em: em, p_dispensar: dispensar, p_observacao: nota }));
        avisar({ texto: 'Pagamento registrado.' });
      },
      { aoErro: setErro },
    );
    if (ok) aoFechar();
  };
  return (
    <>
      {aprovar ? (
        <Texto>Confira na conta da academia se o valor entrou. Um comprovante pode ser falso ou de um Pix agendado.</Texto>
      ) : (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Como recebeu</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {formas.map((f) => (
              <Filtro key={f} titulo={nomeForma[f]} ativo={forma === f} aoMudar={() => setForma(f)} />
            ))}
          </View>
        </View>
      )}
      <Campo rotulo="Data do pagamento" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      {encargos > 0 && <Interruptor titulo="Dispensar multa e juros" descricao={`${reais(encargos)} se o pagamento for hoje`} ligado={dispensar} aoMudar={setDispensar} />}
      {!aprovar && forma === 'dinheiro' && caixa.data && <Texto cor="textoSuave">{!caixa.data.aberto ? 'Você não tem caixa aberto. O pagamento vale, mas não entra na conferência da gaveta.' : em === hojeIso() ? 'Entra no seu caixa.' : 'Com data de outro dia, não entra no seu caixa.'}</Texto>}
      {!aprovar && <Campo rotulo="Observação (opcional)" valor={nota} aoMudar={setNota} maxLength={300} />}
      {c.online.aberto && <Texto cor="textoSuave">O Pix e o boleto abertos no app deixam de valer.</Texto>}
      <Texto variante="destaque">{dispensar || encargos === 0 ? `Entra ${reais(c.valor)}` : mudouData ? 'Multa e juros são calculados pela data do pagamento' : `Entra ${reais(total(c))}`}</Texto>
      <Erro texto={erro} />
      <Botao titulo="Confirmar pagamento" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function ComMotivo({ c, acao, aoFechar }: { c: Dados; acao: 'recusar' | 'cancelar'; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string>();
  const avisar = useAviso();
  const recusar = acao === 'recusar';
  const fazer = async () => {
    if (!recusar && (await encerrarOnline(c))) return avisar({ texto: JA_PAGOU });
    await (recusar ? chamar('avaliar_comprovante', { p_cobranca: c.id, p_aprovar: false, p_motivo: motivo }) : chamar('cancelar_cobranca', { p_cobranca: c.id, p_motivo: motivo }));
    avisar({ texto: recusar ? 'Comprovante recusado.' : 'Cobrança cancelada.' });
  };
  return (
    <>
      <Texto>{recusar ? 'A cobrança continua em aberto, e quem enviou lê o motivo.' : c.pedido ? 'A cobrança deixa de valer. Se as peças ainda não foram entregues, o pedido se cancela e elas voltam ao estoque. Quem comprou lê o motivo.' : c.evento ? 'A cobrança deixa de valer, a inscrição no evento se cancela e a vaga fica livre. Quem se inscreveu lê o motivo.' : 'A cobrança deixa de valer. Ela continua guardada, com o motivo. A mensalidade deste mês não é gerada de novo.'}</Texto>
      <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} />
      <Erro texto={erro} />
      <Botao
        titulo={titulos[acao]}
        variante="perigo"
        largo
        carregando={executando}
        aoTocar={() =>
          motivo.trim().length < 5 ? setErro(recusar ? 'Escreva o motivo da recusa. Quem enviou vai ler.' : 'Escreva o motivo do cancelamento.') : void executar(fazer, { aoErro: setErro }).then((ok) => ok && aoFechar())
        }
      />
    </>
  );
}

function Estornar({ c, aoFechar }: { c: Dados; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const p = c.pagamentos[0];
  const resta = p.valor - p.estornos.reduce((n, e) => n + e.valor, 0);
  const parcial = resta < p.valor;
  const [tipo, setTipo] = useState<'devolucao' | 'engano'>('devolucao');
  const [valor, setValor] = useState(mascaraDinheiro(`${resta}`));
  const [motivo, setMotivo] = useState('');
  const [doCaixa, setDoCaixa] = useState(false);
  const [erro, setErro] = useState<string>();
  const { academia, pode } = useAcademia();
  const caixa = useCaixa(academia.id, pode('caixa.operar'));
  const avisar = useAviso();
  const pelaConta = p.estorna_online;
  const devolver = async () => {
    const r = await pedirAsaas<{ andamento?: boolean }>({ acao: 'estornar', cobranca: c.id, valor: lerDinheiro(valor), motivo });
    avisar({ texto: r.andamento ? 'Devolução pedida. A cobrança muda quando o Asaas concluir.' : 'Devolução feita pelo Asaas.' });
  };
  const temCaixa = !pelaConta && tipo === 'devolucao' && Boolean(caixa.data?.aberto);
  return (
    <>
      {!parcial && !p.asaas && (
        <Segmentado
          rotulo="O que aconteceu"
          opcoes={[
            { valor: 'devolucao', titulo: 'Devolvi o dinheiro' },
            { valor: 'engano', titulo: 'Baixa errada' },
          ]}
          valor={tipo}
          aoMudar={setTipo}
        />
      )}
      <Texto>{pelaConta ? 'O dinheiro sai da conta da academia no Asaas e volta para quem pagou.' : tipo === 'engano' ? 'O pagamento não aconteceu. A cobrança volta a ficar em aberto.' : 'Registre aqui depois de devolver. O sistema não envia dinheiro.'}</Texto>
      {tipo === 'devolucao' && <Campo rotulo={pelaConta ? 'Valor a devolver (R$)' : 'Valor devolvido (R$)'} valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" ajuda={`Até ${reais(resta)}.`} />}
      {temCaixa && <Interruptor titulo="Devolvi em dinheiro, do meu caixa" ligado={doCaixa} aoMudar={setDoCaixa} />}
      {c.evento && tipo === 'devolucao' && <Texto cor="textoSuave">Devolvendo tudo antes do evento, a inscrição se cancela e a vaga fica livre.</Texto>}
      {c.pedido && tipo === 'devolucao' && <Texto cor="textoSuave">Devolvendo tudo, o pedido da loja que ainda não foi entregue se cancela, e as peças voltam ao estoque.</Texto>}
      <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} />
      <Erro texto={erro} />
      <Botao titulo={pelaConta ? 'Devolver pelo Asaas' : tipo === 'engano' ? 'Desfazer a baixa' : 'Registrar devolução'} variante="perigo" largo carregando={executando} aoTocar={() => void executar(() => pelaConta ? devolver() : chamar('estornar_cobranca', { p_cobranca: c.id, p_tipo: tipo, p_valor: lerDinheiro(valor), p_motivo: motivo, p_do_caixa: temCaixa && doCaixa }), { sucesso: pelaConta ? undefined : tipo === 'engano' ? 'Baixa desfeita.' : 'Devolução registrada.', aoErro: setErro }).then((ok) => ok && aoFechar())} />
    </>
  );
}

function Pagar({ c }: { c: Dados }) {
  const avisar = useAviso();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const copiar = (chave: string) =>
    Platform.OS === 'web'
      ? navigator.clipboard.writeText(chave).then(
          () => avisar({ texto: 'Chave copiada.' }),
          () => avisar({ texto: 'Não foi possível copiar. Selecione a chave e copie.', tom: 'perigo' }),
        )
      : Share.share({ message: chave });
  return (
    <Secao titulo={c.online.disponivel ? 'Pagou de outra forma?' : 'Como pagar'}>
      <Cartao>
        {c.online.disponivel ? (
          <Texto cor="textoSuave">Envie o comprovante, e a academia confere. Se pagou aqui pelo app, não precisa.</Texto>
        ) : c.pix ? (
          <>
            <View>
              <Texto variante="rotulo" cor="textoSuave">
                Chave Pix{c.pix.nome ? ` de ${c.pix.nome}` : ''}
              </Texto>
              <Texto selectable variante="destaque">
                {c.pix.chave}
              </Texto>
            </View>
            <Botao titulo="Copiar chave Pix" icone={Copy} variante="secundario" largo aoTocar={() => void copiar(c.pix!.chave)} />
            <Texto cor="textoSuave">Pague {reais(total(c))} e envie o comprovante. A academia confere e confirma.</Texto>
          </>
        ) : (
          <Texto cor="textoSuave">Pague na recepção. Se pagar por Pix ou transferência, envie o comprovante aqui.</Texto>
        )}
        <Botao
          titulo={c.comprovante ? 'Trocar comprovante' : 'Enviar comprovante'}
          icone={FileUp}
          largo
          variante={c.online.disponivel ? 'secundario' : 'primario'}
          carregando={executando}
          aoTocar={() =>
            void executar(async () => {
              const a = await escolherDocumento();
              if (!a) return;
              await enviarComprovante(academia.id, c.id, a);
              avisar({ texto: 'Comprovante enviado. A academia vai conferir.' });
            })
          }
        />
      </Cartao>
    </Secao>
  );
}

function Detalhe({ c }: { c: Dados }) {
  const router = useRouter();
  const { academia, pode, veAlunos } = useAcademia();
  const { executar } = useAcao();
  const [acao, setAcao] = useState<Acao | null>(null);
  const fechar = () => setAcao(null);
  const emAberto = aberta(c);
  const receber = c.equipe && pode('cobrancas.receber');
  const encargos = c.multa + c.juros;
  const esperando = c.comprovantes.find((x) => x.situacao === 'enviado');
  return (
    <>
      <Cartao>
        <View style={{ gap: espaco.xs }}>
          <Texto variante="numero">{reais(emAberto ? total(c) : c.valor)}</Texto>
          <View style={{ flexDirection: 'row' }}>
            <SeloCobranca c={c} />
          </View>
        </View>
        {emAberto && encargos > 0 && (
          <Texto cor="textoSuave">
            {reais(c.valor)} + {[c.multa > 0 && `multa de ${reais(c.multa)}`, c.juros > 0 && `juros de ${reais(c.juros)}`].filter(Boolean).join(' + ')}
          </Texto>
        )}
        <Linha rotulo={c.pago_em ? 'Pagamento' : 'Vencimento'} valor={quando(c)} />
        {c.pago_em && <Linha rotulo="Vencimento" valor={mostrarData(c.vencimento)} />}
        {emAberto && encargos === 0 && c.carencia_ate && c.carencia_ate > c.vencimento && c.carencia_ate >= hojeIso() && <Linha rotulo="Sem multa nem juros até" valor={mostrarData(c.carencia_ate)} />}
        <Linha rotulo="Quem paga" valor={c.pagador} />
        {c.motivo && <Linha rotulo="Motivo do cancelamento" valor={c.motivo} />}
        {c.evento && <Botao titulo="Ver o evento" variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/eventos/${c.evento!.id}` as Href)} />}
        {c.pedido && (c.minha || pode('loja.vender')) && <Botao titulo={`Ver o pedido ${c.pedido.numero}`} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/loja/pedidos/${c.pedido!.id}` as Href)} />}
      </Cartao>

      {esperando && c.equipe && (
        <Secao titulo="Comprovante para conferir">
          <Cartao>
            <Botao titulo="Abrir comprovante" variante="secundario" largo aoTocar={() => void executar(() => abrirComprovante(esperando.arquivo))} />
            {receber && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                <Botao titulo="Aprovar" aoTocar={() => setAcao('aprovar')} />
                <Botao titulo="Recusar" variante="secundario" aoTocar={() => setAcao('recusar')} />
              </View>
            )}
          </Cartao>
        </Secao>
      )}
      {emAberto && c.minha && c.online.disponivel && !esperando && <PagarPeloApp c={c} />}
      {emAberto && c.minha && <Pagar c={c} />}
      {c.online.estornando !== null && (
        <Cartao>
          <Texto>Devolução de {reais(c.online.estornando)} em andamento no Asaas.</Texto>
        </Cartao>
      )}
      {emAberto && !esperando && (receber || (c.equipe && pode('cobrancas.cancelar'))) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {receber && <Botao titulo="Receber" aoTocar={() => setAcao('receber')} />}
          {pode('cobrancas.cancelar') && <Botao titulo="Cancelar cobrança" variante="secundario" aoTocar={() => setAcao('cancelar')} />}
        </View>
      )}
      {emAberto && c.equipe && !c.minha && !esperando && c.online.disponivel && <LinkDePagamento c={c} />}

      <Secao titulo="O que está sendo cobrado">
        <Cartao semPreenchimento>
          {c.itens.map((i, n) => (
            <Item
              key={n}
              titulo={`${i.descricao}${i.referencia ? `, ${nomeDoMesCurto(i.referencia)}` : ''}`}
              detalhe={`${i.aluno}${i.desconto > 0 ? `. ${reais(i.valor)}, com ${reais(i.desconto)} de desconto` : ''}`}
              fim={<Texto variante="destaque">{reais(i.valor - i.desconto)}</Texto>}
              aoTocar={c.equipe && veAlunos ? () => router.push(`/a/${academia.id}/alunos/${i.aluno_id}` as Href) : undefined}
              ultimo={n === c.itens.length - 1}
            />
          ))}
        </Cartao>
      </Secao>

      {c.pagamentos.length > 0 && (
        <Secao titulo="Pagamentos">
          {c.pagamentos.map((p) => (
            <Cartao key={p.id}>
              <Texto variante="destaque">
                {reais(p.valor)} em {nomeForma[p.forma]}
              </Texto>
              <Texto cor="textoSuave">
                {mostrarData(p.em)}
                {p.multa + p.juros > 0 ? `. Inclui ${reais(p.multa + p.juros)} de multa e juros` : ''}
                {p.dispensado > 0 ? `. Multa e juros dispensados: ${reais(p.dispensado)}` : ''}
                {p.por ? `. Registrado por ${p.por}` : ''}
                {p.asaas ? '. Confirmado pelo Asaas' : ''}
                {p.tarifa ? `. Tarifa: ${reais(p.tarifa)}` : ''}
              </Texto>
              {p.observacao && <Texto cor="textoSuave">{p.observacao}</Texto>}
              {p.estornos.map((e, n) => (
                <Texto key={n} cor="perigo">
                  {e.tipo === 'engano' ? 'Baixa desfeita' : `Devolvido ${reais(e.valor)}`} em {mostrarData(e.em)}
                  {e.motivo ? `. ${e.motivo}` : ''}
                </Texto>
              ))}
              {p.valor > p.estornos.reduce((n, e) => n + e.valor, 0) && (
                <Botao
                  titulo="Recibo"
                  rotulo="Imprimir ou salvar o recibo"
                  icone={Printer}
                  variante="secundario"
                  aoTocar={() =>
                    void executar(async () => {
                      const r = await chamar<Recibo>('ver_recibo', { p_pagamento: p.id });
                      await imprimir(htmlRecibo(r, r.cnpj && formatarCnpj(r.cnpj)));
                    })
                  }
                />
              )}
            </Cartao>
          ))}
          {c.equipe && pode('cobrancas.estornar') && (c.situacao === 'paga' || c.situacao === 'estornada_parcial') && c.online.estornando === null && <Botao titulo="Estornar" variante="secundario" aoTocar={() => setAcao('estornar')} />}
        </Secao>
      )}

      {c.comprovantes.length > 0 && (c.minha || !esperando || c.comprovantes.length > 1) && (
        <Secao titulo="Comprovantes enviados">
          <Cartao semPreenchimento>
            {c.comprovantes.map((x, n) => (
              <Item
                key={x.id}
                titulo={`Enviado em ${new Date(x.em).toLocaleDateString('pt-BR')}`}
                detalhe={x.motivo ?? undefined}
                fim={<Selo titulo={x.situacao === 'enviado' ? 'Em análise' : x.situacao === 'aprovado' ? 'Aprovado' : 'Recusado'} tom={x.situacao === 'enviado' ? 'alerta' : x.situacao === 'aprovado' ? 'sucesso' : 'perigo'} />}
                aoTocar={() => void executar(() => abrirComprovante(x.arquivo))}
                ultimo={n === c.comprovantes.length - 1}
              />
            ))}
          </Cartao>
        </Secao>
      )}

      <Folha aberta={acao !== null} titulo={acao ? titulos[acao] : ''} aoFechar={fechar}>
        {(acao === 'receber' || acao === 'aprovar') && <Receber c={c} aprovar={acao === 'aprovar'} aoFechar={fechar} />}
        {(acao === 'recusar' || acao === 'cancelar') && <ComMotivo c={c} acao={acao} aoFechar={fechar} />}
        {acao === 'estornar' && c.pagamentos.length > 0 && <Estornar c={c} aoFechar={fechar} />}
      </Folha>
    </>
  );
}

export function TelaCobranca({ id, voltarPara }: { id: string; voltarPara: string }) {
  const consulta = useCobranca(id);
  return (
    <Pagina estreita titulo={consulta.data ? `Cobrança ${consulta.data.numero}` : 'Cobrança'} voltarPara={voltarPara}>
      <Consulta consulta={consulta}>{(c) => <Detalhe c={c} />}</Consulta>
    </Pagina>
  );
}
