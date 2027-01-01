import { useState } from 'react';
import { View } from 'react-native';

import { contraste, COR_VALIDA } from '@/tema/contraste';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Campo } from '@/ui/Campo';
import { Check, X } from '@/ui/icones';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

const tecidos = [
  { cor: '#f3f1ea', nome: 'Branco' },
  { cor: '#17181a', nome: 'Preto' },
  { cor: '#83898f', nome: 'Cinza' },
  { cor: '#e5b421', nome: 'Amarelo' },
  { cor: '#d9691e', nome: 'Laranja' },
  { cor: '#2b7a45', nome: 'Verde' },
  { cor: '#1f4fa3', nome: 'Azul' },
  { cor: '#5b2d86', nome: 'Roxo' },
  { cor: '#5f3a22', nome: 'Marrom' },
  { cor: '#b3201f', nome: 'Vermelho' },
];

/** Cor de uma parte da faixa. Com `opcional`, a parte pode não existir. */
export function CampoCor({ rotulo, cor, opcional, aoMudar }: { rotulo: string; cor: string | undefined; opcional?: boolean; aoMudar: (c: string | undefined) => void }) {
  const { cores } = useTema();
  const [incompleta, setIncompleta] = useState<string | null>(null);
  const [outra, setOutra] = useState(cor !== undefined && !tecidos.some((t) => t.cor === cor));
  const escolher = (c: string | undefined) => {
    setIncompleta(null);
    setOutra(false);
    aoMudar(c);
  };
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">{rotulo}</Texto>
      <View role="radiogroup" aria-label={rotulo} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {[...(opcional ? [{ cor: undefined, nome: 'Nenhuma' }] : []), ...tecidos].map((t) => {
          const ativa = t.cor === cor;
          return (
            <Toque key={t.nome} role="radio" aria-checked={ativa} aria-label={`${rotulo}: ${t.nome}`} onPress={() => escolher(t.cor)} style={{ width: 44, height: 44, borderRadius: raio.md, backgroundColor: t.cor ?? 'transparent', borderWidth: ativa ? 3 : 1, borderColor: ativa ? cores.destaqueTexto : cores.bordaControle, alignItems: 'center', justifyContent: 'center' }}>
              {t.cor === undefined ? <X size={20} color={ativa ? cores.texto : cores.textoSuave} /> : ativa && <Check size={22} color={contraste(t.cor, '#000000') > 4.5 ? '#000' : '#fff'} strokeWidth={3} />}
            </Toque>
          );
        })}
        <Toque role="button" aria-label={`${rotulo}: outra cor`} onPress={() => setOutra(!outra)} style={{ minHeight: 44, paddingHorizontal: espaco.sm, justifyContent: 'center' }}>
          <Texto variante="rotulo" cor="destaqueTexto">
            Outra
          </Texto>
        </Toque>
      </View>
      {outra && (
        <Campo
          rotulo={`${rotulo}: código da cor`}
          valor={incompleta ?? cor ?? ''}
          autoCapitalize="none"
          maxLength={7}
          placeholder="#1a2b3c"
          aoMudar={(v) => {
            const ok = COR_VALIDA.test(v);
            setIncompleta(ok ? null : v);
            if (ok) aoMudar(v.toLowerCase());
          }}
          erro={incompleta ? 'Use o formato #1a2b3c, com 6 letras ou números. Enquanto isso, vale a cor anterior.' : undefined}
        />
      )}
    </View>
  );
}
