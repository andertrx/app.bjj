// Asaas de mentira, só para os testes automáticos. Segue docs.asaas.com no que usamos: respostas, recusas e avisos.
// Nunca é usado pelo app publicado: lá, as funções falam com o Asaas de verdade.
const http = require('http');
const { randomUUID } = require('crypto');

const CHAVE = '$aact_hmlg_simulado_0123456789';
const OUTRA = '$aact_hmlg_outraconta_0123456789'; // segunda conta, para testar a separação entre academias
const contas = { [CHAVE]: 'conta-simulada-1', [OUTRA]: 'conta-simulada-2' };
const e = { pagamentos: new Map(), clientes: new Map(), avisos: new Map(), chamadas: [], recusaCartao: false, demora: null, recusaChave: false };

const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const erro = (r, status, code, description) => fim(r, status, { errors: [{ code, description }] });
const fim = (r, status, corpo) => {
  r.writeHead(status, { 'content-type': 'application/json' });
  r.end(JSON.stringify(corpo));
};
const publico = ({ conta, ...p }) => p;

/** Envia o aviso como o Asaas: id único, código no cabeçalho. Devolve a situação HTTP de cada entrega. */
async function avisar(p, evento, id = `evt_${randomUUID()}`, codigo) {
  const r = [];
  for (const w of e.avisos.values()) {
    if (w.conta !== p.conta || !w.enabled || w.interrupted) continue;
    const x = await fetch(w.url, { method: 'POST', headers: { 'content-type': 'application/json', 'asaas-access-token': codigo ?? w.authToken }, body: JSON.stringify({ id, event: evento, payment: publico(p) }) });
    r.push(x.status);
  }
  return { id, respostas: r };
}

function pagar(p, forma, valor) {
  const cartao = forma === 'CREDIT_CARD';
  p.status = cartao ? 'CONFIRMED' : 'RECEIVED';
  if (forma !== 'BOLETO') p.billingType = forma;
  if (forma === 'PIX') p.pixTransaction = randomUUID();
  if (valor) p.value = valor;
  p.netValue = Math.round((p.value - (cartao ? 0.49 + p.value * 0.0299 : 1.99)) * 100) / 100;
  p.clientPaymentDate = p.confirmedDate = hoje();
  if (cartao) p.creditCard = { creditCardNumber: '2220', creditCardBrand: 'VISA', creditCardToken: 'token-simulado-1' };
}

const pagina = (p) => `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><title>Asaas simulado</title><h1>Asaas simulado, só para testes</h1><p id="v">R$ ${p.value.toFixed(2)}</p><p id="s">${p.status}</p>
<button onclick="fetch('/teste/pagar',{method:'POST',body:JSON.stringify({id:'${p.id}',forma:'CREDIT_CARD'})}).then(()=>location.reload())">Pagar com cartão</button></html>`;

