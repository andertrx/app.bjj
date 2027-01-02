import { curva } from './animado';

const daBase = { '0%': { transform: [{ scaleY: 0 }] }, '100%': { transform: [{ scaleY: 1 }] } };
const daEsquerda = { '0%': { transform: [{ scaleX: 0 }] }, '100%': { transform: [{ scaleX: 1 }] } };
const ritmo = { animationDuration: 500, animationTimingFunction: curva(0.23, 1, 0.32, 1), animationFillMode: 'both' } as const;

/** A coluna sobe da base do gráfico. */
export const SUBIR = { ...ritmo, animationName: daBase, transformOrigin: 'bottom' } as const;
/** A barra deitada enche a partir do começo. */
export const ENCHER = { ...ritmo, animationName: daEsquerda, transformOrigin: 'left' } as const;
