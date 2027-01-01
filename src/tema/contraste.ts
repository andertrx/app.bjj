/** Contas de cor e contraste (WCAG 2.2). Sem dependência de React, para testar isoladamente. */

type Rgb = [number, number, number];

export const COR_VALIDA = /^#[0-9a-f]{6}$/i;

export function paraRgb(hex: string): Rgb {
  if (!COR_VALIDA.test(hex)) throw new Error(`Cor inválida: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function paraHex(rgb: Rgb): string {
  return '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
}

function luminancia(hex: string): number {
  const [r, g, b] = paraRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Mistura `quanto` (0 a 1) de `b` em `a`. */
export function misturar(a: string, b: string, quanto: number): string {
  const [x, y] = [paraRgb(a), paraRgb(b)];
  return paraHex(x.map((c, i) => c + (y[i] - c) * quanto) as Rgb);
}

/** Clareia ou escurece `cor`, o mínimo possível, até contrastar com todos os `fundos`. */
export function ajustarPara(cor: string, fundos: string[], minimo: number, direcao: 'claro' | 'escuro'): string {
  const alvo = direcao === 'claro' ? '#ffffff' : '#000000';
  for (let passo = 0; passo <= 50; passo++) {
    const tentativa = misturar(cor, alvo, passo / 50);
    if (fundos.every((f) => contraste(tentativa, f) >= minimo)) return tentativa;
  }
  return alvo;
}

/** Texto legível sobre a cor: grafite, branco ou, nos tons médios, preto puro. */
export function textoSobre(cor: string): string {
  return ['#0d0f10', '#ffffff'].find((t) => contraste(cor, t) >= 4.5) ?? '#000000';
}
