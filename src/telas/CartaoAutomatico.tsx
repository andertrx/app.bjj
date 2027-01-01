import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { nomeCartao, useMeuCartao } from '@/dados/provedor';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { CreditCard } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

/** Autorização para cobrar as próximas mensalidades no mesmo cartão. Some quando a academia não recebe pelo app. */
export function CartaoAutomatico() {
  const { academia } = useAcademia();
  const { data } = useMeuCartao(academia.id);
  const { executar, executando } = useAcao();
  const [retirar, setRetirar] = useState(false);
  if (!data || (!data.disponivel && !data.cartao)) return null;
  const c = data.cartao;
  const mudar = (ligado: boolean) => void executar(() => chamar('autorizar_cartao', { p_academia: academia.id, p_ligado: ligado }), { sucesso: ligado ? 'Cartão automático autorizado.' : 'Autorização retirada.' });
  return (
    <Secao titulo="Cartão automático">
      <Cartao>
        {c?.ativo && <Texto variante="destaque">{nomeCartao(c.bandeira, c.final)}</Texto>}
        <Texto cor={c ? 'textoSuave' : 'texto'}>
          {c?.ativo
            ? 'As próximas mensalidades são cobradas neste cartão, no dia do vencimento.'
            : c
              ? 'Autorizado. Falta pagar uma cobrança com cartão de crédito aqui pelo app: o cartão usado passa a valer para as próximas mensalidades.'
              : 'Autorize e pague uma cobrança com cartão de crédito. As próximas mensalidades são cobradas no mesmo cartão, no dia do vencimento, até você retirar a autorização.'}
        </Texto>
        {c ? (
          <Botao titulo="Retirar autorização" variante="secundario" largo carregando={executando} aoTocar={() => setRetirar(true)} />
        ) : (
          <Botao titulo="Autorizar cartão automático" icone={CreditCard} variante="secundario" largo carregando={executando} aoTocar={() => mudar(true)} />
        )}
        <Texto variante="legenda" cor="textoSuave">
          Guardamos só a bandeira e os 4 últimos números. Cobranças avulsas nunca são cobradas sozinhas.
        </Texto>
      </Cartao>
      <Confirmacao
        aberta={retirar}
        titulo="Retirar a autorização?"
        texto="As próximas mensalidades deixam de ser cobradas no cartão. Você paga cada uma pelo app ou na academia."
        acao="Retirar autorização"
        aoFechar={() => setRetirar(false)}
        aoConfirmar={() => {
          setRetirar(false);
          mudar(false);
        }}
      />
    </Secao>
  );
}
