import { useId } from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { comPeca, type Esporte } from '@/dados/esportes';
import { useTema } from '@/tema/Tema';
import { Corda } from './Corda';

/** Desenho da faixa. Vem do cadastro da academia, nunca do código. */
export type DesenhoFaixa = {
  nome: string;
  cor: string;
  /** Listra ao longo do centro (faixas infantis mescladas). */
  corCentral?: string;
  /** Segunda cor em blocos alternados (coral). */
  corAlternada?: string;
  corPonteira: string;
  /** Detalhe nas bordas da ponteira. */
  corBordaPonteira?: string;
  corGrau: string;
  grausMaximo: number;
  /** Sem valor: jiu-jitsu. No judô a ponta vai até o fim, e no muay thai a graduação é uma corda. */
  esporte?: Esporte;
};

type Props = {
  desenho: DesenhoFaixa;
  graus: number;
  /** De 0 a 1: quanto falta para o próximo grau. Preenche o próximo grau na ponteira. */
  progresso?: number;
  altura?: number;
  /** Sem cantos, para encostar nas bordas do cartão. */
  sangrada?: boolean;
};

// O desenho é bem mais largo que qualquer tela e fica preso à direita: o recorte
// acontece no tecido, e a ponteira nunca deforma.
const L = 4000;
const A = 60;
const PONTA = 74;
const COSTURAS = [7, 14.5, 22, 30, 38, 45.5, 53];

export function descreverFaixa(d: Pick<DesenhoFaixa, 'nome' | 'grausMaximo' | 'esporte'>, graus: number): string {
  const peca = comPeca(d.esporte, 'Faixa');
  if (d.grausMaximo === 0) return `${peca} ${d.nome}`;
  const g = graus === 0 ? 'sem graus' : graus === 1 ? '1 grau' : `${graus} graus`;
  return `${peca} ${d.nome}, ${g}`;
}

/** O que a pessoa recebeu: a faixa, ou o grau nela. Sem grau, só o nome da faixa. */
export const nomeGraduacao = (d: Pick<DesenhoFaixa, 'nome' | 'grausMaximo' | 'esporte'>, graus: number) => (graus === 0 ? `${comPeca(d.esporte, 'Faixa')} ${d.nome}` : descreverFaixa(d, graus));

export function Faixa({ desenho: d, graus, progresso, altura = 44, sangrada }: Props) {
  const { cores } = useTema();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const conquistados = Math.max(0, Math.min(graus, d.grausMaximo));
  const parcial = progresso === undefined ? 0 : Math.max(0, Math.min(progresso, 1));

  if (d.esporte === 'muay_thai') return <Corda desenho={d} rotulo={descreverFaixa(d, conquistados)} altura={altura} />;

  const ponta = d.esporte === 'judo' ? 0 : PONTA;
  const passo = 23;
  const larguraPonteira = Math.max(132, d.grausMaximo * passo + 34);
  const x0 = L - ponta - larguraPonteira;
  const inicioGraus = x0 + (larguraPonteira - (d.grausMaximo * passo - 12)) / 2;

  return (
    <View
      role="img"
      aria-label={descreverFaixa(d, conquistados)}
      // A proporção limita a altura em telas estreitas, para o tecido sempre aparecer dos dois lados.
      style={{ width: '100%', aspectRatio: 5.2, maxHeight: altura, overflow: 'hidden', borderRadius: sangrada ? 0 : altura * 0.07 }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="xMaxYMid slice" aria-hidden>
        <Defs>
          <LinearGradient id={`luz${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.2" />
            <Stop offset="0.16" stopColor="#fff" stopOpacity="0.04" />
            <Stop offset="0.7" stopColor="#000" stopOpacity="0.04" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.3" />
          </LinearGradient>
          <ClipPath id={`corte${id}`}>
            <Rect x="0" y="0" width={L} height={A} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#corte${id})`}>
          <Rect width={L} height={A} fill={d.cor} />
          {d.corAlternada &&
            Array.from({ length: 24 }, (_, i) => (
              <Rect key={i} x={x0 - 80 - i * 160} width={80} height={A} fill={d.corAlternada} />
            ))}
          {d.corCentral && <Rect y={A * 0.36} width={L} height={A * 0.28} fill={d.corCentral} />}

          <Rect x={x0} width={larguraPonteira} height={A} fill={d.corPonteira} />
          {d.corBordaPonteira && (
            <>
              <Rect x={x0} width={9} height={A} fill={d.corBordaPonteira} />
              <Rect x={x0 + larguraPonteira - 9} width={9} height={A} fill={d.corBordaPonteira} />
            </>
          )}

          {Array.from({ length: d.grausMaximo }, (_, i) => {
            const x = inicioGraus + i * passo;
            if (i < conquistados) return <Rect key={i} testID="grau" x={x} width={12} height={A} fill={d.corGrau} />;
            if (i === conquistados && progresso !== undefined)
              return (
                <G key={i} testID="proximo-grau">
                  <Rect x={x} width={12} height={A} fill={d.corGrau} opacity={0.2} />
                  <Rect x={x} y={A * (1 - parcial)} width={12} height={A * parcial} fill={d.corGrau} opacity={0.62} />
                </G>
              );
            return null;
          })}

          {/* Costuras e volume do tecido */}
          {COSTURAS.map((y) => (
            <G key={y}>
              <Line x1="0" x2={L} y1={y} y2={y} stroke="#000" strokeOpacity={0.17} strokeWidth={1} />
              <Line x1="0" x2={L} y1={y + 1.1} y2={y + 1.1} stroke="#fff" strokeOpacity={0.11} strokeWidth={0.8} />
            </G>
          ))}
          <Rect width={L} height={A} fill={`url(#luz${id})`} />
          {/* Contorno: a faixa preta não some no tema escuro, nem a branca no claro */}
          <Line x1="0" x2={L} y1="0.75" y2="0.75" stroke={cores.bordaControle} strokeOpacity={0.75} strokeWidth={1.5} />
          <Line x1="0" x2={L} y1={A - 0.75} y2={A - 0.75} stroke={cores.bordaControle} strokeOpacity={0.75} strokeWidth={1.5} />
          <Line x1={L - 0.75} x2={L - 0.75} y1="0" y2={A} stroke={cores.bordaControle} strokeOpacity={0.75} strokeWidth={1.5} />
        </G>
      </Svg>
    </View>
  );
}
