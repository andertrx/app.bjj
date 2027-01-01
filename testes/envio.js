// A função de envio de verdade, contra serviços simulados. Precisa do Supabase local, de `functions serve` e de `envio-simulado.js`.
const { execFileSync } = require('child_process');
const { randomUUID } = require('crypto');
const { porta } = require('./envio-simulado');

const API = 'http://127.0.0.1:54321/functions/v1/mensagens';
const sql = (q) => execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const marca = Date.now().toString(36);
const post = (url, corpo = {}, cabecalhos = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cabecalhos }, body: JSON.stringify(corpo) });
const sim = async (acao, corpo) => (await post(`http://127.0.0.1:${porta}/teste/${acao}`, corpo)).json();
const segredo = () => sql(`select decrypted_secret from vault.decrypted_secrets where name = 'agendado_segredo'`);
const enviar = async () => (await post(API, {}, { 'x-segredo': segredo() })).status;
let falhas = 0;
let feitos = 0;
const igual = (tem, quer, nome) => {
  feitos += 1;
  const [a, b] = [JSON.stringify(tem), JSON.stringify(quer)];
  if (a === b) return console.log(`ok ${nome}`);
  falhas += 1;
  console.log(`FALHOU ${nome}\n  veio ${a}\n  esperado ${b}`);
};

(async () => {
  await sim('limpar');
  // Restos de outros roteiros não entram na conta.
  sql(`update mensagens set situacao = 'descartada', erro = 'teste' where situacao in ('fila', 'enviando', 'enviada') and conferida_em is null`);
  const [eu, outra] = [randomUUID(), randomUUID()];
  sql(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select x.id::uuid, x.n || '-${marca}@teste.local', now(), jsonb_build_object('nome', x.n), 'authenticated', 'authenticated' from (values ('${eu}', 'envio'), ('${outra}', 'outra')) x(id, n);
    insert into consentimentos (conta_id, termo_id) select u.id, t.id from auth.users u, termos t where u.id in ('${eu}', '${outra}') and t.vigente and t.tipo in ('uso', 'privacidade') on conflict do nothing`);
  const A = sql(`select set_config('request.jwt.claims', '{"sub":"${eu}","role":"authenticated"}', false); select criar_academia('Academia <b>"X"</b>', 'Recife', '#22b196', 'Centro')`).split('\n').pop();
  sql(`insert into preferencias_contato values ('${eu}', 'aulas', 'email', true);
    insert into aparelhos_push (conta_id, codigo, plataforma, nome) values ('${eu}', 'ExponentPushToken[bom-${marca}]', 'android', 'Bom'), ('${eu}', 'ExponentPushToken[sumiu-${marca}]', 'ios', 'Antigo')`);
  // Aula cancelada não depende do horário: o roteiro dá o mesmo resultado a qualquer hora.
  const avisar = (ch, titulo = 'Aula cancelada') => sql(`select privado.avisar('${A}', array['${eu}'::uuid], 'aula', '${ch}', '${titulo}', E'Kids <hoje>.\\nAté logo', 'agenda')`);
  const sit = (ch) => sql(`select coalesce(string_agg(m.canal || ':' || m.situacao, ',' order by m.canal, m.id), '') from mensagens m join avisos a on a.id = m.aviso_id where a.chave = '${ch}' and a.academia_id = '${A}'`);
  const agora = () => sql(`update mensagens set proxima_em = now() - interval '1 second' where academia_id = '${A}' and situacao in ('fila', 'enviando')`);

  igual((await post(API)).status, 401, 'sem o segredo não roda');
  igual((await post(API, {}, { 'x-segredo': 'x'.repeat(64) })).status, 401, 'com segredo errado também não');
  igual((await sim('ver')).chamadas, 0, 'e nada foi enviado');
  igual(await enviar(), 200, 'a primeira passada liga os canais');
  igual(sql(`select string_agg(canal::text, ',' order by canal) from canais_envio`), 'email,push', 'e-mail e notificação constam como ligados');

  avisar('a1');
  igual(await Promise.all([enviar(), enviar(), enviar()]), [200, 200, 200], 'três passadas ao mesmo tempo');
  let v = await sim('ver');
  igual([v.emails.length, v.pushes.length], [1, 1], 'um e-mail e uma notificação, sem repetir');
  igual(sit('a1'), 'email:enviada,push:enviada,push:falhou', 'cada um com o seu resultado');
  igual(sql(`select string_agg(nome, ',') from aparelhos_push where conta_id = '${eu}'`), 'Bom', 'o celular que não existe mais sai da lista');
  const m = v.emails[0];
  igual([m.to, m.subject, m.from], [[`envio-${marca}@teste.local`], 'Aula cancelada', '"Academia b X /b" <avisos@teste.local>'], 'destino, assunto e remetente');
  igual([m.html.includes('<b>'), m.html.includes('Kids &#60;hoje&#62;.<br>Até logo')], [false, true], 'texto da academia não vira código no e-mail');
  igual([m.text.includes(`http://localhost:4173/a/${A}/agenda`), m.text.includes('/notificacoes')], [true, true], 'com o link da tela e o de escolher o que receber');
  igual([v.pushes[0].data.caminho, v.pushes[0].channelId], [`/a/${A}/agenda`, 'avisos'], 'a notificação abre a tela certa');

  await sim('falhar', { status: 500 });
  avisar('a2');
  await enviar();
  igual(sit('a2'), 'email:fila,push:fila', 'serviço fora do ar: fica para depois');
  await sim('falhar', {});
  await enviar();
  igual((await sim('ver')).emails.length, 1, 'não insiste antes da hora');
  agora();
  await enviar();
  igual([sit('a2'), (await sim('ver')).emails.length], ['email:enviada,push:enviada', 2], 'depois sai uma vez só');

  await sim('falhar', { status: 'cair' });
  avisar('a3');
  await enviar();
  igual(sit('a3'), 'email:fila,push:enviando', 'conexão que cai no meio');
  await sim('falhar', {});
  agora();
  await enviar();
  igual(sit('a3'), 'email:enviada,push:falhou', 'o e-mail tenta de novo; a notificação, não');

  await sim('falhar', { status: 429 });
  avisar('a4');
  await enviar();
  igual(sql(`select string_agg(tentativas::text, ',') from mensagens m join avisos a on a.id = m.aviso_id where a.chave = 'a4' and a.academia_id = '${A}'`), '0,0', 'pedido de espera não gasta tentativa');
  await sim('falhar', {});

  const ultimo = sql(`select externo from mensagens m join avisos a on a.id = m.aviso_id where a.chave = 'a2' and a.academia_id = '${A}' and m.canal = 'push'`);
  await sim('recibo', { id: ultimo, recibo: { status: 'error', details: { error: 'DeviceNotRegistered' } } });
  sql(`update mensagens set enviada_em = now() - interval '20 minutes' where academia_id = '${A}' and situacao = 'enviada'`);
  await enviar();
  igual([sit('a2'), sql(`select count(*) from aparelhos_push where conta_id = '${eu}'`)], ['email:enviada,push:falhou', '0'], 'o recibo diz que não chegou: corrige e tira o celular');
  igual(sql(`select count(*) from mensagens where conta_id = '${outra}'`), '0', 'nada foi para outra pessoa');

  console.log(falhas === 0 ? `${feitos} conferências, tudo certo` : `${falhas} de ${feitos} falharam`);
  process.exit(falhas === 0 ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
