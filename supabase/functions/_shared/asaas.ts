import { banco, Recado } from './banco.ts';

export type Conta = { id: string; academia: string; ambiente: 'teste' | 'producao'; externa: string; aviso_externo: string | null; chave: string };
export type Pagamento = {
  id: string;
  status?: string;
  value?: number;
  dueDate?: string;
  invoiceUrl?: string;
  bankSlipUrl?: string | null;
  externalReference?: string | null;
  deleted?: boolean;
};
type Reserva = {
  id: string;
  nova: boolean;
  situacao: 'criando' | 'aberta' | 'a_cancelar';
  externo: string | null;
  atual: boolean;
  valor: number;
  vencimento: string;
  descricao: string;
  pessoa: string;
  cliente: string | null;
  nome: string;
  cpf: string;
  cartao: string | null;
};

/** O Asaas respondeu que não. Diferente de queda de rede: aqui temos certeza de que nada foi feito. */
export class Recusa extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

const enderecos = { teste: Deno.env.get('ASAAS_URL_TESTE') ?? 'https://api-sandbox.asaas.com/v3', producao: 'https://api.asaas.com/v3' };
const pagas = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DUNNING_RECEIVED', 'REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL'];
export const paga = (p: Pagamento) => pagas.includes(p.status ?? '');

export const ambienteDa = (chave: string): Conta['ambiente'] | null => (chave.startsWith('$aact_hmlg_') ? 'teste' : chave.startsWith('$aact_prod_') ? 'producao' : null);

