import { Check, ChevronRight, CircleAlert, CircleCheck, Clock, Info, type Icone as TipoIcone } from '@/ui/icones';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useFormato, useTema } from '@/tema/Tema';
import { espaco, fonte, raio, type Cores } from '@/tema/tokens';
import { Contado } from './Contado';
import { ENCHER } from './crescer';
import { Degrade } from './Degrade';
import { useEstreia } from './estreia';
import { Riscado } from './Riscado';
import { Superficie, useDentroDoCartao } from './superficie';
import { Texto } from './Texto';
import { Toque } from './Toque';
import { Vista } from './animado';

export function Cartao({ children, style, semPreenchimento }: { children: ReactNode; style?: StyleProp<ViewStyle>; semPreenchimento?: boolean }) {
  const { cores } = useTema();
  const celular = useFormato() === 'celular';
  return (
    <View style={[{ backgroundColor: cores.superficie, borderRadius: raio.lg, overflow: 'hidden' }, !semPreenchimento && { padding: celular ? 20 : espaco.lg, gap: espaco.md }, style]}>
      <Superficie value>{children}</Superficie>
    </View>
  );
}

export type Tom = 'neutro' | 'sucesso' | 'alerta' | 'perigo' | 'info';
const tons: Record<Tom, { texto: keyof Cores; fundo: keyof Cores; icone?: TipoIcone }> = {
  neutro: { texto: 'texto', fundo: 'elevado' },
  sucesso: { texto: 'sucesso', fundo: 'sucessoFundo', icone: CircleCheck },
  alerta: { texto: 'alerta', fundo: 'alertaFundo', icone: Clock },
  perigo: { texto: 'perigo', fundo: 'perigoFundo', icone: CircleAlert },
  info: { texto: 'info', fundo: 'infoFundo', icone: Info },
};

/** Situação. Sempre com ícone e texto: a cor nunca é a única pista. */
export function Selo({ titulo, tom = 'neutro', icone }: { titulo: string; tom?: Tom; icone?: TipoIcone }) {
  const { cores } = useTema();
  const { texto, fundo, icone: iconeDoTom } = tons[tom];
  const Icone = icone ?? iconeDoTom;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: raio.cheio, backgroundColor: cores[fundo] }}>
      {Icone && <Icone size={14} color={cores[texto]} strokeWidth={2.4} />}
      <Texto variante="legenda" cor={texto} style={{ fontFamily: fonte.media }}>
        {titulo}
      </Texto>
    </View>
  );
}

export function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return '?';
  const letra = (s: string) => [...s][0];
  return (letra(p[0]) + (p.length > 1 ? letra(p[p.length - 1]) : '')).toLocaleUpperCase('pt-BR');
}

/** Anel com a cor da faixa em volta da foto ou das iniciais. */
export function Anel({ cor, tamanho, children }: { cor?: string; tamanho: number; children: (interno: number) => ReactNode }) {
  const { cores } = useTema();
  if (!cor) return children(tamanho);
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', backgroundColor: cor, borderWidth: 1, borderColor: cores.bordaControle }}>{children(tamanho - 8)}</View>
  );
}

/** Iniciais da pessoa. Com a faixa, ganha o anel da cor dela. */
export function Avatar({ nome, corFaixa, tamanho = 44 }: { nome: string; corFaixa?: string; tamanho?: number }) {
  const { cores } = useTema();
  return (
    <View aria-hidden>
      <Anel cor={corFaixa} tamanho={tamanho}>
        {(t) => (
          <View style={{ width: t, height: t, borderRadius: raio.cheio, backgroundColor: cores.elevado, alignItems: 'center', justifyContent: 'center' }}>
            <Texto variante="rotulo" maxFontSizeMultiplier={1.3} style={t < 40 && { fontSize: 13 }}>
              {iniciais(nome)}
            </Texto>
          </View>
        )}
      </Anel>
    </View>
  );
}

type ItemProps = {
  /** Opção de uma escolha única: troca a seta pela marca. Use dentro de um radiogroup. */
  marcado?: boolean; titulo: string; detalhe?: string; inicio?: ReactNode; fim?: ReactNode; /** Embaixo do texto: para selos, quando a linha é estreita. */ abaixo?: ReactNode; aoTocar?: () => void; ultimo?: boolean };
