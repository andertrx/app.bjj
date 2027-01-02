import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { nomeEsporte, nomeSistema, resumoEsporte, resumoSistema, type Esporte, type Sistema } from '@/dados/esportes';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Texto } from '@/ui/Texto';
import { lista, Opcoes } from './Contato';

export type EscolhaEsporte = { esporte?: Esporte; sistema?: Sistema };
export const faltaEsporte = (e: EscolhaEsporte) => (!e.esporte ? 'Escolha o esporte.' : e.esporte === 'muay_thai' && !e.sistema ? 'Escolha a escala de cordas.' : undefined);

/** O esporte define a graduação que vem pronta. */
export function EscolherEsporte({ escolha: e, aoMudar, erro }: { escolha: EscolhaEsporte; aoMudar: (e: EscolhaEsporte) => void; erro?: string }) {
  return (
    <View style={{ gap: espaco.sm }}>
      <Opcoes<Esporte> titulo="Esporte" opcoes={lista(nomeEsporte)} valor={e.esporte} aoMudar={(esporte) => aoMudar({ esporte })} />
      {e.esporte && (
        <Texto variante="legenda" cor="textoSuave">
          {resumoEsporte[e.esporte]}
        </Texto>
      )}
      {e.esporte === 'muay_thai' && (
        <>
          <Opcoes<Sistema> titulo="Escala de cordas" opcoes={lista(nomeSistema)} valor={e.sistema} aoMudar={(sistema) => aoMudar({ ...e, sistema })} />
          {e.sistema && (
            <Texto variante="legenda" cor="textoSuave">
              {resumoSistema[e.sistema]}
            </Texto>
          )}
        </>
      )}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
    </View>
  );
}

export function TrocarEsporte({ aoFechar }: { aoFechar: () => void }) {
  const { academia, peca } = useAcademia();
  const { executar, executando } = useAcao();
  const [escolha, setEscolha] = useState<EscolhaEsporte>({ esporte: academia.esporte ?? 'jiu_jitsu', sistema: academia.sistema ?? undefined });
  const [erro, setErro] = useState<string>();
  const igual = escolha.esporte === (academia.esporte ?? 'jiu_jitsu') && (escolha.sistema ?? null) === (academia.sistema ?? null);
  const salvar = async () => {
    const falta = faltaEsporte(escolha) ?? (igual ? 'Este já é o esporte da academia.' : undefined);
    setErro(falta);
    if (falta) return;
    if (await executar(() => chamar('mudar_esporte', { p_academia: academia.id, p_esporte: escolha.esporte, p_sistema: escolha.sistema ?? null }), { sucesso: 'Esporte trocado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Texto cor="textoSuave">{peca('As faixas e exigências de hoje saem, com o que você tiver mudado nelas, e entram as do novo esporte. Só dá para trocar antes de informar a faixa do primeiro aluno.')}</Texto>
      <EscolherEsporte
        escolha={escolha}
        aoMudar={(e) => {
          setErro(undefined);
          setEscolha(e);
        }}
        erro={erro}
      />
      <Botao titulo="Trocar esporte" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}
