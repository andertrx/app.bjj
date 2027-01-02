import { useState } from 'react';
import { Platform, View, type LayoutChangeEvent } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio, type Cores } from '@/tema/tokens';
import { ENCHER, SUBIR } from './crescer';
import { Bloco } from './Estados';
import { useEstreia } from './estreia';
import { Riscado } from './Riscado';
import { Texto } from './Texto';
import { Vista } from './animado';

export type Serie = { nome: string; cor: 'destaque' | 'solido' };
/** `valores` segue a ordem das séries. `previstos` é o que ainda vai acontecer: aparece riscado. */
export type Ponto = { rotulo: string; nome: string; valores: number[]; previstos?: number[] };

const ALTURA = 168;
const EIXO = 44;

/** Topo redondo do eixo, para as barras ocuparem bem o espaço. */
export function topoDoEixo(maior: number): number {
  if (maior <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(maior));
  const passo = [1, 2, 4, 6, 8, 10].find((p) => p * base >= maior) ?? 10;
  return Math.max(passo * base, 2);
}

/** 2500 vira "2,5 mil". */
export function curto(n: number): string {
  const casas = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return n >= 1_000_000 ? `${casas(n / 1_000_000)} mi` : n >= 1000 ? `${casas(n / 1000)} mil` : casas(n);
}

function Legenda({ series, temPrevisto }: { series: Serie[]; temPrevisto: boolean }) {
  const { cores } = useTema();
  const marca = { width: 12, height: 12, borderRadius: 4, overflow: 'hidden' } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco.md, rowGap: espaco.xxs }}>
      {series.map((s) => (
        <View key={s.nome} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ ...marca, backgroundColor: cores[s.cor] }} />
          <Texto variante="legenda">{s.nome}</Texto>
        </View>
      ))}
      {temPrevisto && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={marca}>
            <Riscado cor={cores.textoSuave} />
          </View>
          <Texto variante="legenda">Ainda vence</Texto>
        </View>
      )}
    </View>
  );
}

function Barra({ valor, previsto, topo, cor, apagada, entrada }: { valor: number; previsto: number; topo: number; cor: keyof Cores; apagada: boolean; /** Atraso da subida, em ms. Nulo: já pronta. */ entrada: number | null }) {
  const { cores } = useTema();
  const alto = (v: number) => (v <= 0 ? 0 : Math.max(4, (v / topo) * ALTURA));
  const cantos = { borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 } as const;
  return (
    <Vista style={[{ flex: 1, maxWidth: 28, gap: 2, opacity: apagada ? 0.45 : 1 }, entrada !== null && { ...SUBIR, animationDelay: entrada }]}>
      {previsto > 0 && (
        <View style={{ ...cantos, height: alto(previsto), overflow: 'hidden', borderWidth: 1, borderColor: cores[cor] }}>
          <Riscado cor={cores[cor]} />
        </View>
      )}
      {valor > 0 && <View style={{ ...cantos, height: alto(valor), backgroundColor: cores[cor] }} />}
    </Vista>
  );
}

/**
 * Colunas ao longo do tempo. Tocar ou passar o mouse mostra os valores exatos; começa no período atual.
 * Para o leitor de tela, o gráfico inteiro vira uma frase com todos os valores.
 */
