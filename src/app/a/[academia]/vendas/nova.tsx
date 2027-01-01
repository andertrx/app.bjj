import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { reais } from '@/dados/financeiro';
import { mostrarPreco, novaChave, paraEnviar, totalDoCarrinho, useCarrinho, useCatalogo, useCompradores, usePagadores, type Produto } from '@/dados/loja';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { EscolherModelo } from '@/telas/EscolherModelo';
import { FotoProduto, ItensDoCarrinho } from '@/telas/Loja';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Plus, ShoppingBag } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { useEspera } from '@/ui/useEspera';

type Comprador = { id: string; nome: string };

function EscolherComprador({ aoEscolher }: { aoEscolher: (c: Comprador) => void }) {
  const { academia } = useAcademia();
  const [busca, setBusca] = useState('');
  const lista = useCompradores(academia.id, useEspera(busca.trim()));
  return (
    <>
      <Campo tipo="busca" rotulo="Nome ou matrícula" valor={busca} aoMudar={setBusca} autoFocus />
      <Cartao semPreenchimento>
        <Consulta consulta={lista}>
          {(d) =>
            d.length === 0 ? (
              <View style={{ padding: espaco.md }}>
                <Texto cor="textoSuave">Nenhum aluno com esse nome.</Texto>
              </View>
            ) : (
              d.map((a, i) => <Item key={a.id} titulo={a.nome} detalhe={`Matrícula ${a.matricula}`} inicio={<Avatar nome={a.nome} />} aoTocar={() => aoEscolher(a)} ultimo={i === d.length - 1} />)
            )
          }
        </Consulta>
      </Cartao>
    </>
  );
}

