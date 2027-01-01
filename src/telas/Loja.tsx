import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { reais } from '@/dados/financeiro';
import { contar, mostrarModelo, resumirItens, selarPedido, urlProduto, type NoCarrinho, type Pedido } from '@/dados/loja';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { BotaoIcone } from '@/ui/Botao';
import { Minus, Plus, ShoppingBag, Trash2 } from '@/ui/icones';
import { Texto } from '@/ui/Texto';

/** Foto do produto, ou uma sacola no lugar dela. Sem largura, ocupa o espaço que houver. */
export function FotoProduto({ foto, tamanho }: { foto: string | null; tamanho?: number }) {
  const { cores } = useTema();
  const url = urlProduto(foto);
  return (
    <View aria-hidden style={{ width: tamanho ?? '100%', height: tamanho, aspectRatio: tamanho ? undefined : 1, borderRadius: tamanho ? raio.md : 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: url ? '#ffffff' : cores.elevado }}>
      {url ? <Image source={url} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={0} /> : <ShoppingBag size={tamanho ? 22 : 40} color={cores.textoSuave} />}
    </View>
  );
}

export function Quantidade({ nome, valor, maximo, aoMudar, aceitaZero }: { nome: string; valor: number; maximo: number; aoMudar: (n: number) => void; aceitaZero?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: raio.md, borderWidth: 1, borderColor: cores.bordaControle }}>
      <BotaoIcone icone={aceitaZero && valor === 1 ? Trash2 : Minus} rotulo={aceitaZero && valor === 1 ? `Tirar ${nome}` : `Menos ${nome}`} desativado={valor <= 1 && !aceitaZero} aoTocar={() => aoMudar(valor - 1)} />
      <Texto variante="destaque" aria-live="polite" aria-label={`Quantidade de ${nome}: ${valor}`} style={{ minWidth: 28, textAlign: 'center' }}>
        {valor}
      </Texto>
      <BotaoIcone icone={Plus} rotulo={`Mais ${nome}`} desativado={valor >= maximo} aoTocar={() => aoMudar(valor + 1)} />
    </View>
  );
}

/** O que está no carrinho, com a quantidade de cada um. */
export function ItensDoCarrinho({ itens, mudar }: { itens: NoCarrinho[]; mudar: (variacao: string, quantidade: number) => void }) {
  const { cores } = useTema();
  return (
    <Cartao semPreenchimento>
      {itens.map((i, n) => (
        <View key={i.variacao} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.sm, padding: espaco.md, borderBottomWidth: n === itens.length - 1 ? 0 : 1, borderColor: cores.borda }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140 }}>
            <Texto variante="destaque">{i.nome}</Texto>
            <Texto variante="legenda" cor="textoSuave">
              {[mostrarModelo(i), reais(i.preco)].filter(Boolean).join('. ')}
            </Texto>
            {i.quantidade >= i.livre && (
              <Texto variante="legenda" cor="alerta">
                {i.livre === 1 ? 'É a última peça' : `São as últimas ${i.livre}`}
              </Texto>
            )}
          </View>
          <Quantidade nome={`${i.nome} ${mostrarModelo(i)}`.trim()} valor={i.quantidade} maximo={i.livre} aceitaZero aoMudar={(q) => mudar(i.variacao, q)} />
        </View>
      ))}
    </Cartao>
  );
}

export function LinhaPedido({ p, equipe, ultimo }: { p: Pedido; equipe?: boolean; ultimo: boolean }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const selo = selarPedido(p);
  const pago = p.pagamento === 'paga' || p.pagamento === 'estornada_parcial';
  return (
    <Item
      titulo={equipe ? p.aluno : `Pedido ${p.numero}, ${reais(p.total)}`}
      detalhe={equipe ? `${p.numero}: ${resumirItens(p.itens)}` : resumirItens(p.itens)}
      // Nas listas da equipe a situação já está no filtro: interessa se foi pago.
      fim={<Selo titulo={equipe && pago && p.situacao !== 'cancelado' ? 'Pago' : !equipe && p.situacao === 'pronto' && !pago ? 'Pronto, falta pagar' : selo.titulo} tom={selo.tom} />}
      aoTocar={() => router.push(`/a/${academia.id}/loja/pedidos/${p.id}${equipe ? '?de=vendas' : ''}` as Href)}
      ultimo={ultimo}
    />
  );
}
export const tituloCarrinho = (n: number) => (n === 0 ? 'Carrinho' : `Carrinho, ${contar(n, 'peça', 'peças')}`);
