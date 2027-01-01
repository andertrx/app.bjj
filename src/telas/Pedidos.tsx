import type { PedidoEnviado } from '@/dados/acesso';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Secao } from '@/ui/Pagina';
import { Confirmacao } from '@/ui/Sobreposicao';
import { useState } from 'react';

/** Matrículas que a pessoa enviou e ainda não viraram cadastro. */
export function Pedidos({ pedidos }: { pedidos: PedidoEnviado[] }) {
  const { executar } = useAcao();
  const [cancelar, setCancelar] = useState<PedidoEnviado | null>(null);
  const retirar = (id: string, sucesso?: string) => void executar(() => chamar('retirar_pedido', { p_pedido: id }), { sucesso });
  if (pedidos.length === 0) return null;
  return (
    <Secao titulo="Matrículas enviadas">
      <Cartao semPreenchimento>
        {pedidos.map((p, i) => (
          <Item
            key={p.id}
            titulo={p.nome}
            detalhe={p.situacao === 'pendente' ? `${p.academia}. Em análise` : `${p.academia}. Não aprovada${p.motivo ? `: ${p.motivo}` : '. Fale com a academia'}`}
            fim={p.situacao === 'pendente' ? <Botao titulo="Desistir" variante="discreto" aoTocar={() => setCancelar(p)} /> : <Botao titulo="Entendi" variante="discreto" aoTocar={() => retirar(p.id)} />}
            inicio={p.situacao === 'recusado' ? <Selo titulo="Recusada" tom="perigo" /> : undefined}
            ultimo={i === pedidos.length - 1}
          />
        ))}
      </Cartao>
      <Confirmacao
        aberta={cancelar !== null}
        titulo={`Desistir da matrícula de ${cancelar?.nome ?? ''}?`}
        texto="O pedido é cancelado e os dados enviados são apagados."
        acao="Desistir da matrícula"
        aoFechar={() => setCancelar(null)}
        aoConfirmar={() => {
          const p = cancelar;
          setCancelar(null);
          if (p) retirar(p.id, 'Pedido cancelado.');
        }}
      />
    </Secao>
  );
}
