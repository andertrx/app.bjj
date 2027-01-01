import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { lerDinheiro, mascaraDinheiro, reais } from '@/dados/financeiro';
import { contar, mostrarModelo, nomeCategoria, separarLista, tirarFotoProduto, trocarFotoProduto, useCatalogo, useMovimentos, type Movimento, type Produto, type VariacaoEstoque } from '@/dados/loja';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { FormProduto } from '@/telas/FormProduto';
import { FotoProduto } from '@/telas/Loja';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Camera, Pencil, Plus, ShoppingBag } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const numero = (v: string) => v.replace(/\D/g, '').slice(0, 5);
const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

function Criar({ p, aoFechar }: { p: Produto; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const avisar = useAviso();
  const [tamanhos, setTamanhos] = useState('');
  const [cores, setCores] = useState('');
  const [erro, setErro] = useState<string>();
  const t = separarLista(tamanhos);
  const c = separarLista(cores);
  const n = Math.max(t.length, 1) * Math.max(c.length, 1);
  const criar = async () => {
    if (t.length + c.length === 0 && p.variacoes.length > 0) return setErro('Escreva os tamanhos ou as cores.');
    if (t.some((x) => x.length > 20) || c.some((x) => x.length > 30)) return setErro('Use nomes curtos: tamanho com até 20 letras e cor com até 30.');
    setErro(undefined);
    const ok = await executar(
      async () => {
        const novas = await chamar<number>('criar_variacoes', { p_produto: p.id, p_tamanhos: t, p_cores: c });
        avisar({ texto: novas === 0 ? 'Essas opções já existiam.' : novas === 1 ? '1 opção criada.' : `${novas} opções criadas.` });
      },
      { aoErro: setErro },
    );
    if (ok) aoFechar();
  };
  return (
    <>
      <Texto>Separe por vírgula. Cada tamanho é combinado com cada cor.</Texto>
      <Campo rotulo="Tamanhos" valor={tamanhos} aoMudar={setTamanhos} maxLength={400} placeholder="A1, A2, A3" autoCapitalize="characters" />
      <Campo rotulo="Cores" valor={cores} aoMudar={setCores} maxLength={400} placeholder="Branco, Azul" ajuda="O que não muda no produto pode ficar vazio." />
      {t.length + c.length > 0 && <Texto cor="textoSuave">{contar(n, 'combinação', 'combinações')}</Texto>}
      <Erro texto={erro} />
      <Botao titulo={t.length + c.length === 0 && p.variacoes.length === 0 ? 'Não tem tamanho nem cor' : 'Criar'} largo carregando={executando} aoTocar={() => void criar()} />
    </>
  );
}

function Entrada({ p, aoFechar }: { p: Produto; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [q, setQ] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string>();
  const itens = Object.entries(q).flatMap(([id, v]) => (Number(v) > 0 ? [{ id, quantidade: Number(v) }] : []));
  const total = itens.reduce((n, i) => n + i.quantidade, 0);
  return (
    <>
      <Texto>Quantas peças chegaram de cada. Elas somam com o que já existe.</Texto>
      {p.variacoes
        .filter((v) => v.ativa)
        .map((v) => (
          <Campo key={v.id} rotulo={mostrarModelo(v) || 'Quantidade'} valor={q[v.id] ?? ''} aoMudar={(x) => setQ({ ...q, [v.id]: numero(x).slice(0, 4) })} inputMode="numeric" placeholder="0" ajuda={`Hoje: ${v.livre}`} />
        ))}
      <Erro texto={erro} />
      <Botao titulo={total > 0 ? `Somar ${contar(total, 'peça', 'peças')}` : 'Somar ao estoque'} largo carregando={executando} aoTocar={() => (total === 0 ? setErro('Informe quantas peças chegaram.') : void executar(() => chamar('dar_entrada', { p_produto: p.id, p_itens: itens }), { sucesso: 'Estoque atualizado.', aoErro: setErro }).then((ok) => ok && aoFechar()))} />
    </>
  );
}

function Opcao({ p, v, aoFechar }: { p: Produto; v: VariacaoEstoque; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [aba, setAba] = useState<'contagem' | 'perda' | 'dados'>('contagem');
  const [q, setQ] = useState('');
  const [motivo, setMotivo] = useState('');
  const [preco, setPreco] = useState(mascaraDinheiro(`${v.preco ?? p.preco}`));
  const [codigo, setCodigo] = useState(v.codigo ?? '');
  const [ativa, setAtiva] = useState(v.ativa);
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    const n = Number(q);
    if (aba === 'dados') {
      if (lerDinheiro(preco) < 100) return setErro('Informe um preço a partir de R$ 1,00.');
    } else if (q === '' || (aba === 'perda' && n === 0)) return setErro('Informe a quantidade.');
    else if (aba === 'perda' && n > v.livre) return setErro(`Só há ${v.livre} no estoque, sem contar as separadas.`);
    else if (aba === 'perda' && motivo.trim().length < 3) return setErro('Escreva o motivo.');
    else if (aba === 'contagem' && n < v.separadas) return setErro(`Há ${contar(v.separadas, 'peça separada', 'peças separadas')} para pedidos. Conte junto, ou cancele o pedido antes.`);
    setErro(undefined);
    const ok = await executar(() => (aba === 'dados' ? chamar('salvar_variacao', { p_variacao: v.id, p_codigo: codigo, p_preco: lerDinheiro(preco), p_ativa: ativa }) : chamar('ajustar_estoque', { p_variacao: v.id, p_tipo: aba, p_quantidade: n, p_motivo: motivo })), { sucesso: aba === 'dados' ? 'Alterações salvas.' : 'Estoque atualizado.', aoErro: setErro });
    if (ok) aoFechar();
  };
  return (
    <>
      <Texto cor="textoSuave">
        {contar(v.livre, 'peça livre', 'peças livres')}
        {v.separadas > 0 ? ` e ${contar(v.separadas, 'separada', 'separadas')} para pedidos` : ''}.
      </Texto>
      <Segmentado
        rotulo="O que fazer"
        opcoes={[
          { valor: 'contagem', titulo: 'Contagem' },
          { valor: 'perda', titulo: 'Perda' },
          { valor: 'dados', titulo: 'Dados' },
        ]}
        valor={aba}
        aoMudar={(x) => {
          setAba(x);
          setErro(undefined);
        }}
      />
      {aba === 'dados' ? (
        <>
          <Campo rotulo="Preço (R$)" valor={preco} aoMudar={(x) => setPreco(mascaraDinheiro(x))} inputMode="numeric" ajuda={lerDinheiro(preco) === p.preco ? 'O mesmo do produto.' : `O produto custa ${reais(p.preco)}.`} />
          <Campo rotulo="Código (opcional)" valor={codigo} aoMudar={setCodigo} maxLength={40} ajuda="O da etiqueta ou do fornecedor. Serve para buscar." />
          <Interruptor titulo="À venda" ligado={ativa} aoMudar={setAtiva} />
        </>
      ) : (
        <>
          <Campo rotulo={aba === 'perda' ? 'Quantas saíram' : 'Quantas há na prateleira'} valor={q} aoMudar={(x) => setQ(numero(x))} inputMode="numeric" ajuda={aba === 'perda' ? 'Defeito, uso próprio, brinde.' : v.separadas > 0 ? 'Conte tudo, inclusive as separadas para pedidos.' : 'O sistema acerta a diferença.'} />
          <Campo rotulo={aba === 'perda' ? 'Motivo' : 'Observação (opcional)'} valor={motivo} aoMudar={setMotivo} maxLength={200} />
        </>
      )}
      <Erro texto={erro} />
      <Botao titulo="Salvar" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

const nomeMovimento: Record<Movimento['tipo'], string> = { entrada: 'Entrada', ajuste: 'Contagem', perda: 'Perda', venda: 'Pedido', retorno: 'Voltou do pedido' };
function Movimentos({ produto }: { produto: string }) {
  const movimentos = useMovimentos(produto, true);
  return (
    <Secao titulo="Movimentações">
      <Cartao semPreenchimento>
        <Consulta consulta={movimentos} linhas={2}>
          {(lista) =>
            lista.length === 0 ? (
              <View style={{ padding: espaco.md }}>
                <Texto cor="textoSuave">Nenhuma peça entrou ainda.</Texto>
              </View>
            ) : (
              lista.map((m, i) => (
                <Item
                  key={m.id}
                  titulo={`${nomeMovimento[m.tipo]}${m.pedido ? ` ${m.pedido}` : ''}${mostrarModelo(m) ? `: ${mostrarModelo(m)}` : ''}`}
                  detalhe={[new Date(m.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), m.por, m.motivo].filter(Boolean).join('. ')}
                  fim={<Texto variante="destaque">{m.quantidade > 0 ? `+${m.quantidade}` : `−${-m.quantidade}`}</Texto>}
                  ultimo={i === lista.length - 1}
                />
              ))
            )
          }
        </Consulta>
      </Cartao>
    </Secao>
  );
}

function Conteudo({ p }: { p: Produto }) {
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const cuida = pode('loja.gerenciar');
  const [folha, setFolha] = useState<'dados' | 'criar' | 'entrada' | null>(null);
  const [opcao, setOpcao] = useState<VariacaoEstoque | null>(null);
  const [erro, setErro] = useState<string>();
  const fechar = () => {
    setFolha(null);
    setOpcao(null);
    setErro(undefined);
  };
  const gravar = (d: object, sucesso: string) => executar(() => chamar('salvar_produto', { p_academia: academia.id, p_produto: p.id, p: { nome: p.nome, descricao: p.descricao, categoria: p.categoria, preco: p.preco, avisar_em: p.avisar_em, ...d } }), { sucesso, aoErro: folha ? setErro : undefined });
  const livre = (v: VariacaoEstoque) => `${v.livre > 0 ? contar(v.livre, 'livre', 'livres') : 'Acabou'}${v.separadas > 0 ? `, ${contar(v.separadas, 'separada', 'separadas')}` : ''}`;
  return (
    <>
      <Cartao>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.md }}>
          <FotoProduto foto={p.foto} tamanho={96} />
          <View style={{ flex: 1, minWidth: 140 }}>
            <Texto variante="subtitulo">{reais(p.preco)}</Texto>
            <Texto cor="textoSuave">{nomeCategoria[p.categoria]}</Texto>
          </View>
        </View>
        {p.descricao && <Texto>{p.descricao}</Texto>}
        {cuida && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              <Botao titulo="Editar" icone={Pencil} variante="secundario" aoTocar={() => setFolha('dados')} />
              <Botao titulo={p.foto ? 'Trocar foto' : 'Pôr foto'} icone={Camera} variante="secundario" carregando={executando} aoTocar={() => void executar(() => trocarFotoProduto(academia.id, p.id))} />
              {p.foto && <Botao titulo="Tirar foto" variante="discreto" desativado={executando} aoTocar={() => void executar(() => tirarFotoProduto(p.id), { sucesso: 'Foto retirada.' })} />}
            </View>
            <Interruptor titulo="À venda" descricao={p.ativo ? 'Aparece na loja e no balcão' : 'Fora da loja. O histórico continua guardado'} ligado={p.ativo} aoMudar={(ativo) => void gravar({ ativo }, ativo ? 'Voltou para a loja.' : 'Saiu da loja.')} />
          </>
        )}
      </Cartao>
      <Secao titulo="Tamanhos e cores">
        {cuida && p.variacoes.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            <Botao titulo="Chegou mercadoria" icone={Plus} aoTocar={() => setFolha('entrada')} />
            <Botao titulo="Novos tamanhos ou cores" variante="secundario" aoTocar={() => setFolha('criar')} />
          </View>
        )}
        <Cartao semPreenchimento>
          {p.variacoes.length === 0 && <Mensagem icone={ShoppingBag} titulo="Falta dizer os tamanhos" texto="Sem isso, o produto ainda não aparece na loja." acao={cuida ? { titulo: 'Informar tamanhos e cores', aoTocar: () => setFolha('criar') } : undefined} />}
          {p.variacoes.map((v, i) => (
            <Item
              key={v.id}
              titulo={mostrarModelo(v) || 'Único'}
              detalhe={[v.preco !== null && reais(v.preco), v.codigo && `Código ${v.codigo}`].filter(Boolean).join('. ') || undefined}
              fim={<Selo titulo={v.ativa ? livre(v) : 'Fora da loja'} tom={!v.ativa ? 'neutro' : v.livre <= 0 ? 'perigo' : v.livre <= p.avisar_em ? 'alerta' : 'neutro'} />}
              aoTocar={cuida ? () => setOpcao(v) : undefined}
              ultimo={i === p.variacoes.length - 1}
            />
          ))}
        </Cartao>
      </Secao>
      {cuida && p.variacoes.length > 0 && <Movimentos produto={p.id} />}
      <Folha aberta={folha !== null || opcao !== null} titulo={opcao ? mostrarModelo(opcao) || p.nome : folha === 'dados' ? 'Editar produto' : folha === 'entrada' ? 'Chegou mercadoria' : 'Tamanhos e cores'} aoFechar={fechar}>
        {folha === 'dados' && <FormProduto inicial={p} acao="Salvar" salvando={executando} erro={erro} aoSalvar={(d) => void gravar(d, 'Produto salvo.').then((ok) => ok && fechar())} />}
        {folha === 'criar' && <Criar p={p} aoFechar={fechar} />}
        {folha === 'entrada' && <Entrada p={p} aoFechar={fechar} />}
        {opcao && <Opcao p={p} v={opcao} aoFechar={fechar} />}
      </Folha>
    </>
  );
}

export default function TelaProduto() {
  const { produto } = useLocalSearchParams<{ produto: string }>();
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const ve = pode('loja.gerenciar') || pode('loja.vender');
  const catalogo = useCatalogo(academia.id, ve);
  const p = catalogo.data?.produtos.find((x) => x.id === produto);
  const base = `/a/${academia.id}/vendas/produtos`;
  if (!ve) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}` as Href)} />;
  return (
    <Pagina titulo={p?.nome ?? 'Produto'} voltarPara={base}>
      <Consulta consulta={catalogo}>
        {() =>
          p ? (
            <Conteudo p={p} />
          ) : (
            <Cartao semPreenchimento>
              <Mensagem icone={ShoppingBag} titulo="Produto não encontrado" texto="Ele pode ter saído da loja." acao={{ titulo: 'Ver os produtos', aoTocar: () => router.replace(base as Href) }} />
            </Cartao>
          )
        }
      </Consulta>
    </Pagina>
  );
}
