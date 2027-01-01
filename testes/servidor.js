// As funções de servidor de verdade, contra o Asaas simulado. Precisa do Supabase local, de `functions serve` e do simulador.
const { execFileSync } = require('child_process');
const { CHAVE, OUTRA, porta } = require('./asaas-simulado');

const API = 'http://127.0.0.1:54321';
const DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sql = (q) => execFileSync('psql', [DB, '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const publica = execFileSync('sh', ['-c', "grep EXPO_PUBLIC_SUPABASE_KEY .env.local | cut -d= -f2"], { encoding: 'utf8' }).trim();
const marca = `s${Date.now().toString(36)}`;
const json = async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) });
const post = (url, corpo, cabecalhos = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cabecalhos }, body: JSON.stringify(corpo) });
const sim = async (acao, corpo = {}) => (await post(`http://127.0.0.1:${porta}/teste/${acao}`, corpo)).json();
const fn = async (sessao, corpo) => json(await post(`${API}/functions/v1/asaas`, corpo, { apikey: publica, ...(sessao && { authorization: `Bearer ${sessao}` }) }));
let falhas = 0;
let feitos = 0;
const igual = (tem, quer, nome) => {
  feitos += 1;
  const [a, b] = [JSON.stringify(tem), JSON.stringify(quer)];
  if (a !== b) {
    falhas += 1;
    console.log(`FALHOU ${nome}\n  veio ${a}\n  esperado ${b}`);
  } else console.log(`ok ${nome}`);
};

async function conta(nome) {
  const r = await json(await post(`${API}/auth/v1/signup`, { email: `${nome}-${marca}@teste.local`, password: 'senha-de-teste-1', data: { nome } }, { apikey: publica }));
  const id = r.user?.id ?? r.id;
  sql(`update auth.users set email_confirmed_at = now() where id = '${id}'; insert into consentimentos (conta_id, termo_id) select '${id}', id from termos where vigente and tipo in ('uso','privacidade') on conflict do nothing`);
  const s = r.access_token ?? (await json(await post(`${API}/auth/v1/token?grant_type=password`, { email: `${nome}-${marca}@teste.local`, password: 'senha-de-teste-1' }, { apikey: publica }))).access_token;
  return { id, s };
}