export async function asaas<T = Pagamento>(conta: Pick<Conta, 'ambiente' | 'chave'>, metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const r = await fetch(enderecos[conta.ambiente] + caminho, {
    method: metodo,
    headers: { access_token: conta.chave, 'content-type': 'application/json', 'user-agent': 'app-academias' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(20000),
  });
  const texto = await r.text();
  if (r.ok) return JSON.parse(texto) as T;
  if (r.status >= 500 || r.status === 429) throw new Error(`asaas ${metodo} ${caminho.split('?')[0]}: ${r.status}`);
  let mensagem = 'O Asaas recusou o pedido.';
  try {
    mensagem = (JSON.parse(texto) as { errors: { description: string }[] }).errors[0].description;
  } catch {
    /* fica a mensagem geral */
  }
  throw new Recusa(r.status, mensagem);
}

export const sincronizar = (conta: Conta, p: Pagamento, evento?: string, tipo?: string) => banco<string>('servidor_sincronizar', { p_conta: conta.id, p, p_evento: evento ?? null, p_tipo: tipo ?? null });

export async function contaDe(academia: string): Promise<Conta> {
  const c = await banco<Conta | null>('servidor_conta', { p_academia: academia });
  if (!c) throw new Recado('A academia ainda não recebe pelo app.');
  return c;
}

/** A criação não tem proteção contra repetição: se a resposta se perdeu, procuramos pela nossa referência antes de criar outra. */
async function procurar(conta: Conta, referencia: string): Promise<Pagamento | undefined> {
  const r = await asaas<{ data: Pagamento[] }>(conta, 'GET', `/payments?externalReference=${referencia}&limit=10`);
  return r.data.find((p) => p.externalReference === referencia && !p.deleted);
}

async function cancelarLa(conta: Conta, externo: string): Promise<'cancelada' | 'paga'> {
  try {
    await asaas(conta, 'DELETE', `/payments/${externo}`);
  } catch (e) {
    if (!(e instanceof Recusa)) throw e;
    const p = await asaas(conta, 'GET', `/payments/${externo}`).catch((x) => {
      if (x instanceof Recusa && x.status === 404) return { id: externo, deleted: true } as Pagamento;
      throw x;
    });
    await sincronizar(conta, p);
    if (paga(p)) return 'paga';
    if (!p.deleted) throw e;
    return 'cancelada';
  }
  await sincronizar(conta, { id: externo, deleted: true });
  return 'cancelada';
}

/** Tira do Asaas o pagamento aberto. Se a pessoa pagou nesse meio tempo, a baixa entra e avisamos. */
export async function liberar(conta: Conta, cobranca: string): Promise<'cancelada' | 'paga'> {
  const x = await banco<{ id: string; externo: string | null; situacao: string } | null>('servidor_online', { p_cobranca: cobranca });
  if (!x || x.situacao === 'cancelada') return 'cancelada';
  if (x.situacao === 'paga') return 'paga';
  const externo = x.externo ?? (await procurar(conta, x.id))?.id;
  if (externo) return cancelarLa(conta, externo);
  await banco('servidor_soltar', { p_id: x.id });
  return 'cancelada';
}

async function cliente(conta: Conta, r: Reserva): Promise<string> {
  if (r.cliente) return r.cliente;
  // Vai só o que o Asaas exige. Os avisos dele ficam desligados: quem fala com a família é a academia.
  const c = await asaas<{ id: string }>(conta, 'POST', '/customers', { name: r.nome, cpfCnpj: r.cpf, externalReference: r.pessoa, notificationDisabled: true });
  await banco('servidor_cliente', { p_conta: conta.id, p_pessoa: r.pessoa, p_externo: c.id });
  return c.id;
}

async function guardar(conta: Conta, id: string, p: Pagamento) {
  const talvez = <T>(x: Promise<T>) => x.catch(() => null); // sem chave Pix ou sem boleto na conta: sobra a página do Asaas
  const [pix, linha] = await Promise.all([talvez(asaas<{ payload: string }>(conta, 'GET', `/payments/${p.id}/pixQrCode`)), talvez(asaas<{ identificationField: string }>(conta, 'GET', `/payments/${p.id}/identificationField`))]);
  await banco('servidor_guardar', { p_id: id, p: { externo: p.id, valor: Math.round(p.value! * 100), vencimento: p.dueDate, link: p.invoiceUrl, boleto: p.bankSlipUrl ?? null, pix: pix?.payload ?? null, linha: linha?.identificationField ?? null } });
}

/** Deixa a cobrança pronta para pagar: cria no Asaas, atualiza valor e data, ou aproveita a que já existe. */
export async function preparar(conta: Conta, cobranca: string, tentativa = 0): Promise<{ paga: boolean; externo?: string; cartao?: string | null }> {
  const r = await banco<Reserva>('servidor_reservar', { p_cobranca: cobranca });
  if (r.atual) return { paga: false, externo: r.externo!, cartao: r.cartao };
  if (r.situacao === 'a_cancelar') {
    if ((await liberar(conta, cobranca)) === 'paga') return { paga: true };
    if (tentativa > 0) throw new Recado('Tente de novo em instantes.');
    return preparar(conta, cobranca, 1);
  }
  const dados = { billingType: 'UNDEFINED', value: r.valor / 100, dueDate: r.vencimento, description: r.descricao, externalReference: r.id };
  const p = r.externo ? await asaas(conta, 'GET', `/payments/${r.externo}`) : r.nova ? undefined : await procurar(conta, r.id);
  if (p?.deleted) {
    await sincronizar(conta, p);
    if (tentativa > 0) throw new Recado('Tente de novo em instantes.');
    return preparar(conta, cobranca, 1);
  }
  if (p && paga(p)) {
    await sincronizar(conta, p);
    return { paga: true };
  }
  let nova: Pagamento;
  if (p) nova = await asaas(conta, 'PUT', `/payments/${p.id}`, dados);
  else {
    try {
      nova = await asaas(conta, 'POST', '/payments', { ...dados, customer: await cliente(conta, r) });
    } catch (e) {
      // Recusa é certeza de que nada foi criado. Queda de rede não é: a reserva fica, e a próxima tentativa procura antes.
      if (e instanceof Recusa) await banco('servidor_soltar', { p_id: r.id });
      throw e;
    }
  }
  await guardar(conta, r.id, nova);
  return { paga: false, externo: nova.id, cartao: r.cartao };
}

/** Cobra no cartão que a pessoa autorizou. Recusa não cancela nada: a cobrança segue aberta para Pix ou boleto. */
export async function cobrarCartao(conta: Conta, cobranca: string): Promise<void> {
  const r = await preparar(conta, cobranca);
  if (r.paga || !r.externo || !r.cartao) return;
  try {
    await sincronizar(conta, await asaas(conta, 'POST', `/payments/${r.externo}/payWithCreditCard`, { creditCardToken: r.cartao }));
  } catch (e) {
    if (!(e instanceof Recusa) || e.status === 401) throw e; // sem resposta: a conferência descobre se passou
    const p = await asaas(conta, 'GET', `/payments/${r.externo}`);
    await sincronizar(conta, p);
    if (!paga(p)) await banco('servidor_cartao', { p_cobranca: cobranca, p_passou: false });
  }
}