export function Item({ titulo, detalhe, inicio, fim, abaixo, aoTocar, ultimo, marcado }: ItemProps) {
  const { cores } = useTema();
  const estilo: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: espaco.sm, minHeight: 68, paddingVertical: espaco.sm, paddingHorizontal: 20, borderBottomWidth: ultimo ? 0 : 1, borderColor: cores.borda };
  // Só corta quando o toque abre o conteúdo inteiro.
  const linhas = aoTocar ? 2 : undefined;
  const conteudo = (
    <>
      {inicio}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto variante="destaque" numberOfLines={linhas}>
          {titulo}
        </Texto>
        {detalhe && (
          <Texto variante="legenda" cor="textoSuave" numberOfLines={linhas}>
            {detalhe}
          </Texto>
        )}
        {abaixo && <View style={{ marginTop: 6 }}>{abaixo}</View>}
      </View>
      {fim && <View style={{ justifyContent: 'center' }}>{fim}</View>}
      {aoTocar && marcado === undefined && <ChevronRight size={20} color={cores.textoSuave} />}
      {marcado !== undefined && <View style={{ width: 22 }}>{marcado && <Check size={22} color={cores.destaqueTexto} />}</View>}
    </>
  );
  return aoTocar ? (
    <Toque onPress={aoTocar} role={marcado === undefined ? 'button' : 'radio'} aria-checked={marcado} fundoSobre={cores.elevado} style={estilo}>
      {conteudo}
    </Toque>
  ) : (
    <View style={estilo}>{conteudo}</View>
  );
}

type IndicadorProps = {
  titulo: string;
  valor: string;
  detalhe?: string;
  tom?: 'alerta' | 'perigo' | 'sucesso';
  icone?: TipoIcone;
  /** O número mais importante da tela: ganha a cor da academia. Um por tela. */
  principal?: boolean;
  /** Conta até o valor na primeira vez. Só nos painéis: Início, Financeiro e Central. */
  contar?: boolean;
  aoTocar: () => void;
};

/** Número do painel. Sempre abre a lista por trás dele. */
export function Indicador({ titulo, valor, detalhe, tom, icone: Icone = ChevronRight, principal, contar, aoTocar }: IndicadorProps) {
  const { cores } = useTema();
  const dentro = useDentroDoCartao();
  const sobre = principal ? cores.sobrePainel : undefined;
  return (
    <Toque
      onPress={aoTocar}
      aria-label={`${titulo}: ${valor}. ${detalhe ?? ''}`}
      accessibilityHint="Abre a lista"
      fundoSobre={principal ? undefined : cores.borda}
      style={{ flexGrow: 1, flexBasis: valor.length > 8 ? 190 : 140, minHeight: 140, padding: 18, gap: espaco.sm, justifyContent: 'space-between', borderRadius: raio.lg, overflow: 'hidden', backgroundColor: principal ? cores.painelAte : dentro ? cores.elevado : cores.superficie }}>
      {principal && <Degrade de={cores.painelDe} ate={cores.painelAte} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco.xs }}>
        <Texto variante="rotulo" cor="textoSuave" style={[{ flex: 1, paddingTop: 6 }, sobre ? { color: sobre } : null]}>
          {titulo}
        </Texto>
        <View aria-hidden style={{ width: 34, height: 34, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', backgroundColor: principal ? cores.painelAte : dentro ? cores.superficie : cores.elevado }}>
          <Icone size={17} color={sobre ?? cores.texto} strokeWidth={1.9} />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        {contar ? (
          <Contado chave={titulo} valor={valor} variante="numero" numberOfLines={1} adjustsFontSizeToFit style={sobre ? { color: sobre } : null} />
        ) : (
          <Texto variante="numero" numberOfLines={1} adjustsFontSizeToFit style={sobre ? { color: sobre } : null}>
            {valor}
          </Texto>
        )}
        {detalhe ? (
          <View style={tom && !principal ? { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: raio.sm, backgroundColor: cores[`${tom}Fundo`] } : null}>
            <Texto variante="legenda" cor={tom ?? 'textoSuave'} style={sobre ? { color: sobre } : null}>
              {detalhe}
            </Texto>
          </View>
        ) : null}
      </View>
    </Toque>
  );
}

/** Quanto já foi, na cor da academia; o que falta fica riscado. */
export function Progresso({ valor, rotulo, crescer }: { valor: number; rotulo: string; /** Enche da esquerda na primeira vez. Só nos painéis. */ crescer?: boolean }) {
  const { cores } = useTema();
  const estreia = useEstreia(`progresso:${rotulo}`) && crescer;
  const v = Math.round(Math.max(0, Math.min(valor, 1)) * 100);
  return (
    <View role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} style={{ height: 12, borderRadius: 6, overflow: 'hidden' }}>
      <Riscado cor={cores.bordaControle} />
      <Vista style={[{ width: `${v}%`, height: 12, borderRadius: 6, backgroundColor: cores.destaque }, estreia && ENCHER]} />
    </View>
  );
}
