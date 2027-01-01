import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarPreco, nomeCategoria, pecas, useCarrinho, useMeusPedidos, useVitrine, type Categoria, type ProdutoVitrine } from '@/dados/loja';
import { FotoProduto, LinhaPedido, tituloCarrinho } from '@/telas/Loja';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { ShoppingBag } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

function CartaoProduto({ p }: { p: ProdutoVitrine }) {
  const { cores } = useTema();
  const router = useRouter();
  const { academia } = useAcademia();
  const tem = p.variacoes.some((v) => v.livre > 0);
  const preco = mostrarPreco(p.variacoes.map((v) => v.preco));
  return (
    <Toque
      onPress={() => router.push(`/a/${academia.id}/loja/${p.id}` as Href)}
      aria-label={`${p.nome}. ${preco}${tem ? '' : '. Esgotado'}`}
      fundoSobre={cores.elevado}
      style={{ flexGrow: 1, flexBasis: 136, maxWidth: 240, borderRadius: raio.lg, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie, overflow: 'hidden' }}>
      <FotoProduto foto={p.foto} />
      <View style={{ padding: espaco.sm, gap: espaco.xxs }}>
        <Texto variante="destaque" numberOfLines={2}>
          {p.nome}
        </Texto>
        <Texto variante="rotulo" cor="textoSuave">
          {tem ? preco : 'Esgotado'}
        </Texto>
      </View>
    </Toque>
  );
}

function MeusPedidos() {
  const { academia } = useAcademia();
  const router = useRouter();
  const todos = useMeusPedidos(academia.id).data ?? [];
  const andando = todos.filter((p) => p.situacao === 'novo' || p.situacao === 'pronto');
  if (todos.length === 0) return null;
  return (
    <Secao titulo="Seus pedidos">
      {andando.length > 0 && (
        <Cartao semPreenchimento>
          {andando.map((p, i) => (
            <LinhaPedido key={p.id} p={p} ultimo={i === andando.length - 1} />
          ))}
        </Cartao>
      )}
      {todos.length > andando.length && <Botao titulo="Ver pedidos anteriores" variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/loja/pedidos` as Href)} />}
    </Secao>
  );
}

export default function Loja() {
  const router = useRouter();
  const { academia } = useAcademia();
  const loja = useVitrine(academia.id);
  const carrinho = useCarrinho(`familia:${academia.id}`);
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const n = pecas(carrinho.itens);
  return (
    <Pagina titulo="Loja" texto={loja.data?.aviso ?? undefined} acao={n > 0 && <Botao titulo={tituloCarrinho(n)} icone={ShoppingBag} aoTocar={() => router.push(`/a/${academia.id}/loja/carrinho` as Href)} />}>
      <MeusPedidos />
      <Consulta consulta={loja}>
        {(d) => {
          if (!d.aberta || d.produtos.length === 0)
            return (
              <Cartao semPreenchimento>
                <Mensagem icone={ShoppingBag} titulo={d.aberta ? 'Nada à venda agora' : 'A loja está fechada'} texto={d.aberta ? 'Quando a academia colocar produtos, eles aparecem aqui.' : 'Para comprar, fale com a recepção.'} />
              </Cartao>
            );
          const categorias = [...new Set(d.produtos.map((p) => p.categoria))];
          const filtro = categoria && categorias.includes(categoria) ? categoria : null;
          return (
            <>
              {d.para.length === 0 && <Texto cor="textoSuave">Para comprar, peça ao seu responsável. O pedido sai pela conta dele.</Texto>}
              {categorias.length > 1 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  <Filtro titulo="Tudo" ativo={filtro === null} aoMudar={() => setCategoria(null)} />
                  {categorias.map((c) => (
                    <Filtro key={c} titulo={nomeCategoria[c]} ativo={filtro === c} aoMudar={() => setCategoria(c)} />
                  ))}
                </View>
              )}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
                {d.produtos
                  .filter((p) => !filtro || p.categoria === filtro)
                  .map((p) => (
                    <CartaoProduto key={p.id} p={p} />
                  ))}
              </View>
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
