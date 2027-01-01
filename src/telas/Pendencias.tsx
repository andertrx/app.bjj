import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { reais } from '@/dados/financeiro';
import { nomePendencia, oQueFazer, usePendencias, type Pendencia } from '@/dados/provedor';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { useTema } from '@/tema/Tema';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { CircleAlert } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Resolver({ p, aoFechar }: { p: Pendencia; aoFechar: () => void }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string>();
  const daConta = p.cobranca === null;
  return (
    <>
      <Texto>{oQueFazer[p.tipo]}</Texto>
      {p.cobranca && <Botao titulo={`Abrir cobrança ${p.numero}`} variante="secundario" largo aoTocar={() => (aoFechar(), router.push(`/a/${academia.id}/financeiro/${p.cobranca}` as Href))} />}
      {daConta && pode('provedor.conectar') && <Botao titulo="Abrir Receber pelo app" largo aoTocar={() => (aoFechar(), router.push(`/a/${academia.id}/ajustes/asaas` as Href))} />}
      {daConta && !pode('provedor.conectar') && <Texto cor="textoSuave">Só o dono da academia pode resolver. Avise.</Texto>}
      {!daConta && pode('cobrancas.receber') && (
        <>
          <Campo rotulo="Como foi resolvido" valor={nota} aoMudar={setNota} maxLength={300} />
          {erro && (
            <Texto cor="perigo" role="alert">
              {erro}
            </Texto>
          )}
          <Botao titulo="Marcar como resolvido" largo carregando={executando} aoTocar={() => nota.trim().length < 5 ? setErro('Escreva como foi resolvido.') : void executar(() => chamar('resolver_pendencia', { p_pendencia: p.id, p_nota: nota }), { sucesso: 'Resolvido.', aoErro: setErro }).then((ok) => ok && aoFechar())} />
        </>
      )}
    </>
  );
}

/** O que a conferência com o Asaas achou e precisa de uma pessoa. Não ocupa espaço quando está tudo certo. */
export function Pendencias() {
  const { cores } = useTema();
  const { academia } = useAcademia();
  const { data } = usePendencias(academia.id);
  const [aberta, setAberta] = useState<Pendencia | null>(null);
  if (!data?.length) return null;
  return (
    <Secao titulo="Precisa da sua atenção">
      <Cartao semPreenchimento>
        {data.map((p, i) => (
          <Item
            key={p.id}
            titulo={nomePendencia[p.tipo]}
            detalhe={p.pagador ? `${p.pagador}, cobrança ${p.numero}${p.valor ? `, ${reais(p.valor)}` : ''}` : undefined}
            inicio={<CircleAlert size={24} color={cores.perigo} />}
            aoTocar={() => setAberta(p)}
            ultimo={i === data.length - 1}
          />
        ))}
      </Cartao>
      <Folha aberta={aberta !== null} titulo={aberta ? nomePendencia[aberta.tipo] : ''} aoFechar={() => setAberta(null)}>
        {aberta && <Resolver p={aberta} aoFechar={() => setAberta(null)} />}
      </Folha>
    </Secao>
  );
}
