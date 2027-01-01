// Recebe os avisos do Asaas. O aviso só diz "olhe esta cobrança": o valor e a situação vêm de uma consulta nossa ao Asaas.
import { asaas, contaDe, Recusa, sincronizar, type Pagamento } from '../_shared/asaas.ts';
import { banco, resumoDe } from '../_shared/banco.ts';

const fim = (status: number) => new Response(null, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fim(405);
  const academia = new URL(req.url).searchParams.get('a') ?? '';
  const codigo = req.headers.get('asaas-access-token') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(academia) || codigo.length < 32) return fim(401);
  try {
    if (!(await banco<boolean>('servidor_aviso', { p_academia: academia, p_hash: await resumoDe(codigo) }))) return fim(401);
    const aviso = (await req.json().catch(() => null)) as { id?: string; event?: string; payment?: Pagamento } | null;
    if (!aviso?.id || !aviso.event) return fim(400);
    const conta = await contaDe(academia);
    try {
      if (aviso.event.startsWith('ACCESS_TOKEN_')) {
        await asaas(conta, 'GET', '/myAccount/status/'); // a conta pode ter outras chaves: só importa se foi a nossa
        return fim(200);
      }
      if (!aviso.payment?.id || (await banco<boolean>('servidor_repetido', { p_conta: conta.id, p_evento: aviso.id }))) return fim(200);
      // Cobrança que a academia fez direto no Asaas não tem a nossa referência: fica só anotado que o aviso chegou.
      const nossa = /^[0-9a-f-]{36}$/i.test(aviso.payment.externalReference ?? '');
      const p = !nossa
        ? { id: aviso.payment.id }
        : await asaas(conta, 'GET', `/payments/${encodeURIComponent(aviso.payment.id)}`).catch((e) => {
            if (e instanceof Recusa && e.status === 404) return { id: aviso.payment!.id, deleted: aviso.event === 'PAYMENT_DELETED' };
            throw e;
          });
      await sincronizar(conta, p, aviso.id, aviso.event);
      return fim(200);
    } catch (e) {
      if (e instanceof Recusa && e.status === 401) await banco('servidor_pendencia', { p_academia: academia, p_tipo: 'chave_recusada', p_aberta: true });
      throw e;
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'falha');
    return fim(500); // o Asaas envia de novo
  }
});
