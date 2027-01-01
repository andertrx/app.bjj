import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { reais } from '@/dados/financeiro';
import { contar, novaChave, paraEnviar, totalDoCarrinho, useCarrinho, useVitrine } from '@/dados/loja';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { ItensDoCarrinho } from '@/telas/Loja';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { ShoppingBag } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

export default function Carrinho() {
  const router = useRouter();
  const { academia } = useAcademia();
  const base = `/a/${academia.id}/loja`;
  const loja = useVitrine(academia.id);
  const { itens, mudar, esvaziar } = useCarrinho(`familia:${academia.id}`);
  const { executar, executando } = useAcao();
  const [chave] = useState(novaChave);
  const [escolhido, setEscolhido] = useState<string>();
  const [erro, setErro] = useState<string>();
  // O estoque e o preço podem ter mudado desde que a peça entrou no carrinho.
  const atual = (id: string) => loja.data?.produtos.flatMap((p) => p.variacoes).find((v) => v.id === id);
  const conferidos = loja.data ? itens.map((i) => ({ ...i, preco: atual(i.variacao)?.preco ?? i.preco, livre: atual(i.variacao)?.livre ?? 0 })) : itens;
  const falta = conferidos.find((i) => i.quantidade > i.livre);
  const total = totalDoCarrinho(conferidos);
  return (
    <Pagina estreita titulo="Carrinho" voltarPara={base}>
      <Consulta consulta={loja}>
        {(d) => {
          const para = d.para.length === 1 ? d.para[0].id : escolhido;
          if (itens.length === 0)
            return (
              <Cartao semPreenchimento>
                <Mensagem icone={ShoppingBag} titulo="Seu carrinho está vazio" texto="Escolha um produto para começar." acao={{ titulo: 'Ver a loja', aoTocar: () => router.replace(base as Href) }} />
              </Cartao>
            );
          const pedir = async () => {
            if (!para) return setErro('Escolha para quem é.');
            if (falta) return setErro(falta.livre === 0 ? `${falta.nome} acabou. Tire do carrinho para continuar.` : `De ${falta.nome}, só há ${falta.livre}. Diminua a quantidade.`);
            setErro(undefined);
            let id = '';
            const ok = await executar(async () => void (id = await chamar<string>('comprar', { p_aluno: para, p_itens: paraEnviar(conferidos), p_total: total, p_chave: chave })), { aoErro: setErro });
            if (!ok) return void loja.refetch();
            router.replace(`${base}/pedidos/${id}` as Href);
            esvaziar();
          };
          return (
            <>
              <ItensDoCarrinho itens={conferidos} mudar={mudar} />
              {d.para.length > 1 && (
                <View style={{ gap: espaco.xs }}>
                  <Texto variante="rotulo">Para quem é</Texto>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                    {d.para.map((p) => (
                      <Filtro key={p.id} titulo={p.nome} ativo={p.id === para} aoMudar={() => { setEscolhido(p.id); setErro(undefined); }} />
                    ))}
                  </View>
                </View>
              )}
              <Cartao>
                <View>
                  <Texto variante="rotulo" cor="textoSuave">
                    Total
                  </Texto>
                  <Texto variante="numero">{reais(total)}</Texto>
                </View>
                <Texto cor="textoSuave">As peças ficam guardadas por {contar(d.prazo_dias, 'dia', 'dias')} para você pagar. A retirada é na academia.</Texto>
                {erro && (
                  <Texto cor="perigo" role="alert">
                    {erro}
                  </Texto>
                )}
                <Botao titulo="Fazer pedido" largo carregando={executando} aoTocar={() => void pedir()} />
              </Cartao>
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
