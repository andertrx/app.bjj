import { Check, ChevronRight, CircleAlert, CircleCheck, Clock, Info, type Icone as TipoIcone } from '@/ui/icones';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio, type Cores } from '@/tema/tokens';
import { Texto } from './Texto';
import { Toque } from './Toque';

export function Cartao({ children, style, semPreenchimento }: { children: ReactNode; style?: StyleProp<ViewStyle>; semPreenchimento?: boolean }) {
  const { cores } = useTema();
  return (
    <View
      style={[
        { backgroundColor: cores.superficie, borderRadius: raio.lg, borderWidth: 1, borderColor: cores.borda, overflow: 'hidden' },
        !semPreenchimento && { padding: espaco.lg, gap: espaco.md },
        style,
      ]}>
      {children}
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
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: raio.sm, backgroundColor: cores[fundo] }}>
      {Icone && <Icone size={14} color={cores[texto]} strokeWidth={2.4} />}
      <Texto variante="legenda" cor={texto} style={{ fontFamily: 'Archivo_500Medium' }}>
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

/** Iniciais do aluno, com a cor da faixa na base. */
export function Avatar({ nome, corFaixa, tamanho = 44 }: { nome: string; corFaixa?: string; tamanho?: number }) {
  const { cores } = useTema();
  return (
    <View aria-hidden style={{ width: tamanho, height: tamanho, borderRadius: raio.md, overflow: 'hidden', backgroundColor: cores.elevado, alignItems: 'center', justifyContent: 'center', paddingBottom: corFaixa ? 5 : 0 }}>
      <Texto variante="rotulo" maxFontSizeMultiplier={1.3}>
        {iniciais(nome)}
      </Texto>
      {corFaixa && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, backgroundColor: corFaixa, borderTopWidth: 1, borderColor: cores.bordaControle }} />}
    </View>
  );
}

type ItemProps = {
  /** Opção de uma escolha única: troca a seta pela marca. Use dentro de um radiogroup. */
  marcado?: boolean; titulo: string; detalhe?: string; inicio?: ReactNode; fim?: ReactNode; aoTocar?: () => void; ultimo?: boolean };
export function Item({ titulo, detalhe, inicio, fim, aoTocar, ultimo, marcado }: ItemProps) {
  const { cores } = useTema();
  const estilo: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: espaco.sm, minHeight: 68, paddingVertical: espaco.sm, paddingHorizontal: espaco.md, borderBottomWidth: ultimo ? 0 : 1, borderColor: cores.borda };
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

/** Número do painel. Sempre abre a lista por trás dele. */
export function Indicador({ titulo, valor, detalhe, tom, aoTocar }: { titulo: string; valor: string; detalhe?: string; tom?: 'alerta' | 'perigo' | 'sucesso'; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Toque
      onPress={aoTocar}
      aria-label={`${titulo}: ${valor}. ${detalhe ?? ''}`}
      accessibilityHint="Abre a lista"
      fundoSobre={cores.elevado}
      style={{ flexGrow: 1, flexBasis: valor.length > 8 ? 220 : 156, padding: espaco.md, gap: espaco.xxs, borderRadius: raio.lg, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco.xs }}>
        <Texto variante="rotulo" cor="textoSuave" style={{ flex: 1 }}>
          {titulo}
        </Texto>
        <ChevronRight size={18} color={cores.textoSuave} />
      </View>
      <Texto variante="numero" numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Texto>
      {detalhe && (
        <Texto variante="legenda" cor={tom ?? 'textoSuave'}>
          {detalhe}
        </Texto>
      )}
    </Toque>
  );
}

export function Progresso({ valor, rotulo }: { valor: number; rotulo: string }) {
  const { cores } = useTema();
  const v = Math.round(Math.max(0, Math.min(valor, 1)) * 100);
  return (
    <View role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} style={{ height: 8, borderRadius: 4, backgroundColor: cores.elevado, overflow: 'hidden' }}>
      <View style={{ width: `${v}%`, height: 8, borderRadius: 4, backgroundColor: cores.destaque }} />
    </View>
  );
}