const servidor = http.createServer(async (req, res) => {
  let corpo = '';
  for await (const c of req) corpo += c;
  const d = corpo ? JSON.parse(corpo) : {};
  const u = new URL(req.url, 'http://x');
  const [, base, recurso, id, sub] = u.pathname.split('/');

  if (base === 'i') return e.pagamentos.has(recurso) ? (res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }), res.end(pagina(e.pagamentos.get(recurso)))) : fim(res, 404, {});
  if (base === 'teste') {
    const p = d.ref ? [...e.pagamentos.values()].reverse().find((x) => x.externalReference === d.ref) : e.pagamentos.get(d.id);
    if (recurso === 'pagar') {
      pagar(p, d.forma ?? 'PIX', d.valor);
      return fim(res, 200, d.calado ? {} : await avisar(p, d.forma === 'CREDIT_CARD' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_RECEIVED', d.evento));
    }
    if (recurso === 'aviso') return fim(res, 200, await avisar({ ...p, ...d.falso }, d.evento_tipo, d.evento, d.codigo));
    if (recurso === 'mudar') {
      Object.assign(p, d.campos);
      return fim(res, 200, d.evento_tipo ? await avisar(p, d.evento_tipo) : {});
    }
    if (recurso === 'ajustar') return (Object.assign(e, d), fim(res, 200, {}));
    if (recurso === 'parar') return (e.avisos.forEach((w) => (w.interrupted = true)), fim(res, 200, {}));
    if (recurso === 'limpar') return (e.pagamentos.clear(), e.clientes.clear(), e.avisos.clear(), Object.assign(e, { chamadas: [], recusaCartao: false, demora: null, recusaChave: false }), fim(res, 200, {}));
    return fim(res, 200, { pagamentos: [...e.pagamentos.values()], clientes: [...e.clientes.values()], avisos: [...e.avisos.values()].map(({ authToken, ...w }) => w), chamadas: e.chamadas });
  }

  e.chamadas.push(`${req.method} /${[recurso, id, sub].filter(Boolean).join('/')}`);
  const conta = contas[req.headers.access_token];
  if (!req.headers['user-agent']) return erro(res, 400, 'invalid_user_agent', 'Informe o User-Agent.');
  if (!conta || e.recusaChave) return erro(res, 401, 'invalid_access_token', 'A chave de API fornecida é inválida.');
  const rota = `${req.method} ${recurso}${id ? (sub ? `/:id/${sub}` : '/:id') : ''}`;

  if (recurso === 'myAccount') return id === 'status' ? fim(res, 200, { id: conta, general: 'APPROVED', commercialInfo: 'APPROVED' }) : fim(res, 200, { status: 'APPROVED', name: conta, companyName: conta === contas[CHAVE] ? 'Academia Horizonte LTDA' : 'Outra Academia LTDA', email: 'contato@exemplo.test' });
  if (recurso === 'webhooks') {
    if (rota === 'GET webhooks') return fim(res, 200, { data: [...e.avisos.values()].filter((w) => w.conta === conta) });
    if (rota === 'POST webhooks') {
      if (!d.url || !d.email || !(d.authToken?.length >= 32)) return erro(res, 400, 'invalid_object', 'Confira os dados do aviso.');
      const w = { id: randomUUID(), conta, ...d };
      e.avisos.set(w.id, w);
      return fim(res, 200, { ...w, authToken: undefined });
    }
    const w = e.avisos.get(id);
    if (!w || w.conta !== conta) return erro(res, 404, 'not_found', 'Aviso não encontrado.');
    if (req.method === 'DELETE') return (e.avisos.delete(id), fim(res, 200, { deleted: true, id }));
    if (req.method === 'PUT') Object.assign(w, d);
    return fim(res, 200, { ...w, authToken: undefined });
  }
  if (rota === 'POST customers') {
    if (!d.name || !/^\d{11}(\d{3})?$/.test(d.cpfCnpj ?? '')) return erro(res, 400, 'invalid_cpfCnpj', 'O CPF/CNPJ informado é inválido.');
    const c = { id: `cus_${String(e.clientes.size + 1).padStart(12, '0')}`, conta, ...d };
    e.clientes.set(c.id, c);
    return fim(res, 200, c);
  }
  if (rota === 'GET payments') return fim(res, 200, { data: [...e.pagamentos.values()].filter((p) => p.conta === conta && p.externalReference === u.searchParams.get('externalReference')).map(publico) });
  if (rota === 'POST payments') {
    if (e.clientes.get(d.customer)?.conta !== conta) return erro(res, 400, 'invalid_customer', 'Cliente inválido.');
    if (!(d.value >= 5)) return erro(res, 400, 'invalid_value', 'O valor mínimo é R$ 5,00.');
    if (!d.dueDate || d.dueDate < hoje()) return erro(res, 400, 'invalid_dueDate', 'Não é permitido data de vencimento inferior a hoje.');
    const pid = `pay_${randomUUID().slice(0, 16).replace('-', '')}`;
    const p = { object: 'payment', id: pid, conta, status: 'PENDING', deleted: false, netValue: null, ...d, invoiceUrl: `http://127.0.0.1:${porta}/i/${pid}`, bankSlipUrl: `http://127.0.0.1:${porta}/i/${pid}` };
    e.pagamentos.set(pid, p);
    if (e.demora === 'criar') return ((e.demora = null), req.socket.destroy()); // criou, mas a resposta se perdeu
    return fim(res, 200, publico(p));
  }
  const p = e.pagamentos.get(id);
  if (recurso !== 'payments' || !p || p.conta !== conta) return erro(res, 404, 'not_found', 'Cobrança não encontrada.');
  const aberta = ['PENDING', 'OVERDUE'].includes(p.status) && !p.deleted;
  if (rota === 'GET payments/:id') return fim(res, 200, publico(p));
  if (sub === 'pixQrCode') return fim(res, 200, { encodedImage: '', payload: `00020126simulado${p.id}5204000053039865802BR`, expirationDate: `${p.dueDate} 23:59:59` });
  if (sub === 'identificationField') return fim(res, 200, { identificationField: '46191110000000000000000000000000199990000015000', barCode: '0' });
  if (rota === 'PUT payments/:id') return aberta ? (Object.assign(p, d), fim(res, 200, publico(p))) : erro(res, 400, 'invalid_action', 'Esta cobrança não pode ser alterada.');
  if (rota === 'DELETE payments/:id') return aberta ? ((p.deleted = true), fim(res, 200, { deleted: true, id })) : erro(res, 400, 'invalid_action', 'Esta cobrança não pode ser removida.');
  if (sub === 'payWithCreditCard') {
    if (!aberta || d.creditCardToken !== 'token-simulado-1' || e.recusaCartao) return erro(res, 400, 'invalid_creditCard', 'Transação não autorizada. Verifique os dados do cartão de crédito e tente novamente.');
    pagar(p, 'CREDIT_CARD');
    fim(res, 200, publico(p));
    return void avisar(p, 'PAYMENT_CONFIRMED');
  }
  if (sub === 'refund') {
    const ja = (p.refunds ?? []).reduce((n, r) => n + r.value, 0);
    if (!['RECEIVED', 'CONFIRMED'].includes(p.status) || !(d.value > 0) || ja + d.value > p.value + 0.001) return erro(res, 400, 'invalid_action', 'Não há saldo para estornar esta cobrança.');
    p.refunds = [...(p.refunds ?? []), { value: d.value, status: e.demora === 'estorno' ? 'PENDING' : 'DONE', dateCreated: hoje() }];
    if (e.demora !== 'estorno' && ja + d.value >= p.value - 0.001) p.status = 'REFUNDED';
    return fim(res, 200, publico(p));
  }
  return erro(res, 404, 'not_found', 'Não simulado.');
});
const porta = Number(process.env.PORTA ?? 4800);
module.exports = { CHAVE, OUTRA, porta };
if (require.main === module) servidor.listen(porta, '0.0.0.0');
