import { ajustarPara, contraste, misturar, textoSobre } from './contraste';

/** Espaçamentos em múltiplos de 4. */
export const espaco = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64 } as const;
export const raio = { sm: 8, md: 14, lg: 22, xl: 32, /** Botões: meia altura de uma linha, e continua bonito quando o texto quebra. */ controle: 24, cheio: 999 } as const;
/** Menor área de toque permitida. */
export const TOQUE_MINIMO = 48;

export const fonte = {
  regular: 'Inter_400Regular',
  media: 'Inter_500Medium',
  forte: 'Inter_600SemiBold',
  titulo: 'Inter_700Bold',
} as const;

export const tipografia = {
  numeroGigante: { fontFamily: fonte.forte, fontSize: 52, lineHeight: 58, letterSpacing: -2 },
  numero: { fontFamily: fonte.forte, fontSize: 30, lineHeight: 36, letterSpacing: -0.9 },
  tituloGrande: { fontFamily: fonte.media, fontSize: 42, lineHeight: 50, letterSpacing: -1.5 },
  titulo: { fontFamily: fonte.media, fontSize: 30, lineHeight: 36, letterSpacing: -0.9 },
  subtitulo: { fontFamily: fonte.forte, fontSize: 18, lineHeight: 24, letterSpacing: -0.35 },
  destaque: { fontFamily: fonte.media, fontSize: 15, lineHeight: 21, letterSpacing: -0.15 },
  corpo: { fontFamily: fonte.regular, fontSize: 15, lineHeight: 23, letterSpacing: -0.1 },
  rotulo: { fontFamily: fonte.media, fontSize: 14, lineHeight: 20, letterSpacing: -0.1 },
  legenda: { fontFamily: fonte.regular, fontSize: 13, lineHeight: 18, letterSpacing: -0.05 },
} as const;
export type VarianteTexto = keyof typeof tipografia;

export const movimento = { toque: 120, estado: 180, entrada: 240, curva: [0.23, 1, 0.32, 1] } as const;

const escuro = {
  /** Em volta do app, nas telas grandes. */
  moldura: '#050506',
  fundo: '#0f0f11',
  superficie: '#18181b',
  elevado: '#242428',
  borda: '#2a2a2f',
  bordaControle: '#74747d',
  /** Botão principal e item escolhido: o preto do claro, o branco do escuro. */
  solido: '#f4f4f5',
  sobreSolido: '#111113',
  texto: '#f4f4f5',
  textoSuave: '#a3a3ac',
  sucesso: '#56cf8c',
  sucessoFundo: '#16301f',
  alerta: '#f2bd4c',
  alertaFundo: '#352911',
  perigo: '#ff8f86',
  perigoFundo: '#3b1a18',
  perigoSolido: '#c93a31',
  info: '#8fb5ff',
  infoFundo: '#1b2842',
  sombra: '0 24px 60px -18px rgba(0,0,0,0.7)',
  veu: 'rgba(5,5,6,0.66)',
};
type Base = typeof escuro;

const claro: Base = {
  moldura: '#e6e6e6',
  fundo: '#f4f4f4',
  superficie: '#ffffff',
  elevado: '#f0f0f0',
  borda: '#ebebeb',
  bordaControle: '#858585',
  solido: '#181818',
  sobreSolido: '#ffffff',
  texto: '#141414',
  textoSuave: '#666666',
  sucesso: '#146c3a',
  sucessoFundo: '#e5f6eb',
  alerta: '#7d5200',
  alertaFundo: '#fdf1d2',
  perigo: '#b3262b',
  perigoFundo: '#fde9e9',
  perigoSolido: '#c02f34',
  info: '#2452b8',
  infoFundo: '#e8effe',
  sombra: '0 24px 60px -18px rgba(20,20,20,0.24)',
  veu: 'rgba(20,20,20,0.42)',
};

export type Cores = Base & {
  /** Preenchimento de botões e seleção. */
  destaque: string;
  /** Texto e ícone sobre `destaque`. */
  sobreDestaque: string;
  /** Destaque usado como texto ou ícone sobre as superfícies. */
  destaqueTexto: string;
  destaqueSuave: string;
  /** Cartão colorido: de um canto ao outro, com texto legível nos dois. */
  painelDe: string;
  painelAte: string;
  sobrePainel: string;
};
export type NomeTema = 'claro' | 'escuro';

/** Cor usada enquanto a academia não escolhe a própria. */
export const DESTAQUE_PADRAO = '#ef6537';

/**
 * Monta a paleta a partir da cor da academia. A cor é preservada sempre que possível;
 * só muda de tom quando ficaria ilegível no tema em uso.
 */
export function criarCores(tema: NomeTema, corAcademia: string): Cores {
  const base = tema === 'escuro' ? escuro : claro;
  const direcao = tema === 'escuro' ? 'claro' : 'escuro';
  const superficies = [base.fundo, base.superficie];
  const destaque = ajustarPara(corAcademia, superficies, 3, direcao);
  // Branco sobre a cor sempre que ela não precisar escurecer demais; senão, texto escuro.
  const branco = contraste('#ffffff', destaque) >= 2.6;
  const painelDe = branco ? ajustarPara(destaque, ['#ffffff'], 4.5, 'escuro') : misturar(destaque, '#ffffff', 0.3);
  const destaqueSuave = misturar(base.superficie, destaque, tema === 'escuro' ? 0.16 : 0.1);
  return {
    ...base,
    destaque,
    sobreDestaque: textoSobre(destaque),
    destaqueTexto: ajustarPara(corAcademia, [...superficies, base.elevado, destaqueSuave], 4.5, direcao),
    destaqueSuave,
    painelDe,
    painelAte: branco ? misturar(painelDe, '#000000', 0.1) : destaque,
    sobrePainel: branco ? '#ffffff' : textoSobre(destaque),
  };
}
