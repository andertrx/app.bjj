// Receber pelo app: a dona conecta, a família paga, a recepção recebe no balcão. Contra o Asaas simulado (testes/asaas-simulado.js).
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');
const { CHAVE, porta } = require('../asaas-simulado');

const sim = async (acao, corpo = {}) => (await fetch(`http://127.0.0.1:${porta}/teste/${acao}`, { method: 'POST', body: JSON.stringify(corpo) })).json();

(async () => {
  await sim('limpar');
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 320, 700);
  const aluno = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = () => sql(`select id from pessoas where academia_id = '${ac()}' and nome = 'Davi Souza'`);
  const item = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const cobranca = (nome) => sql(`select c.id from cobrancas c join cobranca_itens i on i.cobranca_id = c.id where c.academia_id = '${ac()}' and i.descricao = '${nome}'`);
  const referencia = (nome) => sql(`select id from cobrancas_provedor where cobranca_id = '${cobranca(nome)}' order by criado_em desc limit 1`);
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  /** A tela confere o pagamento a cada 8 segundos: a espera precisa passar disso. */
  const pago = (texto) => aluno.getByText(texto).filter({ visible: true }).first().waitFor({ timeout: 20_000 });
  try {
    await passo('academia com recepção, aluno e cobranças', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('adona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('adona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      for (const p of ['cobrancas.receber', 'cobrancas.cancelar']) como(mail('adona'), `select definir_permissao_papel('${ac()}', 'recepcao', '${p}', true)`);
      await entrarPelo(rec, 'Rita Recepção', mail('arec'), como(mail('adona'), `select criar_convite('${ac()}', '${mail('arec')}', '{recepcao}')`));
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) values ('${ac()}', 'Davi Souza', '1992-01-01') returning id)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), 1, '2025-01-01' from n`);
      await entrarPelo(aluno, 'Davi Souza', mail('adavi'), como(mail('adona'), `select convidar_pessoa('${pessoa()}', '${mail('adavi')}')`));
      for (const [nome, valor] of [['Kimono', 25000], ['Seminário', 10000], ['Camiseta', 6000], ['Exame', 8000]]) como(mail('adona'), `select criar_cobranca('${pessoa()}', '${pessoa()}', (now() at time zone 'America/Sao_Paulo')::date, '${nome}', ${valor})`);
    });

    await passo('antes de conectar, o app não oferece', async () => {
      atual = aluno;
      await aluno.goto(`${base}/pagamentos`);
      await item(aluno, /Kimono/).click();
      await ver(aluno, 'Como pagar');
      if (await aluno.getByText('Pagar pelo app').count()) problemas.push('ofereceu pagar pelo app sem conta conectada');
      atual = rec;
      await rec.goto(`${base}/ajustes/asaas`);
      await ver(rec, 'Você não tem acesso a esta área');
    });

    await passo('a dona conecta a conta', async () => {
      atual = dona;
      await dona.goto(`${base}/ajustes`);
      await item(dona, /Receber pelo app/).click();
      await ver(dona, 'Como conectar');
      await conferir(dona, 'asaas-conectar');
      await botao(dona, 'Conectar').click();
      await ver(dona, 'Cole a chave.');
      await campo(dona, 'Chave do Asaas').fill('$aact_hmlg_errada');
      await botao(dona, 'Conectar').click();
      await ver(dona, 'O Asaas não aceitou a chave. Confira se copiou inteira e se ela está ativa.');
      await campo(dona, 'Chave do Asaas').fill(CHAVE);
      await botao(dona, 'Conectar').click();
      await ver(dona, 'Conta do Asaas conectada.');
      await ver(dona, 'Academia Horizonte LTDA');
      await conferir(dona, 'asaas-conectada');
      await dona.setViewportSize({ width: 320, height: 700 });
      await conferir(dona, 'asaas-conectada-320');
      await dona.setViewportSize({ width: 1366, height: 768 });
    });

    await passo('o aluno informa o CPF e paga por Pix', async () => {
      atual = aluno;
      await aluno.goto(`${base}/pagamentos`);
      await item(aluno, /Kimono/).click();
      await botao(aluno, 'Pagar com Pix, cartão ou boleto').click();
      await campo(aluno, 'Seu CPF').pressSequentially('11111111111');
      await botao(aluno, 'Pagar com Pix, cartão ou boleto').click();
      await ver(aluno, 'CPF inválido. Confira os números.');
      await conferir(aluno, 'asaas-cpf');
      await campo(aluno, 'Seu CPF').fill('');
      await campo(aluno, 'Seu CPF').pressSequentially('52998224725');
      await botao(aluno, 'Pagar com Pix, cartão ou boleto').click();
      await botao(aluno, 'Copiar código Pix').waitFor();
      await conferir(aluno, 'asaas-pix');
      await sim('pagar', { ref: referencia('Kimono') });
      await pago(/R\$\s250,00 em Pix/); // sem recarregar: a tela descobre sozinha
      await conferir(aluno, 'asaas-pago');
    });

    await passo('autoriza o cartão e paga na página do Asaas', async () => {
      await aluno.goto(`${base}/pagamentos`);
      await botao(aluno, 'Autorizar cartão automático').click();
      await ver(aluno, 'Cartão automático autorizado.');
      await ver(aluno, /^Autorizado\. Falta pagar/);
      await conferir(aluno, 'asaas-cartao-espera');
      await item(aluno, /Seminário/).click();
      await botao(aluno, 'Pagar com Pix, cartão ou boleto').click();
      const aba = aluno.waitForEvent('popup');
      await botao(aluno, 'Pagar com cartão').click();
      const pagina = await aba;
      await pagina.getByRole('button', { name: 'Pagar com cartão' }).click();
      await pagina.getByText('CONFIRMED').waitFor();
      await pagina.close();
      await pago(/em Cartão de crédito/);
      await aluno.goto(`${base}/pagamentos`);
      await ver(aluno, 'Visa final 2220');
      await conferir(aluno, 'asaas-cartao');
      await botao(aluno, 'Retirar autorização').click();
      await botao(aluno, 'Retirar autorização').last().click();
      await ver(aluno, 'Autorização retirada.');
      await botao(aluno, 'Autorizar cartão automático').waitFor();
    });

    await passo('a recepção envia o link e depois recebe no balcão', async () => {
      atual = rec;
      await rec.goto(`${base}/financeiro?grupo=abertas`);
      await item(rec, /Camiseta/).click();
      await botao(rec, 'Enviar link de pagamento').click();
      await ver(rec, /127\.0\.0\.1.*\/i\//);
      await conferir(rec, 'asaas-link');
      await rec.keyboard.press('Escape');
      await botao(rec, 'Receber').click();
      await ver(rec, 'O Pix e o boleto abertos no app deixam de valer.');
      await conferir(rec, 'asaas-balcao');
      await rec.getByRole('checkbox', { name: 'Dinheiro' }).filter({ visible: true }).last().click();
      await botao(rec, 'Confirmar pagamento').click();
      await ver(rec, 'Pagamento registrado.');
      const p = (await sim('ver')).pagamentos.find((x) => x.externalReference === referencia('Camiseta'));
      if (!p.deleted) problemas.push('a cobrança recebida no balcão continuou aberta no Asaas');
    });

    await passo('pagou pelo app na mesma hora: não recebe duas vezes', async () => {
      await rec.goto(`${base}/financeiro?grupo=abertas`);
      await item(rec, /Exame/).click();
      await botao(rec, 'Enviar link de pagamento').click();
      await ver(rec, /127\.0\.0\.1.*\/i\//);
      await rec.keyboard.press('Escape');
      await botao(rec, 'Receber').click();
      await sim('pagar', { ref: referencia('Exame'), calado: true });
      await botao(rec, 'Confirmar pagamento').click();
      await ver(rec, 'A pessoa já tinha pago pelo app. A baixa entrou.');
      if (sql(`select count(*) || (array_agg(forma::text))[1] from pagamentos where cobranca_id = '${cobranca('Exame')}'`) !== '1pix') problemas.push('baixa errada no Exame');
    });

    await passo('a dona devolve parte pelo Asaas', async () => {
      atual = dona;
      await dona.goto(`${base}/financeiro?grupo=pagas`);
      await ver(dona, /tarifas do Asaas/);
      await conferir(dona, 'asaas-financeiro');
      await item(dona, /Kimono/).click();
      await ver(dona, /Confirmado pelo Asaas\. Tarifa/);
      await botao(dona, 'Estornar').click();
      await campo(dona, 'Valor a devolver (R$)').fill('');
      await campo(dona, 'Valor a devolver (R$)').pressSequentially('5000');
      await campo(dona, 'Motivo').fill('Tamanho trocado');
      await conferir(dona, 'asaas-devolver');
      await botao(dona, 'Devolver pelo Asaas').click();
      await ver(dona, 'Devolução feita pelo Asaas.');
      await ver(dona, /Devolvido R\$\s50,00/);
    });

    await passo('pagamento em dobro vira aviso e é resolvido', async () => {
      const p = (await sim('ver')).pagamentos.find((x) => x.externalReference === referencia('Camiseta'));
      await sim('mudar', { id: p.id, campos: { deleted: false } });
      await sim('pagar', { id: p.id });
      await dona.goto(`${base}/financeiro`);
      await ver(dona, 'Precisa da sua atenção');
      await conferir(dona, 'asaas-pendencia');
      await item(dona, /Pagamento em dobro/).click();
      await botao(dona, 'Marcar como resolvido').click();
      await ver(dona, 'Escreva como foi resolvido.');
      await campo(dona, 'Como foi resolvido').fill('Devolvido pelo painel do Asaas');
      await conferir(dona, 'asaas-resolver');
      await botao(dona, 'Marcar como resolvido').click();
      await ver(dona, 'Resolvido.');
      await dona.getByText('Precisa da sua atenção').waitFor({ state: 'detached' });
      await dona.goto(`${base}/financeiro/relatorio`);
      await ver(dona, 'Tarifas do Asaas');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Conectou a conta do Asaas de Academia Horizonte LTDA, no ambiente de teste/);
      await ver(dona, /Resolveu um aviso do Asaas: pagamento em dobro/);
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico com frase genérica');
      await conferir(dona, 'asaas-historico');
    });

    await passo('a dona desliga', async () => {
      await dona.goto(`${base}/ajustes/asaas`);
      await botao(dona, 'Desligar').click();
      await conferir(dona, 'asaas-desligar');
      await botao(dona, 'Desligar').last().click();
      await ver(dona, 'Conta do Asaas desligada.');
      await ver(dona, 'Como conectar');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
