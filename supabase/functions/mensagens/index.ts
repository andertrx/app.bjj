// Chamada pelo agendador do banco: envia o que está na fila, por e-mail e por notificação no celular.
// Para trocar de fornecedor de e-mail, basta mudar `enviarEmail`.
import { banco, emGrupos } from '../_shared/banco.ts';

type Mensagem = { id: number; canal: 'email' | 'push'; para: string | null; academia: string; cor: string; caminho: string; titulo: string; texto: string };
type Resultado = { id: number; ok: boolean; externo?: string; erro?: string; definitivo?: boolean; esperar?: boolean; sumiu?: boolean };

const chaveEmail = Deno.env.get('EMAIL_CHAVE');
const remetente = Deno.env.get('EMAIL_REMETENTE'); // só o endereço, como avisos@exemplo.com.br
const site = Deno.env.get('SITE_URL')?.replace(/\/$/, '');
const chavePush = Deno.env.get('EXPO_CHAVE'); // opcional
const email = Deno.env.get('EMAIL_URL_TESTE') ?? 'https://api.resend.com';
const push = Deno.env.get('PUSH_URL_TESTE') ?? 'https://exp.host/--/api/v2/push';
const canais: Mensagem['canal'][] = chaveEmail && remetente && site ? ['email', 'push'] : ['push'];

