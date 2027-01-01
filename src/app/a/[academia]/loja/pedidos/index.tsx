import { useAcademia } from '@/dados/Academia';
import { useMeusPedidos } from '@/dados/loja';
import { LinhaPedido } from '@/telas/Loja';
import { Cartao } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { ShoppingBag } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

export default function MeusPedidos() {
  const { academia } = useAcademia();
  const pedidos = useMeusPedidos(academia.id);
  return (
    <Pagina titulo="Seus pedidos" voltarPara={`/a/${academia.id}/loja`}>
      <Cartao semPreenchimento>
        <Consulta consulta={pedidos}>{(lista) => (lista.length === 0 ? <Mensagem icone={ShoppingBag} titulo="Nenhum pedido ainda" texto="O que você comprar na loja aparece aqui." /> : lista.map((p, i) => <LinhaPedido key={p.id} p={p} ultimo={i === lista.length - 1} />))}</Consulta>
      </Cartao>
    </Pagina>
  );
}