export function Colunas({ rotulo, series, pontos, formatar, atual = pontos.length - 1, eixo = (n) => curto(n) }: { rotulo: string; series: Serie[]; pontos: Ponto[]; formatar: (n: number) => string; atual?: number; eixo?: (n: number) => string }) {
  const { cores } = useTema();
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const [largura, setLargura] = useState(0);
  const i = Math.min(escolhido ?? Math.max(0, atual), pontos.length - 1);
  const p = pontos[i];
  const topo = topoDoEixo(Math.max(...pontos.flatMap((x) => x.valores.map((v, s) => v + (x.previstos?.[s] ?? 0)))));
  const estreia = useEstreia(`colunas:${rotulo}`);
  const temPrevisto = pontos.some((x) => x.previstos?.some((v) => v > 0));
  const dizer = (x: Ponto) => `${x.nome}: ${series.map((s, n) => `${s.nome.toLowerCase()} ${formatar(x.valores[n])}${x.previstos?.[n] ? `, ainda vence ${formatar(x.previstos[n])}` : ''}`).join('; ')}`;
  const apontar = (x: number) => {
    if (largura > 0) setEscolhido(Math.max(0, Math.min(pontos.length - 1, Math.floor((x / largura) * pontos.length))));
  };
  // No navegador o mouse escolhe ao passar; no celular, o dedo escolhe ao tocar.
  const gestos =
    Platform.OS === 'web'
      ? { onPointerMove: (e: { nativeEvent: { offsetX: number } }) => apontar(e.nativeEvent.offsetX), onPointerDown: (e: { nativeEvent: { offsetX: number } }) => apontar(e.nativeEvent.offsetX), onPointerLeave: () => setEscolhido(null) }
      : { onTouchStart: (e: { nativeEvent: { locationX: number } }) => apontar(e.nativeEvent.locationX) };
  return (
    <View style={{ gap: espaco.md }}>
      <View aria-hidden style={{ gap: espaco.xs }}>
        <Texto variante="rotulo" cor="textoSuave">
          {p.nome}
        </Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco.lg, rowGap: espaco.xxs }}>
          {series.map((s, n) => (
            <View key={s.nome}>
              <Texto variante="subtitulo" role="none" style={{ fontVariant: ['tabular-nums'] }}>
                {formatar(p.valores[n])}
              </Texto>
              <Texto variante="legenda" cor="textoSuave">
                {s.nome}
                {p.previstos?.[n] ? ` + ${formatar(p.previstos[n])} a vencer` : ''}
              </Texto>
            </View>
          ))}
        </View>
      </View>
      <View role="img" aria-label={`${rotulo}. ${pontos.map(dizer).join('. ')}.`}>
        <View aria-hidden>
          <View style={{ height: ALTURA, marginTop: 8 }}>
            {[1, 0.5, 0].map((f) => (
              <View key={f} style={{ position: 'absolute', left: 0, right: 0, top: (1 - f) * ALTURA - 8, height: 16, flexDirection: 'row', alignItems: 'center' }}>
                <Texto variante="legenda" cor="textoSuave" maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ width: EIXO, fontSize: 11.5, lineHeight: 16 }}>
                  {eixo(topo * f)}
                </Texto>
                <View style={{ flex: 1, height: 1, backgroundColor: cores.borda }} />
              </View>
            ))}
            <View onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)} {...gestos} style={{ position: 'absolute', left: EIXO, right: 0, top: 0, bottom: 0 }}>
              <View pointerEvents="none" style={{ flex: 1, flexDirection: 'row' }}>
                {pontos.map((x, n) => (
                  <View key={x.nome} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3, paddingHorizontal: pontos.length > 6 ? 3 : 6 }}>
                    {series.map((s, k) => (
                      <Barra key={s.nome} valor={x.valores[k]} previsto={x.previstos?.[k] ?? 0} topo={topo} cor={s.cor} apagada={n !== i} entrada={estreia ? n * 30 : null} />
                    ))}
                  </View>
                ))}
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', marginLeft: EIXO, marginTop: 6 }}>
            {pontos.map((x, n) => (
              <Texto key={x.nome} variante="legenda" cor={n === i ? 'texto' : 'textoSuave'} centro numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ flex: 1, fontSize: 11.5 }}>
                {x.rotulo}
              </Texto>
            ))}
          </View>
        </View>
      </View>
      {(series.length > 1 || temPrevisto) && (
        <View aria-hidden>
          <Legenda series={series} temPrevisto={temPrevisto} />
        </View>
      )}
    </View>
  );
}

const FANTASMAS = [0.45, 0.7, 0.55, 0.85, 0.6, 0.75];
/** O lugar das colunas enquanto os dados chegam, com a mesma altura: a tela não pula quando elas aparecem. */
export function EsperaColunas({ series = 1 }: { series?: number }) {
  return (
    <View aria-hidden style={{ gap: espaco.md }}>
      <View style={{ height: 70, gap: 12 }}>
        <Bloco largura={92} altura={14} />
        <Bloco largura={124} altura={20} />
        <Bloco largura={64} altura={11} />
      </View>
      <View style={{ height: ALTURA + 32, paddingLeft: EIXO, paddingBottom: 24, flexDirection: 'row', alignItems: 'flex-end' }}>
        {FANTASMAS.map((f) => (
          <View key={f} style={{ flex: 1, alignItems: 'center', paddingHorizontal: 6 }}>
            <Bloco largura={22} altura={f * ALTURA} />
          </View>
        ))}
      </View>
      {series > 1 && (
        <View style={{ height: 18, justifyContent: 'center' }}>
          <Bloco largura={120} altura={11} />
        </View>
      )}
    </View>
  );
}

/** Da maior para a menor, com o valor escrito ao lado. `semParte`: quando as linhas não somam o total, a porcentagem enganaria. */
export function BarrasDeitadas({ linhas, formatar, semParte }: { semParte?: boolean; linhas: { nome: string; valor: number }[]; formatar: (n: number) => string }) {
  const { cores } = useTema();
  const estreia = useEstreia(`barras:${linhas.map((l) => l.nome).join()}`);
  const total = linhas.reduce((n, l) => n + l.valor, 0);
  // Com porcentagem, a barra cheia é o total; sem ela, é a maior linha.
  const cheia = Math.max(semParte ? Math.max(...linhas.map((l) => l.valor)) : total, 1);
  return (
    <View style={{ gap: espaco.md }}>
      {linhas.map((l, i) => (
        <View key={`${i}-${l.nome}`} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espaco.sm }}>
            <Texto variante="rotulo">{l.nome}</Texto>
            <Texto variante="destaque" style={{ marginLeft: 'auto', fontVariant: ['tabular-nums'] }}>
              {formatar(l.valor)}
              {!semParte && <Texto variante="legenda" cor="textoSuave">{`  ${Math.round((l.valor / Math.max(total, 1)) * 100)}%`}</Texto>}
            </Texto>
          </View>
          <View aria-hidden style={{ height: 8, borderRadius: raio.cheio, backgroundColor: cores.elevado }}>
            <Vista style={[{ width: `${Math.max(1.5, (l.valor / cheia) * 100)}%`, height: 8, borderRadius: raio.cheio, backgroundColor: cores.destaque }, estreia && ENCHER]} />
          </View>
        </View>
      ))}
    </View>
  );
}
