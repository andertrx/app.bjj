import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { pecas, useCarrinho, useVitrine } from '@/dados/loja';
import { EscolherModelo } from '@/telas/EscolherModelo';
import { FotoProduto, tituloCarrinho } from '@/telas/Loja';
import { raio } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { ShoppingBag } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

export default function ProdutoDaLoja() {
  const { produto } = useLocalSearchParams<{ produto: string }>();
  const router = useRouter();
  const avisar = useAviso();
  const { academia } = useAcademia();
  const base = `/a/${academia.id}/loja`;
  const loja = useVitrine(academia.id);
  const carrinho = useCarrinho(`familia:${academia.id}`);
  const p = loja.data?.produtos.find((x) => x.id === produto);
  const n = pecas(carrinho.itens);
  return (
    <Pagina estreita titulo={p?.nome ?? 'Produto'} voltarPara={base}>
      <Consulta consulta={loja}>
        {(d) =>
          !p ? (
            <Cartao semPreenchimento>
              <Mensagem icone={ShoppingBag} titulo="Este produto saiu da loja" texto="Veja o que mais está disponível." acao={{ titulo: 'Voltar para a loja', aoTocar: () => router.replace(base as Href) }} />
            </Cartao>
          ) : (
            <>
              {p.foto && (
                <View style={{ borderRadius: raio.lg, overflow: 'hidden' }}>
                  <FotoProduto foto={p.foto} />
                </View>
              )}
              {p.descricao && <Texto>{p.descricao}</Texto>}
              <Cartao>
                {d.para.length === 0 ? (
                  <Texto>Para comprar, peça ao seu responsável. O pedido sai pela conta dele.</Texto>
                ) : (
                  <EscolherModelo
                    nome={p.nome}
                    variacoes={p.variacoes}
                    noCarrinho={carrinho.itens}
                    aoPor={(i) => {
                      carrinho.por(i);
                      avisar({ texto: 'No carrinho.' });
                    }}
                  />
                )}
              </Cartao>
              {n > 0 && <Botao titulo={tituloCarrinho(n)} icone={ShoppingBag} variante="secundario" largo aoTocar={() => router.push(`${base}/carrinho` as Href)} />}
            </>
          )
        }
      </Consulta>
    </Pagina>
  );
}
