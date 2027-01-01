// Professor no financeiro: fechado de início, liberado em partes pela dona, e a dona que também vira professora.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const prof = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const some = async (p, texto) => {
    if (await p.getByText(texto, { exact: true }).filter({ visible: true }).count()) problemas.push(`não devia aparecer: ${texto}`);
  };
  const liberar = async (titulo, opcao) => {
    await dona.getByRole('radiogroup', { name: titulo }).getByRole('radio', { name: opcao }).click();
    await dona.getByRole('radiogroup', { name: titulo }).getByRole('radio', { name: opcao, checked: true }).waitFor();
  };
  const ficha = async (nome) => {
    atual = dona;
    await dona.goto(`${base}/equipe`);
    await dona.getByRole('button', { name: new RegExp(`^${nome}`) }).filter({ visible: true }).first().click();
  };
  try {
    await passo('academia com professor, aluno e uma mensalidade', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('odona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('odona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      atual = prof;
      await prof.goto(`${SITE}/convite/${como(mail('odona'), `select criar_convite('${ac()}', '${mail('oprof')}', '{professor}')`)}`);
      await botao(prof, 'Criar minha conta').click();
      await criarConta(prof, 'Paulo Professor', mail('oprof'));
      await aceitar(prof);
      await botao(prof, 'Aceitar convite').click();
      await prof.waitForURL(base);
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) values ('${ac()}', 'Davi Souza', '1992-01-01') returning id)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), 1, '2025-01-01' from n`);
      como(mail('odona'), `select criar_cobranca(id, id, current_date + 5, 'Mensalidade', 15000) from pessoas where academia_id = '${ac()}' and nome = 'Davi Souza'`);
    });

    await passo('o professor começa sem financeiro', async () => {
      await prof.goto(`${base}/ajustes`);
      await ver(prof, 'Turmas');
      await some(prof, 'Financeiro');
      await prof.goto(`${base}/financeiro`);
      await ver(prof, 'Você não tem acesso a esta área');
      await some(prof, 'Davi Souza');
    });

    await passo('a dona libera só as mensalidades para ele', async () => {
      await ficha('Paulo Professor');
      await liberar('Ver e criar cobranças', 'Liberado');
      await liberar('Receber e avaliar comprovantes', 'Liberado');
      await conferir(dona, 'ficha-professor');
    });

    await passo('ele recebe a mensalidade no celular, sem ver o faturamento', async () => {
      atual = prof;
      await prof.goto(`${base}/financeiro?grupo=abertas`);
      await ver(prof, 'Davi Souza');
      await some(prof, 'Recebido');
      await some(prof, 'Despesas');
      await some(prof, 'Relatório do mês');
      await conferir(prof, 'financeiro-professor');
      await prof.getByRole('button', { name: /^Davi Souza/ }).filter({ visible: true }).last().click();
      await botao(prof, 'Receber').click();
      await prof.getByRole('checkbox', { name: 'Pix' }).filter({ visible: true }).last().click();
      await botao(prof, 'Confirmar pagamento').click();
      await ver(prof, 'Pagamento registrado.');
      await some(prof, 'Estornar');
      if (sql(`select situacao from cobrancas where academia_id = '${ac()}'`) !== 'paga') throw new Error('a cobrança não ficou paga');
      await prof.goto(`${base}/financeiro/relatorio`);
      await ver(prof, 'Você não tem acesso a esta área');
    });

    await passo('só o caixa: o menu aparece e abre o que foi liberado', async () => {
      await ficha('Paulo Professor');
      await liberar('Ver e criar cobranças', 'Padrão');
      await liberar('Receber e avaliar comprovantes', 'Padrão');
      await liberar('Abrir e fechar o próprio caixa', 'Liberado');
      atual = prof;
      await prof.goto(base);
      await prof.getByRole('link', { name: 'Financeiro' }).or(prof.getByRole('button', { name: 'Financeiro', exact: true })).or(prof.getByRole('tab', { name: 'Financeiro' })).filter({ visible: true }).first().click();
      await ver(prof, 'Abrir, conferir e fechar o dinheiro');
      await some(prof, 'Davi Souza');
      await some(prof, 'Despesas');
      await conferir(prof, 'financeiro-so-caixa');
      await prof.getByText('Caixa', { exact: true }).filter({ visible: true }).first().click();
      await ver(prof, /[Aa]brir/);
    });

    await passo('a dona também dá aulas: marca Professor nela mesma e pode graduar', async () => {
      await ficha('Dora Dono');
      await dona.getByRole('switch', { name: /^Professor/ }).filter({ visible: true }).last().click();
      await botao(dona, 'Salvar funções').click();
      await dona.waitForTimeout(600);
      const papeis = sql(`select string_agg(papel::text, ',' order by papel) from vinculo_papeis p join vinculos v on v.id = p.vinculo_id join contas c on c.id = v.conta_id where v.academia_id = '${ac()}' and c.email = '${mail('odona')}'`);
      if (papeis !== 'dono,professor') throw new Error(`funções: ${papeis}`);
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
