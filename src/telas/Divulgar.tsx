import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { QrCode } from '@/ui/QrCode';
import { Interruptor } from '@/ui/Selecao';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Compartilhar, site } from './Compartilhar';

type Props = {
  link: UseQueryResult<{ codigo: string; aberta: boolean }>;
  rpc: 'mudar_link_matricula' | 'mudar_link_experimental';
  caminho: 'matricula' | 'experimental';
  explicacao: string;
  interruptor: string;
  abriu: string;
  fechou: string;
  qr: string;
  /** Vai antes do link na mensagem do WhatsApp. */
  convite: string;
};

/** Liga, desliga, mostra e troca um link público da academia. */
export function Divulgar({ link, rpc, caminho, explicacao, interruptor, abriu, fechou, qr, convite }: Props) {
  const { academia } = useAcademia();
  const { executar } = useAcao();
  const [trocar, setTrocar] = useState(false);
  const mudar = (p_aberta: boolean, p_trocar = false) => chamar(rpc, { p_academia: academia.id, p_aberta, p_trocar });
  return (
    <Consulta consulta={link} linhas={1}>
      {({ codigo, aberta }) => {
        const url = `${site()}/${caminho}/${codigo}`;
        return (
          <>
            <Texto cor="textoSuave">{explicacao}</Texto>
            <Interruptor titulo={interruptor} ligado={aberta} aoMudar={(v) => void executar(() => mudar(v), { sucesso: v ? abriu : fechou })} />
            {aberta && (
              <>
                <QrCode texto={url} rotulo={qr} />
                <Compartilhar link={url} texto={`${convite} ${url}`} />
                <Botao titulo="Trocar o link" variante="discreto" largo aoTocar={() => setTrocar(true)} />
              </>
            )}
            <Confirmacao
              aberta={trocar}
              titulo="Trocar o link?"
              texto="O link e o código impresso atuais param de funcionar. Os pedidos já enviados continuam."
              acao="Trocar link"
              aoFechar={() => setTrocar(false)}
              aoConfirmar={() => {
                setTrocar(false);
                void executar(() => mudar(true, true), { sucesso: 'Link trocado.' });
              }}
            />
          </>
        );
      }}
    </Consulta>
  );
}