function EscolherProduto({ chave, aoFechar }: { chave: string; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const catalogo = useCatalogo(academia.id);
  const carrinho = useCarrinho(chave);
  const [busca, setBusca] = useState('');
  const [produto, setProduto] = useState<Produto | null>(null);
  const vender = (p: Produto) => p.variacoes.filter((v) => v.ativa).map((v) => ({ ...v, preco: v.preco ?? p.preco }));
  if (produto)
    return (
      <>
        <Texto variante="destaque">{produto.nome}</Texto>
        <EscolherModelo
          nome={produto.nome}
          variacoes={vender(produto)}
          noCarrinho={carrinho.itens}
          aoPor={(i) => {
            carrinho.por(i);
            aoFechar();
          }}
        />
        <Botao titulo="Escolher outro produto" variante="discreto" aoTocar={() => setProduto(null)} />
      </>
    );
  const b = busca.trim().toLowerCase();
  return (
    <>
      <Campo tipo="busca" rotulo="Produto ou código" valor={busca} aoMudar={setBusca} />
      <Cartao semPreenchimento>
        <Consulta consulta={catalogo}>
          {(d) => {
            const lista = d.produtos.filter((p) => p.ativo && vender(p).length > 0 && (!b || p.nome.toLowerCase().includes(b) || p.variacoes.some((v) => v.codigo?.toLowerCase() === b)));
            return lista.length === 0 ? (
              <Mensagem icone={ShoppingBag} titulo={b ? 'Nada com esse nome' : 'Nenhum produto à venda'} texto={b ? 'Confira o nome ou o código.' : 'Cadastre em Loja, Produtos e estoque.'} />
            ) : (
              lista.map((p, i) => {
                const livre = vender(p).some((v) => v.livre > 0);
                return <Item key={p.id} titulo={p.nome} detalhe={livre ? mostrarPreco(vender(p).map((v) => v.preco)) : 'Esgotado'} inicio={<FotoProduto foto={p.foto} tamanho={44} />} aoTocar={() => setProduto(p)} ultimo={i === lista.length - 1} />;
              })
            );
          }}
        </Consulta>
      </Cartao>
    </>
  );
}

function QuemPaga({ aluno, valor, aoMudar }: { aluno: string; valor?: string; aoMudar: (id: string) => void }) {
  const pagadores = usePagadores(aluno);
  return (
    <Consulta consulta={pagadores} linhas={1}>
      {(lista) =>
        lista.length === 0 ? (
          <Texto cor="perigo">Inclua antes um responsável na ficha: menor de idade não pode ser quem paga.</Texto>
        ) : (
          <View style={{ gap: espaco.xs }}>
            <Texto variante="rotulo">Quem paga</Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              {lista.map((p) => (
                <Filtro key={p.id} titulo={p.nome} ativo={(valor ?? lista[0].id) === p.id} aoMudar={() => aoMudar(p.id)} />
              ))}
            </View>
          </View>
        )
      }
    </Consulta>
  );
}

export default function NovaVenda() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const base = `/a/${academia.id}`;
  const chaveCarrinho = `balcao:${academia.id}`;
  const { itens, mudar, esvaziar } = useCarrinho(chaveCarrinho);
  const { executar, executando } = useAcao();
  const [chave] = useState(novaChave);
  const [comprador, setComprador] = useState<Comprador | null>(null);
  const [pagador, setPagador] = useState<string>();
  const [folha, setFolha] = useState<'comprador' | 'produto' | null>(null);
  const [entregue, setEntregue] = useState(true);
  const [data, setData] = useState(mostrarData(hojeIso()));
  const [erro, setErro] = useState<string>();
  const pagadores = usePagadores(comprador?.id ?? '', Boolean(comprador)).data;
  const total = totalDoCarrinho(itens);
  if (!pode('loja.vender')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  const vender = async () => {
    const em = lerData(data);
    const quem = pagador ?? pagadores?.[0]?.id;
    if (!comprador) return setErro('Escolha para quem é a venda.');
    if (!quem) return setErro('Escolha quem paga.');
    if (itens.length === 0) return setErro('Escolha ao menos um produto.');
    if (!em) return setErro('Vencimento: use o formato dia/mês/ano.');
    if (em < hojeIso()) return setErro('O vencimento não pode ser no passado.');
    setErro(undefined);
    let id = '';
    if (!(await executar(async () => void (id = await chamar<string>('vender', { p_aluno: comprador.id, p_pagador: quem, p_itens: paraEnviar(itens), p_total: total, p_vencimento: em, p_entregue: entregue, p_chave: chave })), { sucesso: 'Venda registrada. Falta receber.', aoErro: setErro }))) return;
    router.replace(`${base}/loja/pedidos/${id}?de=vendas` as Href);
    esvaziar();
  };
  return (
    <Pagina estreita titulo="Nova venda" voltarPara={`${base}/vendas`}>
      <Secao titulo="Para quem">
        <Cartao semPreenchimento>
          <Item titulo={comprador?.nome ?? 'Escolher o aluno'} detalhe={comprador ? 'Toque para trocar' : 'A venda fica na ficha e nos pagamentos dele'} inicio={comprador ? <Avatar nome={comprador.nome} /> : undefined} aoTocar={() => setFolha('comprador')} ultimo />
        </Cartao>
        {comprador && <QuemPaga aluno={comprador.id} valor={pagador} aoMudar={setPagador} />}
      </Secao>
      <Secao titulo="Produtos">
        {itens.length > 0 && <ItensDoCarrinho itens={itens} mudar={mudar} />}
        <Botao titulo={itens.length > 0 ? 'Mais um produto' : 'Escolher produto'} icone={Plus} variante="secundario" largo aoTocar={() => setFolha('produto')} />
      </Secao>
      <Cartao>
        <Interruptor titulo="Já entreguei" descricao="Desligue se a pessoa vai buscar depois" ligado={entregue} aoMudar={setEntregue} />
        <Campo rotulo="Vencimento" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" ajuda="Hoje, se a pessoa paga agora." />
        <View>
          <Texto variante="rotulo" cor="textoSuave">
            Total
          </Texto>
          <Texto variante="numero">{reais(total)}</Texto>
        </View>
        {erro && (
          <Texto cor="perigo" role="alert">
            {erro}
          </Texto>
        )}
        <Botao titulo="Registrar venda" largo carregando={executando} aoTocar={() => void vender()} />
        <Texto cor="textoSuave">{pode('cobrancas.receber') ? 'O recebimento é na próxima tela.' : 'Quem recebe pagamentos dá a baixa na cobrança.'}</Texto>
      </Cartao>
      <Folha aberta={folha !== null} titulo={folha === 'comprador' ? 'Para quem é' : 'Escolher produto'} aoFechar={() => setFolha(null)}>
        {folha === 'comprador' && (
          <EscolherComprador
            aoEscolher={(c) => {
              setComprador(c);
              setPagador(undefined);
              setFolha(null);
            }}
          />
        )}
        {folha === 'produto' && <EscolherProduto chave={chaveCarrinho} aoFechar={() => setFolha(null)} />}
      </Folha>
    </Pagina>
  );
}
