/** Notificações no celular. No navegador não existem: a versão do aparelho fica em push.native.ts. */
export type SituacaoPush = 'navegador' | 'indisponivel' | 'desligado' | 'negado' | 'ligado';
export const situacaoPush = async (): Promise<SituacaoPush> => 'navegador';
/** Pede permissão e guarda este aparelho. Devolve como ficou. */
export const ligarPush = async (): Promise<SituacaoPush> => 'navegador';
export const desligarPush = async (): Promise<void> => undefined;
/** O código do aparelho pode mudar sozinho: confere ao abrir o app. */
export const renovarPush = async (): Promise<void> => undefined;
export const codigoDoAparelho = async (): Promise<string | null> => null;
/** Abre a tela da notificação tocada. */
export function useToqueEmNotificacao(_pronto: boolean, _abrir: (caminho: string) => void): void {}
