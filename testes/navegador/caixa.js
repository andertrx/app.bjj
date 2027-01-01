// Caixa, despesas, fluxo, relatório, planilha e recibo.
const fs = require('fs');
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 320, 700);
  const aluno = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  const item = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  // A impressão abre uma janela do sistema; aqui basta ver que foi pedida e com qual papel.
  const papel = async (p, acao) => {
    await p.evaluate(() => {
      window.pedidos = 0;
      const original = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { configurable: true, get() { return this.id === 'impressao' ? { focus() {}, print() { window.pedidos += 1; } } : original.call(this); } });
    });
    await acao();
    await p.waitForFunction(() => window.pedidos > 0);
    return (await p.evaluate(() => document.getElementById('impressao').contentDocument.body.innerText)).replace(/\u00a0/g, ' ');
  };
  const contem = (texto, ...partes) => {
    for (const t of partes) if (!texto.includes(t)) throw new Error(`faltou "${t}" em: ${texto}`);
  };
  try {
    await passo('academia com recepção, aluno e duas cobranças', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('cdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('cdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      como(mail('cdona'), `select definir_permissao_papel('${ac()}', 'recepcao', 'cobrancas.receber', true)`);
      await entrarPelo(rec, 'Rita Recepção', mail('crec'), como(mail('cdona'), `select criar_convite('${ac()}', '${mail('crec')}', '{recepcao}')`));
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) values ('${ac()}', 'Davi Souza', '1992-01-01') returning id)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), 1, '2025-01-01' from n`);
      await entrarPelo(aluno, 'Davi Souza', mail('cdavi'), como(mail('cdona'), `select convidar_pessoa('${pessoa('Davi Souza')}', '${mail('cdavi')}')`));
      for (const [nome, valor] of [['Kimono', 25000], ['Seminário', 10000]]) como(mail('cdona'), `select criar_cobranca('${pessoa('Davi Souza')}', '${pessoa('Davi Souza')}', (now() at time zone 'America/Sao_Paulo')::date, '${nome}', ${valor})`);
    });

    await passo('a recepção abre o caixa e recebe em dinheiro', async () => {
      atual = rec;
      await rec.goto(`${base}/financeiro`);
      await ver(rec, 'Abrir, conferir e fechar o dinheiro');
      await conferir(rec, 'caixa-financeiro-recepcao');
      if (await item(rec, /^Despesas/).count()) problemas.push('recepção vê Despesas sem permissão');
      await item(rec, /^Caixa/).click();
      await ver(rec, 'Dinheiro na gaveta agora (R$)');
      await conferir(rec, 'caixa-abrir');
      await campo(rec, 'Dinheiro na gaveta agora (R$)').pressSequentially('5000');
      await botao(rec, 'Abrir caixa').click();
      await ver(rec, 'Caixa aberto.');
      await rec.goto(`${base}/financeiro?grupo=abertas`);
      await item(rec, /Kimono/).click();
      await botao(rec, 'Receber').click();
      await filtro(rec, 'Dinheiro').click();
      await ver(rec, 'Entra no seu caixa.');
      await botao(rec, 'Confirmar pagamento').click();
      await ver(rec, 'Pagamento registrado.');
      const texto = await papel(rec, () => item(rec, 'Imprimir ou salvar o recibo').click());
      contem(texto, 'Davi Souza', 'R$ 250,00', 'Kimono', 'por dinheiro', 'não é nota fiscal');
    });

    await passo('faz uma retirada e fecha com diferença explicada', async () => {
      await rec.goto(`${base}/financeiro/caixa`);
      await ver(rec, 'R$ 250,00');
      await botao(rec, 'Retirada').click();
      await campo(rec, 'Valor (R$)').pressSequentially('10000');
      await campo(rec, 'Motivo').fill('Depósito no banco');
      await botao(rec, 'Registrar retirada').click();
      await ver(rec, 'Registrado no caixa.');
      await conferir(rec, 'caixa-aberto');
      await botao(rec, 'Fechar caixa').click();
      await campo(rec, 'Total contado (R$)').pressSequentially('19500');
      await botao(rec, 'Fechar caixa').last().click();
      await ver(rec, 'A contagem não bate com os lançamentos. Conte de novo ou explique na observação.');
      await campo(rec, 'Observação').fill('Troco dado a mais');
      await conferir(rec, 'caixa-fechar');
      await botao(rec, 'Fechar caixa').last().click();
      await ver(rec, 'Caixa fechado.');
      await ver(rec, 'Faltou R$ 5,00');
      await conferir(rec, 'caixa-fechado');
      await rec.goto(`${base}/financeiro/relatorio`);
      await ver(rec, /acesso|permiss/i);
    });

    await passo('o aluno tira o próprio recibo', async () => {
      atual = aluno;
      await aluno.goto(`${base}/pagamentos`);
      await item(aluno, /Kimono/).click();
      const texto = await papel(aluno, () => item(aluno, 'Imprimir ou salvar o recibo').click());
      contem(texto, 'Davi Souza', 'R$ 250,00');
      await conferir(aluno, 'caixa-recibo-aluno');
    });

    await passo('a dona lança, anexa e paga despesas', async () => {
      atual = dona;
      await dona.goto(`${base}/financeiro`);
      await ver(dona, 'Resultado do mês');
      await item(dona, /^Despesas\b(?! pagas)/).click();
      await ver(dona, 'Nenhuma despesa neste mês.');
      await botao(dona, 'Nova despesa').click();
      await botao(dona, 'Salvar despesa').click();
      await ver(dona, 'Escreva o que é a despesa.');
      await campo(dona, 'Descrição').fill('Conta de luz');
      await campo(dona, 'Valor (R$)').pressSequentially('8000');
      await filtro(dona, 'Água, luz e internet').click();
      await conferir(dona, 'despesa-nova');
      await botao(dona, 'Salvar despesa').click();
      await ver(dona, 'Despesa salva.');
      await item(dona, /^Conta de luz/).click();
      const escolha = dona.waitForEvent('filechooser');
      await botao(dona, 'Anexar nota ou comprovante').click();
      await (await escolha).setFiles({ name: 'luz.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
      await ver(dona, 'Anexo guardado.');
      await item(dona, /^Conta de luz.*Com anexo/).click();
      const aba = dona.waitForEvent('popup');
      await botao(dona, 'Abrir anexo').click();
      await (await aba).waitForURL(/despesas/);
      await botao(dona, 'Registrar pagamento').click();
      await conferir(dona, 'despesa-pagar');
      await botao(dona, 'Confirmar pagamento').click();
      await ver(dona, 'Despesa paga.');
      await botao(dona, 'Nova despesa').click();
      await campo(dona, 'Descrição').fill('Aluguel');
      await campo(dona, 'Valor (R$)').pressSequentially('100000');
      await filtro(dona, 'Aluguel').click();
      await dona.getByRole('switch', { name: 'Repetir todo mês' }).click();
      await campo(dona, 'Dia do vencimento').fill('28');
      await botao(dona, 'Salvar despesa').click();
      await ver(dona, 'Despesas fixas');
      await ver(dona, /todo dia 28/);
      await conferir(dona, 'despesas');
    });

    await passo('fluxo e relatório batem, e a planilha baixa', async () => {
      await dona.goto(`${base}/financeiro/fluxo`);
      await ver(dona, 'R$ 170,00');
      await conferir(dona, 'fluxo');
      await dona.goto(`${base}/financeiro/relatorio`);
      await ver(dona, 'R$ 170,00');
      await conferir(dona, 'relatorio');
      const baixa = dona.waitForEvent('download');
      await botao(dona, 'Baixar planilha (CSV)').click();
      const arquivo = await baixa;
      if (!/^lancamentos-\d{4}-\d{2}\.csv$/.test(arquivo.suggestedFilename())) throw new Error(arquivo.suggestedFilename());
      contem(fs.readFileSync(await arquivo.path(), 'utf8'), 'Data;Tipo;', ';Davi Souza;Dinheiro;250,00', ';-80,00');
      const texto = await papel(dona, () => botao(dona, 'Imprimir ou salvar em PDF').click());
      contem(texto, 'Relatório de', 'R$ 170,00', 'Água, luz e internet');
      if (process.env.FOTOS) {
        const html = await dona.evaluate(() => document.getElementById('impressao').srcdoc);
        const p = await dona.context().newPage();
        await p.setContent(html);
        await p.screenshot({ path: `${process.env.FOTOS}/papel-relatorio.png`, fullPage: true });
        await p.close();
      }
    });

    await passo('no celular, as telas da gestão também cabem', async () => {
      await dona.setViewportSize({ width: 320, height: 700 });
      for (const t of ['despesas', 'fluxo', 'relatorio', 'caixa']) {
        await dona.goto(`${base}/financeiro/${t}`);
        await ver(dona, { despesas: 'Conta de luz', fluxo: 'Por semana', relatorio: 'Entradas e saídas', caixa: 'Últimos fechamentos' }[t]);
        await conferir(dona, `celular-${t}`);
      }
      await item(dona, /^Rita Recepção/).click();
      await ver(dona, 'Troco dado a mais');
      await conferir(dona, 'celular-caixa-detalhe');
      await dona.goto(`${base}/financeiro`);
      await ver(dona, 'Resultado do mês');
      await conferir(dona, 'celular-financeiro');
    });

    await passo('tudo fica no histórico, em frases', async () => {
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Fechou o caixa de Rita Recepção com R\$\s195,00\. Faltou R\$\s5,00/);
      await ver(dona, /Pagou Conta de luz, R\$\s80,00/);
      await ver(dona, /Criou a despesa fixa Aluguel/);
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico com registro sem frase');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
