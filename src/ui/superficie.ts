import { createContext, use } from 'react';

/** Diz às peças se elas estão sobre um cartão ou direto no fundo da tela, para nunca ficarem da mesma cor que ele. */
export const Superficie = createContext(false);
export const useDentroDoCartao = () => use(Superficie);
