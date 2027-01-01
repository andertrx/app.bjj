import { ajustarPara, misturar, textoSobre } from './contraste';

/** Espaçamentos em múltiplos de 4. */
export const espaco = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64 } as const;
export const raio = { sm: 6, md: 10, lg: 16, cheio: 999 } as const;
/** Menor área de toque permitida. */
export const TOQUE_MINIMO = 48;

export const fonte = {
  regular: 'Archivo_400Regular',
  media: 'Archivo_500Medium',
  forte: 'Archivo_600SemiBold',
  titulo: 'Archivo_700Bold',
} as const;

export const tipografia = {
  numeroGigante: { fontFamily: fonte.titulo, fontSize: 56, lineHeight: 60, letterSpacing: -2 },
  numero: { fontFamily: fonte.titulo, fontSize: 34, lineHeight: 40, letterSpacing: -1 },
  titulo: { fontFamily: fonte.titulo, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  subtitulo: { fontFamily: fonte.forte, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  destaque: { fontFamily: fonte.forte, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  corpo: { fontFamily: fonte.regular, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  rotulo: { fontFamily: fonte.media, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  legenda: { fontFamily: fonte.regular, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
} as const;
export type VarianteTexto = keyof typeof tipografia;

export const movimento = { toque: 120, estado: 180, entrada: 240, curva: [0.23, 1, 0.32, 1] } as const;

const escuro = {
  fundo: '#121416',
  superficie: '#1a1d20',
  elevado: '#24282c',
  borda: '#30353a',
  bordaControle: '#727c84',
  texto: '#f2f3f1',
  textoSuave: '#abb2b8',
  sucesso: '#62d08f',
  sucessoFundo: '#16301f',
  alerta: '#f0b84a',
  alertaFundo: '#352911',
  perigo: '#ff8f86',
  perigoFundo: '#3b1a18',
  perigoSolido: '#c93a31',
  info: '#86b8ff',
  infoFundo: '#182a42',
  sombra: '0 12px 32px rgba(0,0,0,0.45)',
  veu: 'rgba(5,6,7,0.68)',
};
type Base = typeof escuro;

const claro: Base = {
  fundo: '#f3f4f4',
  superficie: '#ffffff',
  elevado: '#e9ebec',
  borda: '#d7dbde',
  bordaControle: '#7b868e',
  texto: '#15181a',
  textoSuave: '#525c63',
  sucesso: '#136638',
  sucessoFundo: '#def3e6',
  alerta: '#7a4d00',
  alertaFundo: '#fbedcf',
  perigo: '#a8231b',
  perigoFundo: '#fce4e1',
  perigoSolido: '#b92d24',
  info: '#1a559e',
  infoFundo: '#e0ecfb',
  sombra: '0 10px 28px rgba(21,24,26,0.12)',
  veu: 'rgba(21,24,26,0.45)',
};

export type Cores = Base & {
  /** Preenchimento de botões e seleção. */
  destaque: string;
  /** Texto e ícone sobre `destaque`. */
  sobreDestaque: string;
  /** Destaque usado como texto ou ícone sobre as superfícies. */
  destaqueTexto: string;
  destaqueSuave: string;
};
export type NomeTema = 'claro' | 'escuro';

/** Cor usada enquanto a academia não escolhe a própria. */
export const DESTAQUE_PADRAO = '#22b196';

/**
 * Monta a paleta a partir da cor da academia. A cor é preservada sempre que possível;
 * só muda de tom quando ficaria ilegível no tema em uso.
 */
export function criarCores(tema: NomeTema, corAcademia: string): Cores {
  const base = tema === 'escuro' ? escuro : claro;
  const direcao = tema === 'escuro' ? 'claro' : 'escuro';
  const superficies = [base.fundo, base.superficie];
  const destaque = ajustarPara(corAcademia, superficies, 3, direcao);
  const destaqueSuave = misturar(base.superficie, destaque, tema === 'escuro' ? 0.16 : 0.1);
  return {
    ...base,
    destaque,
    sobreDestaque: textoSobre(destaque),
    destaqueTexto: ajustarPara(corAcademia, [...superficies, base.elevado, destaqueSuave], 4.5, direcao),
    destaqueSuave,
  };
}
