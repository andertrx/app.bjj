// Fala com o banco. Como servidor, só alcança as funções servidor_*; com a sessão da pessoa, valem as permissões dela.
const url = Deno.env.get('SUPABASE_URL')!;
const servidor = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const publica = Deno.env.get('SUPABASE_ANON_KEY')!;

/** Endereço das funções. Em teste, a variável troca o endereço que o Asaas simulado alcança. */
export const funcoes = `${url}/functions/v1`;
export const funcoesPublicas = Deno.env.get('FUNCOES_URL') ?? funcoes;

/** Recado para a pessoa ler na tela. */
export class Recado extends Error {}

export async function banco<T = unknown>(funcao: string, corpo: Record<string, unknown>, sessao?: string): Promise<T> {
  const r = await fetch(`${url}/rest/v1/rpc/${funcao}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: sessao ? publica : servidor, authorization: `Bearer ${sessao ?? servidor}` },
    body: JSON.stringify(corpo),
  });
  const texto = await r.text();
  if (r.ok) return (texto ? JSON.parse(texto) : null) as T;
  const e = (() => {
    try {
      return JSON.parse(texto) as { code?: string; message?: string };
    } catch {
      return {};
    }
  })();
  if (e.code === 'P0001' && e.message) throw new Recado(e.message);
  if (r.status === 401 || r.status === 403) throw new Recado('Você não tem permissão para fazer isso.');
  throw new Error(`banco ${funcao}: ${r.status} ${e.code ?? ''}`);
}

export async function resumoDe(texto: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

/** Executa em pequenos grupos, para não passar do limite de chamadas do Asaas. */
export async function emGrupos<T>(lista: T[], fazer: (x: T) => Promise<unknown>, juntos = 5): Promise<void> {
  const fila = [...lista];
  await Promise.all(
    Array.from({ length: juntos }, async () => {
      for (let x = fila.shift(); x !== undefined; x = fila.shift()) await fazer(x);
    }),
  );
}
