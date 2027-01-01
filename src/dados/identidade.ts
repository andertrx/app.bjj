import dados from './identidade.json';

/** Quem oferece o app. Preenchido em identidade.json; vazio até ser decidido. */
export const identidade: { app: string | null; empresa: string | null; documento: string | null; endereco: string | null; email: string | null } = dados;