const espera = () => AbortSignal.timeout(15_000);
const limpo = (t: string) => t.replace(/[\s"<>\\]+/g, ' ').trim();
const html = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function corpo(m: Mensagem) {
  const link = `${site}${m.caminho}`;
  const escolher = `${site}/notificacoes`;
  return {
    text: `${m.titulo}\n\n${m.texto}\n\nAbrir no app: ${link}\n\nVocê recebeu porque tem acesso à ${m.academia}. Escolha o que quer receber: ${escolher}`,
    html: `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:24px 16px;background:#f3f4f4;font-family:Arial,Helvetica,sans-serif;color:#16191b"><div style="max-width:520px;margin:0 auto;background:#ffffff;border-top:4px solid ${html(m.cor)};border-radius:8px;padding:24px"><p style="margin:0 0 16px;font-size:14px;color:#51585c">${html(m.academia)}</p><h1 style="margin:0 0 12px;font-size:20px;line-height:1.3">${html(m.titulo)}</h1><p style="margin:0 0 24px;font-size:16px;line-height:1.5">${html(m.texto).replace(/\r?\n/g, '<br>')}</p><a href="${html(link)}" style="display:inline-block;padding:14px 20px;border-radius:8px;background:#16191b;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">Abrir no app</a></div><p style="max-width:520px;margin:16px auto 0;font-size:13px;line-height:1.5;color:#51585c">Você recebeu porque tem acesso à ${html(m.academia)}. <a href="${html(escolher)}" style="color:#51585c">Escolher o que quero receber</a></p></body></html>`,
  };
}

async function enviarEmail(m: Mensagem): Promise<Resultado> {
  try {
    const r = await fetch(`${email}/emails`, {
      method: 'POST',
      signal: espera(),
      // O mesmo código em uma nova tentativa: o fornecedor reconhece e não manda de novo.
      headers: { 'content-type': 'application/json', authorization: `Bearer ${chaveEmail}`, 'idempotency-key': `mensagem-${m.id}` },
      body: JSON.stringify({ from: `"${limpo(m.academia)}" <${remetente}>`, to: [m.para], subject: limpo(m.titulo), ...corpo(m) }),
    });
    const d = (await r.json().catch(() => ({}))) as { id?: string };
    if (r.ok) return { id: m.id, ok: true, externo: d.id };
    if (r.status === 429) return { id: m.id, ok: false, esperar: true, erro: 'O serviço de e-mail pediu para esperar' };
    if (r.status === 401 || r.status === 403) return { id: m.id, ok: false, erro: 'O serviço de e-mail recusou a chave ou o remetente' };
    if (r.status === 400 || r.status === 422) return { id: m.id, ok: false, definitivo: true, erro: 'O endereço de e-mail não foi aceito' };
  } catch {
    // cai no retorno de baixo
  }
  return { id: m.id, ok: false, erro: 'O serviço de e-mail não respondeu' };
}

const chamarPush = (caminho: string, dados: unknown) =>
  fetch(`${push}/${caminho}`, { method: 'POST', signal: espera(), headers: { 'content-type': 'application/json', accept: 'application/json', ...(chavePush && { authorization: `Bearer ${chavePush}` }) }, body: JSON.stringify(dados) });
type Recibo = { status: 'ok' | 'error'; id?: string; details?: { error?: string } };
const sumiu = (r?: Recibo) => r?.details?.error === 'DeviceNotRegistered';
const motivo = (r?: Recibo) => (sumiu(r) ? 'O celular não recebe mais notificações' : 'O serviço de notificações recusou o envio');

async function enviarPush(lista: Mensagem[]): Promise<Resultado[]> {
  if (lista.length === 0) return [];
  // Sem resposta, não sabemos se chegou: fica sem resultado, e o banco encerra sem repetir.
  const r = await chamarPush('send', lista.map((m) => ({ to: m.para, title: `${m.academia}: ${m.titulo}`, body: m.texto.length > 170 ? `${m.texto.slice(0, 169)}…` : m.texto, sound: 'default', channelId: 'avisos', data: { caminho: m.caminho } }))).catch(() => null);
  if (!r) return [];
  if (!r.ok) return lista.map((m) => ({ id: m.id, ok: false, esperar: r.status === 429, erro: 'O serviço de notificações recusou o envio' }));
  const { data } = (await r.json().catch(() => ({}))) as { data?: Recibo[] };
  if (!data) return [];
  return lista.map((m, i) => (data[i]?.status === 'ok' ? { id: m.id, ok: true, externo: data[i].id } : { id: m.id, ok: false, sumiu: sumiu(data[i]), definitivo: data[i]?.details?.error !== 'MessageRateExceeded', erro: motivo(data[i]) }));
}

async function conferirRecibos() {
  const ids = await banco<string[]>('servidor_recibos', {});
  if (ids.length === 0) return;
  const r = await chamarPush('getReceipts', { ids }).catch(() => null);
  if (!r?.ok) return;
  const { data } = (await r.json()) as { data?: Record<string, Recibo> };
  const p = Object.entries(data ?? {}).map(([externo, x]) => ({ externo, ok: x.status === 'ok', sumiu: sumiu(x), erro: motivo(x) }));
  if (p.length > 0) await banco('servidor_conferidas', { p });
}

Deno.serve(async (req) => {
  const segredo = req.headers.get('x-segredo') ?? '';
  if (req.method !== 'POST' || segredo.length < 32 || !(await banco<boolean>('servidor_segredo', { p_segredo: segredo }).catch(() => false))) return new Response(null, { status: 401 });
  const limite = Date.now() + 35_000;
  let enviadas = 0;
  while (Date.now() < limite) {
    const lote = await banco<Mensagem[]>('servidor_mensagens', { p_canais: canais });
    if (lote.length === 0) break;
    const p = await enviarPush(lote.filter((m) => m.canal === 'push'));
    if (p.length > 0) await banco('servidor_resultados', { p });
    await emGrupos(lote.filter((m) => m.canal === 'email'), async (m) => {
      // Cada resultado é gravado na hora: se a função parar no meio, o que já saiu está anotado.
      const r = await enviarEmail(m);
      if (r.ok) enviadas += 1;
      await banco('servidor_resultados', { p: [r] });
    }, 2);
    enviadas += p.filter((r) => r.ok).length;
  }
  await conferirRecibos().catch((e) => console.error(e instanceof Error ? e.message : 'falha'));
  return Response.json({ enviadas });
});
