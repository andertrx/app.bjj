import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { usePedidos, type SituacaoPedido } from '@/dados/loja';
import { LinhaPedido } from '@/telas/Loja';
import { useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Plus, ShoppingBag } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';

const grupos: { valor: SituacaoPedido; titulo: string; vazio: string; texto: string }[] = [
  { valor: 'novo', titulo: 'Novos', vazio: 'Nada para separar', texto: 'Pedidos feitos pelo app aparecem aqui.' },
  { valor: 'pronto', titulo: 'Prontos', vazio: 'Ninguém para retirar', texto: 'Aqui ficam os pedidos já separados, esperando a pessoa buscar.' },
  { valor: 'entregue', titulo: 'Entregues', vazio: 'Nenhuma entrega ainda', texto: 'As vendas do balcão e os pedidos retirados ficam aqui.' },
  { valor: 'cancelado', titulo: 'Cancelados', vazio: 'Nenhum pedido cancelado', texto: 'Pedidos sem pagamento se cancelam sozinhos e aparecem aqui.' },
  { valor: 'devolvido', titulo: 'Devolvidos', vazio: 'Nenhuma devolução', texto: 'Aqui ficam os pedidos que a pessoa trouxe de volta.' },
];

export default function Vendas() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const celular = useFormato() === 'celular';
  const [grupo, setGrupo] = useState<SituacaoPedido>('novo');
  const vende = pode('loja.vender');
  const pedidos = usePedidos(academia.id, grupo, vende);
  const base = `/a/${academia.id}`;
  const contagem = pedidos.data?.pages[0].contagem;
  const g = grupos.find((x) => x.valor === grupo)!;
  if (!vende && !pode('loja.gerenciar')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  return (
    <Pagina titulo="Loja" voltarPara={celular ? `${base}/ajustes` : undefined} acao={vende && <Botao titulo="Nova venda" icone={Plus} aoTocar={() => router.push(`${base}/vendas/nova` as Href)} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        <Botao titulo="Produtos e estoque" variante="secundario" aoTocar={() => router.push(`${base}/vendas/produtos` as Href)} />
      </View>
      {vende && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {grupos
              .filter((x) => x.valor !== 'devolvido' || grupo === 'devolvido' || (contagem?.devolvido ?? 0) > 0)
              .map((x) => (
                <Filtro key={x.valor} titulo={x.titulo} quantidade={contagem?.[x.valor]} ativo={x.valor === grupo} aoMudar={() => setGrupo(x.valor)} />
              ))}
          </View>
          <Cartao semPreenchimento>
            <Consulta consulta={pedidos}>
              {({ pages }) => {
                const lista = pages.flatMap((p) => p.pedidos);
                return lista.length === 0 ? <Mensagem icone={ShoppingBag} titulo={g.vazio} texto={g.texto} /> : lista.map((p, i) => <LinhaPedido key={p.id} p={p} equipe ultimo={i === lista.length - 1} />);
              }}
            </Consulta>
          </Cartao>
          {pedidos.hasNextPage && <Botao titulo="Ver mais" variante="secundario" largo carregando={pedidos.isFetchingNextPage} aoTocar={() => void pedidos.fetchNextPage()} />}
        </>
      )}
    </Pagina>
  );
}
