// Serviços de e-mail e de notificação de mentira, só para os testes automáticos. Nada sai para a internet.
// Seguem o formato do Resend (/emails) e do Expo (/push/send e /push/getReceipts).
const http = require('http');
const { randomUUID } = require('crypto');

const CHAVE = 'chave-de-teste';
const porta = Number(process.env.PORTA_ENVIO ?? 4801);
const e = { emails: [], pushes: [], recibos: {}, falhar: null, chamadas: 0 };
const fim = (r, status, corpo) => {
  r.writeHead(status, { 'content-type': 'application/json' });
  r.end(JSON.stringify(corpo));
};

async function responder(req, r) {
  let t = '';
  for await (const x of req) t += x;
  const d = t ? JSON.parse(t) : {};
  const u = req.url;
  if (u === '/teste/limpar') return fim(r, 200, Object.assign(e, { emails: [], pushes: [], recibos: {}, falhar: null, chamadas: 0 }));
  if (u === '/teste/falhar') return fim(r, 200, { falhar: (e.falhar = d.status ?? null) });
  if (u === '/teste/recibo') return fim(r, 200, (e.recibos[d.id] = d.recibo));
  if (u === '/teste/ver') return fim(r, 200, e);
  e.chamadas += 1;
  if (e.falhar) return e.falhar === 'cair' ? req.socket.destroy() : fim(r, e.falhar, { message: 'falha simulada' });
  if (u === '/emails') {
    if (req.headers.authorization !== `Bearer ${CHAVE}`) return fim(r, 401, { message: 'chave' });
    if (!/^[^@\s]+@[^@\s]+$/.test(d.to?.[0] ?? '')) return fim(r, 422, { message: 'destino' });
    const codigo = req.headers['idempotency-key'];
    const antes = e.emails.find((x) => x.codigo === codigo);
    if (!antes) e.emails.push({ id: randomUUID(), codigo, ...d });
    return fim(r, 200, { id: (antes ?? e.emails.at(-1)).id });
  }
  if (u === '/push/send') {
    return fim(r, 200, {
      data: d.map((m) => {
        if (m.to.includes('sumiu')) return { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } };
        e.pushes.push({ id: randomUUID(), ...m });
        return { status: 'ok', id: e.pushes.at(-1).id };
      }),
    });
  }
  if (u === '/push/getReceipts') return fim(r, 200, { data: Object.fromEntries(d.ids.map((i) => [i, e.recibos[i] ?? { status: 'ok' }])) });
  return fim(r, 404, {});
}

module.exports = { CHAVE, porta };
if (require.main === module) http.createServer((q, r) => responder(q, r).catch(() => fim(r, 500, {}))).listen(porta, '0.0.0.0', () => console.log(`envio simulado em ${porta}`));
