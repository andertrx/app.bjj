// O que as pessoas pedem pelo app. Quem decide se pode é o banco, com a sessão de quem chamou.
import { ambienteDa, asaas, contaDe, liberar, preparar, Recusa, sincronizar, type Conta } from '../_shared/asaas.ts';
import { banco, emGrupos, funcoes, funcoesPublicas, Recado, resumoDe } from '../_shared/banco.ts';

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'content-type': 'application/json' } });
const uuid = (v: unknown) => {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw new Recado('Pedido inválido.');
  return v;
};

const eventos = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_UPDATED', 'PAYMENT_OVERDUE', 'PAYMENT_DELETED', 'PAYMENT_RESTORED', 'PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED', 'PAYMENT_REFUND_IN_PROGRESS', 'PAYMENT_REFUND_DENIED', 'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE', 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL', 'ACCESS_TOKEN_DISABLED', 'ACCESS_TOKEN_EXPIRED'];

async function ligar(academia: string, usuario: string, sessao: string, chaveCrua: unknown) {
  const demonstracao = await banco<boolean>('autorizar_conexao', { p_academia: academia }, sessao);
  const chave = typeof chaveCrua === 'string' ? chaveCrua.trim() : '';
  const ambiente = ambienteDa(chave);
  if (!ambiente) throw new Recado('Essa não parece ser uma chave do Asaas. Ela começa com $aact_.');
  if (demonstracao && ambiente === 'producao') throw new Recado('A academia de demonstração só usa o ambiente de teste.');
  const c = { ambiente, chave };
  const [situacao, dados] = await Promise.all([asaas<{ id: string; general: string }>(c, 'GET', '/myAccount/status/'), asaas<{ name?: string; companyName?: string; email: string }>(c, 'GET', '/myAccount/commercialInfo/')]).catch((e) => {
    throw e instanceof Recusa && e.status === 401 ? new Recado('O Asaas não aceitou a chave. Confira se copiou inteira e se ela está ativa.') : e;
  });
  const url = `${funcoesPublicas}/asaas-aviso?a=${academia}`;
  const antigos = await asaas<{ data: { id: string; url: string }[] }>(c, 'GET', '/webhooks?limit=100');
  for (const w of antigos.data.filter((x) => x.url === url)) await asaas(c, 'DELETE', `/webhooks/${w.id}`);
  const codigo = [...crypto.getRandomValues(new Uint8Array(32))].map((n) => n.toString(16).padStart(2, '0')).join('');
  const aviso = await asaas<{ id: string }>(c, 'POST', '/webhooks', { name: 'App da academia', url, email: dados.email, enabled: true, interrupted: false, apiVersion: 3, authToken: codigo, sendType: 'NON_SEQUENTIALLY', events: eventos });
  try {
    await banco('servidor_ligar', { p_academia: academia, p_usuario: usuario, p: { ambiente, externa: situacao.id, titular: dados.companyName || dados.name || null, aprovada: situacao.general === 'APPROVED', chave, aviso_hash: await resumoDe(codigo), aviso_externo: aviso.id, funcoes } });
  } catch (e) {
    await asaas(c, 'DELETE', `/webhooks/${aviso.id}`).catch(() => null);
    throw e;
  }
  return { ok: true };
}

/** Antes de desligar, encerra o que está aberto: depois disso, um pagamento feito não chegaria mais aqui. */
async function desligar(academia: string, usuario: string, sessao: string, semAvisar: boolean) {
  await banco('autorizar_conexao', { p_academia: academia }, sessao);
  const conta = await contaDe(academia);
  if (!semAvisar) {
    try {
      const { total, lista } = await banco<{ total: number; lista: string[] }>('servidor_abertas', { p_conta: conta.id });
      await emGrupos(lista, (id) => liberar(conta, id));
      if (total > lista.length) return { resta: total - lista.length };
      if (conta.aviso_externo) await asaas(conta, 'DELETE', `/webhooks/${conta.aviso_externo}`).catch((e) => (e instanceof Recusa && e.status === 404 ? null : Promise.reject(e)));
    } catch (e) {
      if (e instanceof Recusa && e.status === 401) return { chave_recusada: true };
      throw e;
    }
  }
  await banco('servidor_desligar', { p_academia: academia, p_usuario: usuario });
  return { ok: true };
}

async function estornar(conta: Conta, cobranca: string, usuario: string, valor: unknown, motivo: unknown) {
  const x = await banco<{ id: string; externo: string }>('servidor_estorno', { p_cobranca: cobranca, p_usuario: usuario, p_valor: Number.isInteger(valor) ? valor : null, p_motivo: String(motivo ?? '') });
  try {
    await asaas(conta, 'POST', `/payments/${x.externo}/refund`, { value: (valor as number) / 100 });
  } catch (e) {
    if (e instanceof Recusa) {
      await banco('servidor_desistir_estorno', { p_id: x.id });
      throw new Recado(`O Asaas não aceitou a devolução: ${e.message}`);
    }
    return { andamento: true }; // sem resposta: a conferência descobre o que aconteceu
  }
  const r = await sincronizar(conta, await asaas(conta, 'GET', `/payments/${x.externo}`));
  return r === 'estorno' ? { ok: true } : { andamento: true };
}

async function atender(p: Record<string, unknown>, sessao: string) {
  const quem = () => (JSON.parse(atob(sessao.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string }).sub; // só depois que o banco aceitou a sessão
  if (p.acao === 'ligar' || p.acao === 'desligar') {
    const academia = uuid(p.academia);
    await banco('autorizar_conexao', { p_academia: academia }, sessao);
    return p.acao === 'ligar' ? ligar(academia, quem(), sessao, p.chave) : desligar(academia, quem(), sessao, p.sem_avisar === true);
  }
  if (p.acao !== 'pagar' && p.acao !== 'liberar' && p.acao !== 'estornar') throw new Recado('Pedido inválido.');
  const cobranca = uuid(p.cobranca);
  const conta = await contaDe(await banco<string>('autorizar_online', { p_cobranca: cobranca, p_acao: p.acao }, sessao));
  if (p.acao === 'pagar') return { paga: (await preparar(conta, cobranca)).paga };
  if (p.acao === 'liberar') return { paga: (await liberar(conta, cobranca)) === 'paga' };
  return estornar(conta, cobranca, quem(), p.valor, p.motivo);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const sessao = req.headers.get('authorization')?.replace(/^Bearer /i, '');
  if (!sessao) return responder({ erro: 'Entre de novo para continuar.' }, 401);
  try {
    return responder(await atender((await req.json()) as Record<string, unknown>, sessao));
  } catch (e) {
    if (e instanceof Recado) return responder(e.message === 'FALTA_CPF' ? { falta_cpf: true } : { erro: e.message });
    if (e instanceof Recusa) return responder({ erro: e.status === 401 ? 'O Asaas não aceitou a chave da academia. Avise quem administra.' : `O Asaas não aceitou: ${e.message}` });
    console.error(e instanceof Error ? e.message : 'falha');
    return responder({ erro: 'O Asaas não respondeu. Tente de novo em instantes.' });
  }
});
