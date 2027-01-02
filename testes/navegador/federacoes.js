// Federação do aluno: a equipe cadastra à mão, o aluno preenche pelo celular, a equipe confere, e cada esporte vê a sua lista.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rui = await abrir(navegador, 390, 844);
  let atual = dona;
  let base = '';
  let ficha = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const opcao = (p, nome) => p.getByRole('button', { name: nome }).filter({ visible: true }).last();
  const criar = (nome, esporte, sistema) => como(mail('fdona'), `select criar_academia('${nome}', 'Recife', '#22b196', 'Centro', p_esporte => '${esporte}'${sistema ? `, p_sistema => '${sistema}'` : ''})`);
  const cadastrar = async (nome) => {
    await dona.goto(`${base}/alunos/novo`);
    await campo(dona, 'Nome completo').fill(nome);
    await campo(dona, 'Nascimento').fill('01/01/1990');
    await campo(dona, 'Telefone').fill('81999990000');
    await botao(dona, 'Cadastrar aluno').click();
    await dona.waitForURL(/\/alunos\/[0-9a-f-]{36}$/);
    await ver(dona, `${nome.split(' ')[0]} tem registro em alguma federação?`);
  };
  try {
    await passo('cadastro manual abre a ficha com a pergunta', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('fdona'));
      await aceitar(dona);
      base = `${SITE}/a/${criar('Academia Demonstração', 'jiu_jitsu')}`;
      await cadastrar('Rui Lima');
      ficha = dona.url();
      await conferir(dona, 'federacao-pergunta');
    });
    await passo('a equipe escolhe só entre as do jiu-jitsu', async () => {
      await botao(dona, 'Adicionar federação').click();
      await ver(dona, 'Nacionais e internacionais');
      await opcao(dona, /^IBJJF/).waitFor();
      if (await dona.getByText(/Judô|Muay/).filter({ visible: true }).count()) problemas.push('a lista do jiu-jitsu mostrou outro esporte');
      await conferir(dona, 'federacao-lista');
      await dona.getByLabel('Buscar por sigla, nome ou estado').fill('sao paulo');
      await opcao(dona, /^FPJJI/).waitFor();
      if (await opcao(dona, /^FPJJ Fed|^IBJJF/).count() > 1) problemas.push('a busca não filtrou');
      await opcao(dona, /^FPJJI/).click();
      await campo(dona, 'Número de registro').fill('SP-10');
      await campo(dona, 'Validade (opcional)').fill('31/02/2027');
      await botao(dona, 'Salvar federação').click();
      await ver(dona, 'Validade: use o formato dia/mês/ano.');
      await campo(dona, 'Validade (opcional)').fill('01/03/2020');
      await conferir(dona, 'federacao-formulario');
      await botao(dona, 'Salvar federação').click();
      await ver(dona, 'Registro SP-10, venceu em 01/03/2020');
      await ver(dona, 'Vencido');
    });
    await passo('o aluno entra pelo convite e preenche a dele', async () => {
      const convite = como(mail('fdona'), `select convidar_pessoa('${ficha.split('/').pop()}', '${mail('frui')}')`);
      atual = rui;
      await rui.goto(`${SITE}/convite/${convite}`);
      await botao(rui, 'Criar minha conta').click();
      await criarConta(rui, 'Rui Lima', mail('frui'));
      await aceitar(rui);
      await botao(rui, 'Aceitar convite').click();
      await rui.waitForURL((u) => u.pathname.startsWith('/a/'));
      await rui.goto(`${base}/familia/${ficha.split('/').pop()}`);
      await botao(rui, 'Adicionar outra federação').click();
      await opcao(rui, /^IBJJF/).waitFor();
      if (await rui.getByRole('dialog').getByRole('button', { name: /^FPJJI/ }).count()) problemas.push('ofereceu uma que já está no cadastro');
      await opcao(rui, /^IBJJF/).click();
      await campo(rui, 'Número de registro').fill('123456');
      await botao(rui, 'Salvar federação').click();
      await ver(rui, 'Registro 123456');
      await ver(rui, 'A conferir');
    });
    await passo('outra, escrita à mão', async () => {
      await botao(rui, 'Adicionar outra federação').click();
      await opcao(rui, /^Outra federação Não está/).click();
      await botao(rui, 'Salvar federação').click();
      await ver(rui, 'Escreva o nome da federação.');
      await campo(rui, 'Nome da federação').fill('ibjjf');
      await botao(rui, 'Salvar federação').click();
      await ver(rui, 'Esta federação já está no cadastro.');
      // A recusa do servidor é o que se espera aqui.
      const i = problemas.findIndex((x) => x.includes('400 (Bad Request)'));
      if (i >= 0) problemas.splice(i, 1);
      await campo(rui, 'Nome da federação').fill('Liga do Bairro');
      await conferir(rui, 'federacao-outra');
      await botao(rui, 'Salvar federação').click();
      await ver(rui, 'Sem número ainda');
      await conferir(rui, 'federacao-aluno');
    });
    await passo('a equipe confere; o aluno troca o número e a marca sai', async () => {
      atual = dona;
      await dona.goto(ficha);
      await opcao(dona, /^IBJJF/).click();
      await conferir(dona, 'federacao-conferir');
      await botao(dona, 'Marcar como conferido').click();
      await ver(dona, 'Conferido pela academia');
      await conferir(dona, 'federacao-equipe');
      atual = rui;
      await rui.reload();
      await ver(rui, 'Conferido pela academia');
      await opcao(rui, /^IBJJF/).click();
      await campo(rui, 'Número de registro').waitFor();
      if (await botao(rui, 'Tirar a marca de conferido').count()) problemas.push('o aluno viu o botão de conferir');
      await campo(rui, 'Número de registro').fill('654321');
      await ver(rui, /sai a marca de conferido/);
      await botao(rui, 'Salvar federação').click();
      await ver(rui, 'Registro 654321');
      if (await rui.getByText('Conferido pela academia').filter({ visible: true }).count()) problemas.push('a marca ficou com o número novo');
    });
    await passo('retirar', async () => {
      await opcao(rui, /^Liga do Bairro/).click();
      await botao(rui, 'Retirar federação').click();
      await ver(rui, 'Retirar Liga do Bairro?');
      await botao(rui, 'Retirar').click();
      await ver(rui, 'Federação retirada.');
      if (sql(`select count(*) from registros_federacao where academia_id = '${ac()}'`) !== '2') problemas.push('não apagou no banco');
    });
    atual = dona;
    for (const [nome, esporte, sistema, tem, naoTem] of [['Judô', 'judo', '', /^CBJ/, /^IBJJF|^CBMTT/], ['Muay', 'muay_thai', 'cbmtt', /^CBMTT/, /^IBJJF|^CBJ/]]) {
      await passo(`${nome}: só as do esporte`, async () => {
        base = `${SITE}/a/${criar(`Academia Demonstração ${nome}`, esporte, sistema)}`;
        await cadastrar('Bia Rocha');
        await botao(dona, 'Adicionar federação').click();
        await opcao(dona, tem).waitFor();
        if (await opcao(dona, naoTem).count()) problemas.push(`${nome} mostrou outro esporte`);
        await conferir(dona, `federacao-${esporte}`);
      });
    }
    await passo('histórico em português', async () => {
      base = ficha.split('/alunos/')[0];
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, 'Retirou uma federação de Rui Lima');
      await ver(dona, 'Mudou a conferência da federação de Rui Lima');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