(async () => {
  await sim('limpar');
  // Só o que este roteiro cria deve ser chamado pelo agendador.
  sql(`select servidor_desligar(academia_id, null) from (select set_config('request.jwt.claims', '{"role":"service_role"}', false)) x, contas_provedor where desligada_em is null`);
  const [dona, aluno, outra] = await Promise.all([conta('dona'), conta('aluno'), conta('outra')]);
  const academia = (quem, nome) => sql(`select set_config('request.jwt.claims', '{"sub":"${quem.id}","role":"authenticated"}', false); select criar_academia('${nome}', 'Recife', '#22b196', 'Centro')`).split('\n').pop();
  const A = academia(dona, 'Academia de Teste A');
  const B = academia(outra, 'Academia de Teste B');
  const pessoa = sql(`with v as (insert into vinculos (academia_id, conta_id) values ('${A}', '${aluno.id}') returning id), vp as (insert into vinculo_papeis (academia_id, vinculo_id, papel) select '${A}', id, 'aluno' from v)
    , p as (insert into pessoas (academia_id, nome, nascimento, conta_id) values ('${A}', 'Aluno Teste', '1990-01-01', '${aluno.id}') returning id), pp as (insert into pessoa_privado (pessoa_id, academia_id, cpf) select id, '${A}', '52998224725' from p)
    , a as (insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${A}', (select id from unidades where academia_id = '${A}'), 1, '2025-01-01' from p) select id from p`);
  const cobrar = (valor, dias = 0) => sql(`with c as (select privado.nova_cobranca('${A}', '${pessoa}', privado.hoje('${A}') - ${dias}, ${valor}, true) id), i as (insert into cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) select '${A}', id, '${pessoa}', 'Mensalidade', ${valor} from c) select id from c`);
  const sit = (c) => sql(`select situacao || ':' || (select count(*) from pagamentos where cobranca_id = c.id) from cobrancas c where id = '${c}'`);
  const ext = (c) => sql(`select externo from cobrancas_provedor where cobranca_id = '${c}' order by criado_em desc limit 1`);
  const agendar = async () => (await post(`${API}/functions/v1/asaas-agendado`, {}, { 'x-segredo': sql(`select decrypted_secret from vault.decrypted_secrets where name = 'agendado_segredo'`) })).status;
  const pend = () => sql(`select coalesce(string_agg(tipo::text, ',' order by tipo), '') from pendencias_provedor where academia_id = '${A}' and resolvida_em is null`);
  const pagar = (c) => fn(aluno.s, { acao: 'pagar', cobranca: c });

  // Quem pode
  igual((await fn(null, { acao: 'ligar', academia: A, chave: CHAVE })).status, 401, 'sem sessão não entra');
  igual(await fn('sessao.falsa.x', { acao: 'ligar', academia: A, chave: CHAVE }), { status: 200, erro: 'Você não tem permissão para fazer isso.' }, 'sessão inventada não entra');
  igual(await fn(aluno.s, { acao: 'ligar', academia: A, chave: CHAVE }), { status: 200, erro: 'Você não tem permissão para fazer isso.' }, 'aluno não conecta');
  igual(await fn(outra.s, { acao: 'ligar', academia: A, chave: CHAVE }), { status: 200, erro: 'Você não tem permissão para fazer isso.' }, 'dono de outra academia não conecta');
  igual((await fn(dona.s, { acao: 'ligar', academia: A, chave: 'abc' })).erro, 'Essa não parece ser uma chave do Asaas. Ela começa com $aact_.', 'chave com outro formato');
  igual((await fn(dona.s, { acao: 'ligar', academia: A, chave: '$aact_hmlg_errada' })).erro, 'O Asaas não aceitou a chave. Confira se copiou inteira e se ela está ativa.', 'chave que o Asaas recusa');
  igual(await fn(dona.s, { acao: 'ligar', academia: A, chave: ` ${CHAVE}\n` }), { status: 200, ok: true }, 'a dona conecta');
  igual(await fn(dona.s, { acao: 'ligar', academia: A, chave: CHAVE }), { status: 200, ok: true }, 'conectar de novo funciona');
  igual((await sim('ver')).avisos.length, 1, 'e não deixa dois avisos cadastrados');
  igual(await fn(outra.s, { acao: 'ligar', academia: B, chave: OUTRA }), { status: 200, ok: true }, 'a outra academia conecta a dela');

  // Criar e reaproveitar
  const c1 = cobrar(15000);
  igual(await fn(outra.s, { acao: 'pagar', cobranca: c1 }), { status: 200, erro: 'Você não tem permissão para fazer isso.' }, 'outra academia não abre o pagamento');
  const juntos = await Promise.all([pagar(c1), pagar(c1), pagar(c1)]);
  igual([juntos.filter((r) => r.paga === false).length >= 1, (await sim('ver')).pagamentos.length], [true, 1], 'três toques juntos criam uma cobrança só');
  await pagar(c1);
  let v = await sim('ver');
  igual([v.pagamentos.length, v.pagamentos[0].value, v.pagamentos[0].billingType], [1, 150, 'UNDEFINED'], 'abrir de novo reaproveita');
  igual(Object.keys(v.clientes[0]).sort(), ['conta', 'cpfCnpj', 'externalReference', 'id', 'name', 'notificationDisabled'], 'vão ao Asaas só nome e CPF');
  const c2 = cobrar(15000);
  await sim('ajustar', { demora: 'criar' });
  igual((await pagar(c2)).erro, 'O Asaas não respondeu. Tente de novo em instantes.', 'a resposta da criação se perde');
  sql(`update cobrancas_provedor set tentado_em = now() - interval '1 minute' where cobranca_id = '${c2}'`);
  igual([(await pagar(c2)).paga, (await sim('ver')).pagamentos.length], [false, 2], 'tentar de novo acha a mesma, sem duplicar');

  // Avisos
  const aviso = (corpo, codigo, a = A) => post(`${API}/functions/v1/asaas-aviso?a=${a}`, corpo, codigo ? { 'asaas-access-token': codigo } : {}).then((r) => r.status);
  const falso = { id: 'evt_falso', event: 'PAYMENT_RECEIVED', payment: { id: ext(c1), status: 'RECEIVED', value: 150 } };
  igual([await aviso(falso), await aviso(falso, 'x'.repeat(40))], [401, 401], 'aviso sem o código, ou com código errado, é recusado');
  igual((await sim('aviso', { id: ext(c1), evento_tipo: 'PAYMENT_RECEIVED', falso: { status: 'RECEIVED' } })).respostas, [200], 'aviso que diz pago, mas no Asaas não está...');
  igual(sit(c1), 'aberta:0', '...não dá baixa');
  const p1 = await sim('pagar', { id: ext(c1) });
  igual([p1.respostas, sit(c1)], [[200], 'paga:1'], 'Pix pago: baixa pelo aviso');
  const rep = await Promise.all([1, 2, 3].map(() => sim('aviso', { id: ext(c1), evento_tipo: 'PAYMENT_RECEIVED', evento: p1.id })));
  igual([rep.map((r) => r.respostas[0]), sit(c1)], [[200, 200, 200], 'paga:1'], 'o mesmo aviso repetido não duplica');
  igual(sql(`select count(*) from eventos_provedor where academia_id = '${A}' and evento = '${p1.id}'`), '1', 'e fica guardado uma vez');

  // Conferência
  await sim('pagar', { id: ext(c2), calado: true });
  igual(sit(c2), 'aberta:0', 'pago, mas o aviso não chegou');
  igual((await post(`${API}/functions/v1/asaas-agendado`, {}, { 'x-segredo': 'x'.repeat(64) })).status, 401, 'a conferência só atende o agendador');
  sql(`update cobrancas_provedor set conferido_em = now() - interval '1 day' where academia_id = '${A}'`);
  igual([await agendar(), sit(c2)], [200, 'paga:1'], 'a conferência diária dá a baixa');
  igual(sql(`select privado.chamar_agendado(); select count(*) > 0 from cron.job where jobname = 'asaas' and active`).split('\n').pop(), 't', 'e está agendada no banco');
  await new Promise((r) => setTimeout(r, 2500));
  igual(sql(`select status_code from net._http_response order by id desc limit 1`), '200', 'o banco consegue chamar a função');

  // Balcão
  const c3 = cobrar(10000);
  await pagar(c3);
  igual(await fn(dona.s, { acao: 'liberar', cobranca: c3 }), { status: 200, paga: false }, 'encerra o pagamento online para receber no balcão');
  igual((await sim('ver')).pagamentos.find((p) => p.id === ext(c3)).deleted, true, 'e ele sai do Asaas');
  await pagar(c3);
  await sim('pagar', { id: ext(c3), calado: true });
  igual([await fn(dona.s, { acao: 'liberar', cobranca: c3 }), sit(c3)], [{ status: 200, paga: true }, 'paga:1'], 'se a pessoa pagou antes, a baixa entra na hora');
  const c4 = cobrar(10000);
  await pagar(c4);
  sql(`update cobrancas set situacao = 'cancelada' where id = '${c4}'`);
  await agendar();
  igual((await sim('ver')).pagamentos.find((p) => p.id === ext(c4)).deleted, true, 'cobrança cancelada também sai do Asaas');

  // Atraso
  const c5 = cobrar(10000, 10);
  await pagar(c5);
  sql(`update regras_cobranca set multa_pct = 2, juros_mes_pct = 1 where academia_id = '${A}'`);
  await agendar();
  igual((await sim('ver')).pagamentos.find((p) => p.id === ext(c5)).value, 102.33, 'passou a carência: o valor no Asaas ganha multa e juros');

  // Cartão
  await post(`${API}/rest/v1/rpc/autorizar_cartao`, { p_academia: A, p_ligado: true }, { apikey: publica, authorization: `Bearer ${aluno.s}` });
  await sim('pagar', { id: ext(c5), forma: 'CREDIT_CARD' });
  igual(sql(`select bandeira || final || (codigo is not null) from cartoes_salvos where academia_id = '${A}' and removido_em is null`), 'VISA2220true', 'pagou com cartão autorizado: fica guardado para as próximas');
  const [c6, c7] = [cobrar(10000), cobrar(10000)];
  const hora = Number(sql(`select extract(hour from now() at time zone 'America/Sao_Paulo')`));
  const noHorario = hora >= 8 && hora <= 20;
  if (!noHorario) console.log('aviso: fora do horário de cobrar cartão (8h às 20h); parte do cartão não foi conferida');
  else {
    await agendar();
    igual([sit(c6), sit(c7)], ['paga:1', 'paga:1'], 'no vencimento, cobra no cartão sozinho');
    await sim('ajustar', { recusaCartao: true });
    const c8 = cobrar(10000);
    await agendar();
    await agendar();
    igual([sit(c8), sql(`select cartao_tentativas || ':' || (cartao_proxima - privado.hoje(academia_id)) from cobrancas_provedor where cobranca_id = '${c8}'`)], ['aberta:0', '1:2'], 'recusado: uma tentativa, outra só em 2 dias, e segue aberta');
    igual((await pagar(c8)).paga, false, 'a pessoa ainda paga por Pix');
    await sim('ajustar', { recusaCartao: false });
  }

  // Devolução
  igual(await fn(aluno.s, { acao: 'estornar', cobranca: c1, valor: 5000, motivo: 'quero de volta' }), { status: 200, erro: 'Você não tem permissão para fazer isso.' }, 'aluno não devolve para si mesmo');
  igual(await fn(dona.s, { acao: 'estornar', cobranca: c1, valor: 5000, motivo: 'Trancou a matrícula' }), { status: 200, ok: true }, 'devolve parte pelo Asaas');
  igual(sql(`select c.situacao || ':' || e.valor || ':' || (e.por = '${dona.id}') from cobrancas c join pagamentos p on p.cobranca_id = c.id join estornos e on e.pagamento_id = p.id where c.id = '${c1}'`), 'estornada_parcial:5000:true', 'com valor e autoria');
  await sim('ajustar', { demora: 'estorno' });
  igual(await fn(dona.s, { acao: 'estornar', cobranca: c2, valor: 15000, motivo: 'Cobrança errada' }), { status: 200, andamento: true }, 'quando o Asaas demora, fica em andamento');
  igual(sit(c2), 'paga:1', 'e nada muda ainda');
  await sim('ajustar', { demora: null });
  await sim('mudar', { id: ext(c2), campos: { status: 'REFUNDED', refunds: [{ status: 'DONE', value: 150 }] }, evento_tipo: 'PAYMENT_REFUNDED' });
  igual(sit(c2), 'estornada:1', 'o aviso conclui');
  await sim('mudar', { id: ext(c5), campos: { status: 'CHARGEBACK_REQUESTED' }, evento_tipo: 'PAYMENT_CHARGEBACK_REQUESTED' });
  igual([sit(c5), pend()], ['contestada:1', 'contestada'], 'contestação do cartão avisa a academia');

  // Saúde da ligação
  await sim('parar');
  sql(`update contas_provedor set saude_em = null where academia_id = '${A}'`);
  await agendar();
  igual((await sim('ver')).avisos.every((w) => w.conta !== 'conta-simulada-1' || !w.interrupted), true, 'avisos interrompidos são religados sozinhos');
  await sim('ajustar', { recusaChave: true });
  igual((await pagar(cobrar(10000))).erro, 'O Asaas não aceitou a chave da academia. Avise quem administra.', 'chave que deixou de valer: recado claro');
  igual(await fn(dona.s, { acao: 'desligar', academia: A }), { status: 200, chave_recusada: true }, 'desligar com a chave recusada pede confirmação');
  await sim('ajustar', { recusaChave: false });
  igual(await fn(dona.s, { acao: 'desligar', academia: A }), { status: 200, ok: true }, 'desliga');
  v = await sim('ver');
  igual([v.avisos.length, v.pagamentos.filter((p) => p.conta === 'conta-simulada-1' && !p.deleted && ['PENDING', 'OVERDUE'].includes(p.status)).length], [1, 0], 'e não deixa aviso nem cobrança aberta no Asaas');
  igual((await pagar(cobrar(10000))).erro, 'A academia ainda não recebe pelo app.', 'depois de desligar, o app não oferece mais');
  igual(sql(`select count(*) from cobrancas_provedor where academia_id = '${B}'`), '0', 'nada disso tocou a outra academia');
  await fn(outra.s, { acao: 'desligar', academia: B });

  console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} conferências, tudo certo`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
