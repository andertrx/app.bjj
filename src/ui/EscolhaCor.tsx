import { useState } from 'react';
import { View } from 'react-native';

import { contraste, COR_VALIDA } from '@/tema/contraste';
import { useTema } from '@/tema/Tema';
import { criarCores, DESTAQUE_PADRAO, espaco, raio } from '@/tema/tokens';
import { Campo } from './Campo';
import { Check } from './icones';
import { Texto } from './Texto';
import { Toque } from './Toque';

const sugestoes = [
  { cor: DESTAQUE_PADRAO, nome: 'Laranja' },
  { cor: '#22b196', nome: 'Tatame' },
  { cor: '#3d7be0', nome: 'Azul' },
  { cor: '#d9a21b', nome: 'Ouro' },
  { cor: '#8a5cd6', nome: 'Violeta' },
  { cor: '#dad7cf', nome: 'Kimono' },
];

export function EscolhaCor({ cor, aoMudar }: { cor: string; aoMudar: (c: string) => void }) {
  const { cores, temaAtual } = useTema();
  // Guarda o que está sendo digitado só enquanto ainda não é uma cor completa.
  const [incompleta, setIncompleta] = useState<string | null>(null);
  const usada = criarCores(temaAtual, cor).destaque;
  return (
    <>
      <View role="radiogroup" aria-label="Cores sugeridas" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {sugestoes.map((s) => {
          const ativa = s.cor === cor;
          return (
            <Toque
              key={s.cor}
              role="radio"
              aria-checked={ativa}
              aria-label={s.nome}
              onPress={() => {
                setIncompleta(null);
                aoMudar(s.cor);
              }}
              style={{ alignItems: 'center', gap: espaco.xxs, width: 64 }}>
              <View style={{ width: 48, height: 48, borderRadius: raio.cheio, backgroundColor: s.cor, borderWidth: ativa ? 3 : 1, borderColor: ativa ? cores.texto : cores.bordaControle, alignItems: 'center', justifyContent: 'center' }}>
                {ativa && <Check size={22} color={contraste(s.cor, '#000000') > 4.5 ? '#000' : '#fff'} strokeWidth={3} />}
              </View>
              <Texto variante="legenda">{s.nome}</Texto>
            </Toque>
          );
        })}
      </View>
      <Campo
        rotulo="Outra cor"
        valor={incompleta ?? cor}
        autoCapitalize="none"
        maxLength={7}
        aoMudar={(v) => {
          const ok = COR_VALIDA.test(v);
          setIncompleta(ok ? null : v);
          if (ok) aoMudar(v.toLowerCase());
        }}
        erro={incompleta !== null ? 'Use o formato #1a2b3c, com 6 letras ou números.' : undefined}
        ajuda={usada !== cor ? `Tom ajustado para ${usada} neste tema, para continuar legível.` : 'Esta cor é usada como está.'}
      />
    </>
  );
}
