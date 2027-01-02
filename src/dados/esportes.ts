export type Esporte = 'jiu_jitsu' | 'judo' | 'muay_thai';
export type Sistema = 'cbmtt' | 'cbmt';

export const nomeEsporte: Record<Esporte, string> = { jiu_jitsu: 'Jiu-jitsu', judo: 'Judô', muay_thai: 'Muay thai' };
export const nomeSistema: Record<Sistema, string> = { cbmtt: 'CBMTT, com khans', cbmt: 'CBMT, com pontas' };
/** O que vem pronto. Aparece antes de criar a academia, para a pessoa reconhecer a própria graduação. */
export const resumoEsporte: Record<Esporte, string> = {
  jiu_jitsu: 'Faixas de adulto e infantil, com graus.',
  judo: 'Faixas da CBJ, da branca ao 10º dan, para quem começou criança e para quem começou adulto.',
  muay_thai: 'Cordas de braço (prajied). Escolha a escala que a sua academia segue.',
};
export const resumoSistema: Record<Sistema, string> = {
  cbmtt: '16 khans: branca, amarela, verde, azul, marrom, vermelha, preta, prata e ouro, com tempo mínimo em cada um.',
  cbmt: '11 cordas: branca, vermelha, azul-clara, azul-escura e preta, com a ponta na cor seguinte. Você define os tempos.',
};

/** No muay thai a graduação é uma corda. As duas palavras são femininas, então a frase continua certa. */
export const comPeca = (esporte: Esporte | undefined, frase: string) => (esporte === 'muay_thai' ? frase.replace(/faixa/g, 'corda').replace(/Faixa/g, 'Corda') : frase);
