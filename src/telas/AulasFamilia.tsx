import { useState } from 'react';
import { View } from 'react-native';

import { nomeEstado, type EstadoAula } from '@/dados/familia';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Confirmacao, useAviso } from '@/ui/Sobreposicao';

export type LinhaFamilia = { chave: string; aula: string; aluno: string; titulo: string; detalhe?: string; nome: string; estado: EstadoAula };

/** Reserva e cancelamento feitos pela própria família. `aberta`: a aula ainda não começou. */
export function AulasFamilia({ linhas, aberta = true }: { linhas: LinhaFamilia[]; aberta?: boolean }) {
  const avisar = useAviso();
  const { executar, executando } = useAcao();
  const [cancelar, setCancelar] = useState<LinhaFamilia | null>(null);
  const reservar = async (l: LinhaFamilia) => {
    let s = '';
    const ok = await executar(async () => {
      s = await chamar<string>('reservar_aula', { p_aula: l.aula, p_aluno: l.aluno });
    });
    if (ok) avisar({ texto: s === 'espera' ? `Aula cheia. ${l.nome} entrou na espera.` : `Aula reservada para ${l.nome}.` });
  };
  return (
    <>
      <Cartao semPreenchimento>
        {linhas.map((l, i) => (
          <Item
            key={l.chave}
            titulo={l.titulo}
            detalhe={[l.detalhe, nomeEstado[l.estado]].filter(Boolean).join('. ')}
            fim={
              !aberta || l.estado === 'fixo' ? undefined : (
                <View>
                  {l.estado === 'reservar' ? (
                    <Botao titulo="Reservar" rotulo={`Reservar: ${l.titulo}${l.detalhe ? `, ${l.detalhe}` : ''}`} desativado={executando} aoTocar={() => void reservar(l)} />
                  ) : (
                    <Botao titulo="Cancelar" rotulo={`Cancelar: ${l.titulo}${l.detalhe ? `, ${l.detalhe}` : ''}`} variante="discreto" aoTocar={() => setCancelar(l)} />
                  )}
                </View>
              )
            }
            ultimo={i === linhas.length - 1}
          />
        ))}
      </Cartao>
      <Confirmacao
        aberta={cancelar !== null}
        titulo={cancelar?.estado === 'espera' ? `Tirar ${cancelar.nome} da espera?` : `Cancelar a reserva de ${cancelar?.nome ?? ''}?`}
        texto="A vaga fica livre para outra pessoa. Você pode reservar de novo se ainda houver lugar."
        acao={cancelar?.estado === 'espera' ? 'Sair da espera' : 'Cancelar reserva'}
        aoFechar={() => setCancelar(null)}
        aoConfirmar={() => {
          const l = cancelar;
          setCancelar(null);
          if (l) void executar(() => chamar('cancelar_reserva', { p_aula: l.aula, p_aluno: l.aluno }), { sucesso: 'Reserva cancelada.' });
        }}
      />
    </>
  );
}
