// Financeiro: planos, descontos, família, contrato, comprovante, baixa, multa, bloqueio, devolução, cancelamento e permissões.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 390, 844);
  const mae = await abrir(navegador, 320, 700);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const igual = (veio, esperado) => {
    if (veio !== esperado) throw new Error(`esperava ${esperado}, veio ${veio}`);
  };
  const cobrancas = () => sql(`select string_agg(valor || ':' || situacao, ' ' order by numero) from cobrancas where academia_id = '${ac()}'`);
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome }).filter({ visible: true }).last();
  try {
    await passo('academia com recepção e uma mãe com dois filhos', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('fdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('fdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(rec, 'Rita Recepção', mail('frec'), como(mail('fdona'), `select criar_convite('${ac()}', '${mail('frec')}', '{recepcao}')`));
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '2016-03-01'), ('Bia Lima', '2018-03-01'), ('Davi Souza', '1992-01-01')) v(x, d) returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2025-01-01' from n where nome <> 'Marta Mãe'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro) select '${ac()}', id, '${pessoa('Marta Mãe')}', 'Mãe', true from pessoas where academia_id = '${ac()}' and nome like '% Lima'`);
      await entrarPelo(mae, 'Marta Mãe', mail('fmae'), como(mail('fdona'), `select convidar_pessoa('${pessoa('Marta Mãe')}', '${mail('fmae')}')`));
      await mae.goto(`${base}/pagamentos`);
      await ver(mae, 'Nenhuma cobrança');
    });

    await passo('a dona cria plano, desconto da família e a chave Pix', async () => {
      atual = dona;
      await dona.goto(base);
      await ver(dona, 'Criar o primeiro plano');
      await dona.goto(`${base}/financeiro`);
      await conferir(dona, 'financeiro-vazio');
      await botao(dona, 'Planos e descontos').click();
      await botao(dona, 'Novo plano').click();
      await botao(dona, 'Salvar plano').click();
      await ver(dona, 'Dê um nome ao plano.');
      await campo(dona, 'Nome do plano').fill('Mensal livre');
      await campo(dona, 'Valor (R$)').pressSequentially('15000');
      igual(await campo(dona, 'Valor (R$)').inputValue(), '150,00');
      await conferir(dona, 'plano-novo');
      await botao(dona, 'Salvar plano').click();
      await ver(dona, 'Plano salvo.');
      await botao(dona, 'Novo desconto').click();
      await campo(dona, 'Nome do desconto').fill('Família');
      await campo(dona, 'Desconto (%)').fill('20');
      await dona.getByRole('switch', { name: 'Aplicar sozinho a irmãos e parentes' }).click();
      await botao(dona, 'Salvar desconto').click();
      await ver(dona, 'Desconto salvo.');
      await conferir(dona, 'planos');
      await botao(dona, 'Multa, juros, bloqueio e Pix').click();
      await campo(dona, 'Chave Pix').fill('pix@demonstracao.local');
      await campo(dona, 'Multa (%)').fill('5');
      await botao(dona, 'Salvar regras').click();
      await ver(dona, 'A multa vai de 0 a 2%.');
      await campo(dona, 'Multa (%)').fill('2');
      await campo(dona, 'Juros ao mês (%)').fill('1');
      await dona.getByRole('switch', { name: 'Bloquear check-in por atraso' }).click();
      await conferir(dona, 'ajustes-cobranca');
      await botao(dona, 'Salvar regras').click();
      await ver(dona, 'Regras salvas.');
    });

    await passo('aplica o plano aos irmãos e a segunda cobrança sai com desconto', async () => {
      await dona.goto(`${base}/financeiro`);
      await dona.getByRole('button', { name: /^3 alunos ativos sem plano/ }).click();
      await conferir(dona, 'sem-plano');
      await dona.getByRole('button', { name: /Caio Lima/ }).filter({ visible: true }).last().click();
      for (const nome of ['Caio Lima', 'Bia Lima']) {
        await dona.goto(`${base}/alunos/${pessoa(nome)}`);
        await botao(dona, 'Aplicar plano').click();
        await dona.getByRole('radio', { name: /^Mensal livre/ }).click();
        await campo(dona, 'Primeiro vencimento').fill(sql(`select to_char(least(d, date_trunc('month', d)::date + 27), 'DD/MM/YYYY') from (select (now() at time zone 'America/Sao_Paulo')::date + 2 as d) x`));
        if (nome === 'Caio Lima') await conferir(dona, 'aplicar-plano');
        await botao(dona, 'Aplicar plano').last().click();
        await ver(dona, 'Plano aplicado.');
      }
      await conferir(dona, 'ficha-financeiro');
      igual(cobrancas(), '15000:aberta 12000:aberta');
    });

    await passo('a mãe vê o aviso e envia o comprovante', async () => {
      atual = mae;
      await mae.goto(base);
      await botao(mae, 'Ver pagamento de Bia Lima').click();
      await ver(mae, 'pix@demonstracao.local');
      await ver(mae, 'R$ 120,00');
      await conferir(mae, 'pagamento-familia');
      const escolha = mae.waitForEvent('filechooser');
      await botao(mae, 'Enviar comprovante').click();
      await (await escolha).setFiles({ name: 'pix.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
      await ver(mae, 'Comprovante enviado. A academia vai conferir.');
      await ver(mae, 'Em análise');
      igual(cobrancas(), '15000:aberta 12000:aberta');
      await mae.goto(`${base}/pagamentos`);
      await ver(mae, 'Para pagar');
      await conferir(mae, 'pagamentos-familia');
    });

    await passo('a recepção vê, mas só recebe depois de liberada', async () => {
      atual = rec;
      await rec.goto(`${base}/financeiro?grupo=comprovantes`);
      await rec.getByRole('button', { name: /^Marta Mãe/ }).filter({ visible: true }).last().click();
      await ver(rec, 'Comprovante para conferir');
      if (await botao(rec, 'Aprovar').count()) problemas.push('recepção vê Aprovar sem permissão');
      como(mail('fdona'), `select definir_permissao_papel('${ac()}', 'recepcao', 'cobrancas.receber', true)`);
      await rec.reload();
      const aba = rec.waitForEvent('popup');
      await botao(rec, 'Abrir comprovante').click();
      await (await aba).waitForURL(/comprovantes/);
      await conferir(rec, 'comprovante-fila');
      await botao(rec, 'Aprovar').click();
      await conferir(rec, 'comprovante-aprovar');
      await botao(rec, 'Confirmar pagamento').click();
      await ver(rec, 'Pagamento registrado.');
      igual(cobrancas(), '15000:aberta 12000:paga');
    });

    await passo('cobrança avulsa e recebimento em dinheiro', async () => {
      await rec.goto(`${base}/alunos/${pessoa('Davi Souza')}`);
      await botao(rec, 'Cobrança avulsa').click();
      await campo(rec, 'O que é').fill('Kimono');
      await campo(rec, 'Valor (R$)').pressSequentially('25000');
      await conferir(rec, 'cobranca-avulsa');
      await botao(rec, 'Criar cobrança').click();
      await ver(rec, 'Cobrança criada.');
      await rec.getByRole('button', { name: /^Kimono/ }).filter({ visible: true }).last().click();
      await botao(rec, 'Receber').click();
      await filtro(rec, 'Dinheiro').click();
      await conferir(rec, 'receber');
      await botao(rec, 'Confirmar pagamento').click();
      await ver(rec, 'R$ 250,00 em Dinheiro');
    });

    await passo('atraso soma multa e juros, avisa e bloqueia o check-in', async () => {
      sql(`update cobrancas set vencimento = (now() at time zone 'America/Sao_Paulo')::date - 30 where academia_id = '${ac()}' and numero = 1`);
      atual = dona;
      await dona.goto(`${base}/financeiro`);
      await ver(dona, 'R$ 154,50');
      await conferir(dona, 'financeiro');
      await dona.goto(`${base}/alunos/${pessoa('Caio Lima')}`);
      await ver(dona, 'Check-in bloqueado por atraso');
      await dona.getByRole('button', { name: /^Mensal livre/ }).filter({ visible: true }).last().click();
      await ver(dona, 'R$ 150,00 + multa de R$ 3,00 + juros de R$ 1,50');
      await conferir(dona, 'cobranca-atrasada');
      await botao(dona, 'Receber').click();
      await dona.getByRole('switch', { name: 'Dispensar multa e juros' }).click();
      await ver(dona, 'Entra R$ 150,00');
      await botao(dona, 'Confirmar pagamento').click();
      await ver(dona, 'Pagamento registrado.');
    });

    await passo('devolve uma parte e desfaz uma baixa errada', async () => {
      await botao(dona, 'Estornar').click();
      await campo(dona, 'Valor devolvido (R$)').fill('5000');
      await campo(dona, 'Motivo').fill('Aulas canceladas');
      await conferir(dona, 'estornar');
      await botao(dona, 'Registrar devolução').click();
      await ver(dona, 'Devolvida em parte');
      await dona.goto(`${base}/financeiro?grupo=pagas`);
      await ver(dona, 'R$ 470,00');
      await dona.getByRole('button', { name: /^Davi Souza/ }).filter({ visible: true }).last().click();
      await botao(dona, 'Estornar').click();
      await dona.getByRole('radio', { name: 'Baixa errada' }).click();
      await campo(dona, 'Motivo').fill('Lançado por engano');
      await botao(dona, 'Desfazer a baixa').click();
      await ver(dona, 'Baixa desfeita.');
      await botao(dona, 'Cancelar cobrança').click();
      await campo(dona, 'Motivo').fill('Desistiu do kimono');
      await botao(dona, 'Cancelar cobrança').last().click();
      await ver(dona, 'Cobrança cancelada.');
      igual(cobrancas(), '15000:estornada_parcial 12000:paga 25000:cancelada');
    });

    await passo('tudo fica no histórico, em frases', async () => {
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, /Cancelou a cobrança 3 de Davi Souza, R\$\s250,00/);
      await ver(dona, /Aplicou o plano de Bia Lima: Mensal livre, R\$\s150,00/);
      await ver(dona, /Criou o plano Mensal livre/);
      await ver(dona, 'Mudou as regras de cobrança');
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico com registro sem frase');
      await conferir(dona, 'historico-financeiro');
      await dona.goto(base);
      await ver(dona, 'Recebido no mês');
      await conferir(dona, 'inicio-financeiro');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
