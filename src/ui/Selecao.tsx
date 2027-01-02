import { Check } from '@/ui/icones';
import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, movimento, raio, TOQUE_MINIMO } from '@/tema/tokens';
import { useDentroDoCartao } from './superficie';
import { Texto } from './Texto';
import { Toque } from './Toque';
import { curva, Vista } from './animado';

type Opcao<T extends string> = { valor: T; titulo: string };

/** Escolha única entre poucas opções. */
export function Segmentado<T extends string>({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: Opcao<T>[]; valor: T; aoMudar: (v: T) => void }) {
  const { cores } = useTema();
  const dentro = useDentroDoCartao();
  return (
    <View role="radiogroup" aria-label={rotulo} style={{ flexDirection: 'row', backgroundColor: dentro ? cores.elevado : cores.superficie, borderRadius: raio.controle, padding: 4 }}>
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Toque
            key={o.valor}
            role="radio"
            aria-checked={ativo}
            onPress={() => aoMudar(o.valor)}
            style={{
              flex: 1,
              minHeight: TOQUE_MINIMO - 4,
              paddingHorizontal: espaco.xs,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: raio.controle - 2,
              backgroundColor: ativo ? cores.solido : 'transparent',
            }}>
            <Texto variante="rotulo" cor={ativo ? 'sobreSolido' : 'textoSuave'} centro>
              {o.titulo}
            </Texto>
          </Toque>
        );
      })}
    </View>
  );
}

/** Filtro que liga e desliga. */
export function Filtro({ titulo, rotulo = titulo, ativo, aoMudar, quantidade }: { titulo: string; /** Nome completo para o leitor de tela. */ rotulo?: string; ativo: boolean; aoMudar: (v: boolean) => void; quantidade?: number }) {
  const { cores } = useTema();
  const dentro = useDentroDoCartao();
  return (
    <Toque
      role="checkbox"
      aria-checked={ativo}
      aria-label={quantidade === undefined ? rotulo : `${rotulo}, ${quantidade}`}
      onPress={() => aoMudar(!ativo)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: espaco.xxs + 2,
        minHeight: TOQUE_MINIMO - 4,
        paddingHorizontal: espaco.md,
        borderRadius: raio.cheio,
        backgroundColor: ativo ? cores.solido : dentro ? cores.elevado : cores.superficie,
      }}>
      {ativo && <Check size={16} color={cores.sobreSolido} strokeWidth={2.5} />}
      <Texto variante="rotulo" cor={ativo ? 'sobreSolido' : 'texto'}>
        {titulo}
      </Texto>
      {quantidade !== undefined && (
        <Texto variante="rotulo" cor={ativo ? 'sobreSolido' : 'textoSuave'}>
          {quantidade}
        </Texto>
      )}
    </Toque>
  );
}

export function Interruptor({ titulo, descricao, ligado, aoMudar }: { titulo: string; descricao?: string; ligado: boolean; aoMudar: (v: boolean) => void }) {
  const { cores, semMovimento } = useTema();
  return (
    <Toque
      role="switch"
      aria-checked={ligado}
      aria-label={titulo}
      onPress={() => aoMudar(!ligado)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, minHeight: TOQUE_MINIMO + 8 }}>
      <View style={{ flex: 1 }}>
        <Texto variante="destaque">{titulo}</Texto>
        {descricao && (
          <Texto variante="legenda" cor="textoSuave">
            {descricao}
          </Texto>
        )}
      </View>
      <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: ligado ? cores.destaque : cores.bordaControle }}>
        <Vista
          style={[
            { width: 26, height: 26, borderRadius: 13, backgroundColor: ligado ? cores.sobreDestaque : cores.superficie },
            { transform: [{ translateX: ligado ? 20 : 0 }] },
            !semMovimento && { transitionProperty: 'transform', transitionDuration: movimento.estado, transitionTimingFunction: curva(...movimento.curva) },
          ]}
        />
      </View>
    </Toque>
  );
}
