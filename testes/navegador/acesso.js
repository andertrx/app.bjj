// Acesso, academia, equipe, permissões, central e minha conta. Uso: README, "Testar o fluxo completo".
const { chromium, fs, SITE, mail, problemas, sql, codigo, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dono = await abrir(navegador, 1366, 768);
  const gestor = await abrir(navegador, 390, 844);
  let atual = dono;
  let base = '';
  let link = '';
  let erro;
  try {
    await passo('entrar: erros e código inválido', async () => {
      await dono.goto(`${SITE}/inicio`);
      await botao(dono, 'Entrar').click();
      await ver(dono, 'Informe um e-mail válido.');
      await conferir(dono, 'entrar');
    });
    await passo('documentos e exclusão abertos a quem não entrou, como as lojas pedem', async () => {
      for (const [rota, titulo] of [['documentos/uso', 'Termos de uso'], ['documentos/privacidade', 'Política de privacidade'], ['excluir-conta', 'Excluir conta e dados']]) {
        await dono.goto(`${SITE}/${rota}`);
        await dono.getByRole('heading', { level: 1, name: titulo }).waitFor();
        if ((await dono.getByRole('heading', { level: 2 }).count()) < 3) problemas.push(`${rota} sem títulos`);
        await conferir(dono, rota.replace('/', '-'));
      }
      await botao(dono, 'Entrar para excluir').click();
      await botao(dono, 'Privacidade').click();
      await ver(dono, 'Política de privacidade');
      await botao(dono, 'Voltar').click();
      await botao(dono, 'Entrar').waitFor();
    });
    await passo('criar conta e aceitar termos', async () => {
      await botao(dono, 'Criar conta').click();
      await conferir(dono, 'criar-conta');
      await criarConta(dono, 'Dora Dono', mail('dono'));
      await conferir(dono, 'termos');
      await aceitar(dono);
      await ver(dono, 'Como você quer começar?');
      await conferir(dono, 'primeiro-acesso');
    });
    await passo('criar academia', async () => {
      await botao(dono, 'Criar minha academia').click();
      await botao(dono, 'Criar academia').click();
      await ver(dono, 'Informe o nome.');
      await dono.getByRole('checkbox', { name: 'Jiu-jitsu', exact: true }).click();
      await campo(dono, 'Nome da academia').fill('Academia Demonstração');
      await campo(dono, 'Cidade').fill('Recife');
      await campo(dono, 'Telefone da academia').fill('81999990000');
      await dono.getByRole('switch', { name: /Você também dá aulas/ }).click();
      await dono.getByRole('radio', { name: 'Azul' }).click();
      await conferir(dono, 'criar-academia');
      await botao(dono, 'Criar academia').click();
      await dono.waitForURL(/\/a\/[0-9a-f-]{36}$/);
      base = dono.url();
      await ver(dono, 'Deixe a academia pronta');
      await conferir(dono, 'inicio-dono');
    });
    await passo('logo, CNPJ e nome', async () => {
      await dono.goto(`${base}/ajustes/identidade`);
      const png = Buffer.from(await dono.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 200;
        const x = c.getContext('2d');
        x.fillStyle = '#123a8c';
        x.fillRect(0, 0, 200, 200);
        x.fillStyle = '#fff';
        x.fillRect(40, 85, 120, 30);
        return c.toDataURL('image/png').split(',')[1];
      }), 'base64');
      const [escolha] = await Promise.all([dono.waitForEvent('filechooser'), botao(dono, 'Escolher logo').click()]);
      await escolha.setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
      await botao(dono, 'Trocar logo').waitFor();
      await campo(dono, 'CNPJ (opcional)').fill('11.222.333/0001-82');
      await botao(dono, 'Salvar').click();
      await ver(dono, /CNPJ inválido/);
      await campo(dono, 'CNPJ (opcional)').fill('11.222.333/0001-81');
      await botao(dono, 'Salvar').click();
      await ver(dono, 'Identidade atualizada.');
      await conferir(dono, 'identidade');
    });
    await passo('unidades', async () => {
      await dono.goto(`${base}/ajustes/unidades`);
      await dono.getByText('Matriz').click();
      await campo(dono, 'Endereço').fill('Rua do Tatame, 10');
      await botao(dono, 'Salvar').click();
      await ver(dono, 'Rua do Tatame, 10');
      await botao(dono, 'Nova unidade').click();
      await campo(dono, 'Nome').fill('Filial Praia');
      await botao(dono, 'Salvar').click();
      await ver(dono, 'Filial Praia');
      await conferir(dono, 'unidades');
    });
    await passo('convite de gestor', async () => {
      await dono.goto(`${base}/equipe`);
      await botao(dono, 'Convidar').click();
      await campo(dono, 'E-mail da pessoa').fill(mail('gestor'));
      await dono.getByRole('switch', { name: /^Gestor/ }).click();
      await dono.getByRole('switch', { name: /^Professor/ }).click();
      await conferir(dono, 'convidar');
      await botao(dono, 'Criar convite').click();
      link = await dono.getByText(/\/convite\/\S+$/).filter({ visible: true }).first().innerText();
      await conferir(dono, 'convite-criado');
      await dono.keyboard.press('Escape');
      await ver(dono, mail('gestor'));
    });
    atual = gestor;
    await passo('gestor aceita pelo celular', async () => {
      await gestor.goto(link);
      await ver(gestor, /Função: Gestor/);
      await conferir(gestor, 'convite');
      await botao(gestor, 'Criar minha conta').click();
      await criarConta(gestor, 'Gil Gestor', mail('gestor'));
      await aceitar(gestor);
      await botao(gestor, 'Aceitar convite').click();
      await ver(gestor, /Sua função: Gestor/);
      await conferir(gestor, 'inicio-gestor');
      await gestor.goto(`${base}/ajustes`);
      await ver(gestor, 'Identidade');
      if (await gestor.getByText('Permissões', { exact: true }).count()) problemas.push('gestor vê o menu de permissões');
      await gestor.goto(`${base}/ajustes/permissoes`);
      await ver(gestor, /permissão|acesso/i);
      await conferir(gestor, 'sem-permissao');
    });
    atual = dono;
    await passo('dono bloqueia e o gestor perde na hora', async () => {
      await dono.goto(`${base}/ajustes/permissoes`);
      await ver(dono, /As mudanças valem na hora/);
      await dono.getByRole('switch', { name: /equipe/i }).first().waitFor();
      await conferir(dono, 'permissoes');
      await dono.getByRole('switch', { name: /equipe/i }).first().click();
      await ver(dono, /bloqueado para Gestor/);
      await gestor.goto(base);
      await ver(gestor, /Sua função/);
      if (await gestor.getByRole('link', { name: 'Equipe' }).count()) problemas.push('gestor ainda vê Equipe');
    });
    await passo('ficha da pessoa, exceção e histórico', async () => {
      await dono.goto(`${base}/equipe`);
      await dono.getByText('Gil Gestor').click();
      await ver(dono, 'Exceções para esta pessoa');
      await dono.getByRole('radio', { name: 'Liberado' }).filter({ visible: true }).first().click();
      await conferir(dono, 'ficha');
      await dono.goto(`${base}/ajustes/historico`);
      await ver(dono, /só para Gil Gestor/);
      await ver(dono, /Criou a academia/);
      await conferir(dono, 'historico');
    });
    await passo('central: só administrador, suspender e reativar', async () => {
      await dono.goto(`${SITE}/central`);
      await dono.waitForURL((u) => !u.pathname.includes('central'));
      sql(`insert into administradores_plataforma select id from contas where email = '${mail('dono')}'`);
      await dono.goto(`${SITE}/central`);
      await campo(dono, 'Buscar por academia, cidade ou dono').fill('dora');
      await ver(dono, 'Entraram nos últimos 30 dias');
      await conferir(dono, 'central');
      await dono.getByRole('button', { name: /^Academia Demonstração/ }).first().click();
      await ver(dono, '(81) 99999-0000');
      await ver(dono, mail('dono'));
      await conferir(dono, 'central-cliente');
      await botao(dono, 'Suspender academia').click();
      await botao(dono, 'Suspender').click();
      await ver(dono, 'Academia suspensa.');
      await gestor.goto(base);
      await ver(gestor, /Acesso suspenso/);
      await conferir(gestor, 'suspensa');
      await dono.goto(`${SITE}/central`);
      await campo(dono, 'Buscar por academia, cidade ou dono').fill('dora');
      await dono.getByRole('button', { name: /^Academia Demonstração/ }).first().click();
      await botao(dono, 'Reativar academia').click();
      await ver(dono, 'Academia reativada.');
    });
    await passo('preço do sistema: fim do teste, cobrança anotada, valor combinado e tabela', async () => {
      const id = base.split('/a/')[1].split('/')[0];
      // Academia de demonstração não entra nas contas; aqui ela vira cliente só para o teste.
      const faixas = sql("select jsonb_agg(f) from faixas_preco f");
      const abrir = async () => {
        await dono.goto(`${SITE}/central`);
        await campo(dono, 'Buscar por academia, cidade ou dono').fill(mail('dono'));
        await dono.getByRole('button', { name: /^Academia Demonstração, Dora|^Academia Demonstração/ }).last().click();
      };
      sql(`update academias set demonstracao = false where id = '${id}'`);
      try {
        await dono.goto(`${base}/ajustes`);
        await dono.getByText('Plano do sistema').click();
        await ver(dono, /Grátis até/);
        await ver(dono, 'Sua faixa');
        await conferir(dono, 'plano');
        await abrir();
        await ver(dono, /Depois, R\$\s79,00 por mês/);
        await botao(dono, 'Mudar preço ou período grátis').click();
        await botao(dono, 'Encerrar o período grátis agora').click();
        await conferir(dono, 'preco-academia');
        await botao(dono, 'Salvar preço').click();
        await ver(dono, 'Preço salvo.');
        await ver(dono, /O teste acabou. Crie a cobrança/);
        await conferir(dono, 'preco-pendente');
        await botao(dono, /Já cobro/).click();
        await ver(dono, 'Anotado.');
        await dono.getByText(/O teste acabou/).first().waitFor({ state: 'hidden' });
        await botao(dono, 'Mudar preço ou período grátis').click();
        await dono.getByRole('radio', { name: 'Combinado' }).click();
        await botao(dono, 'Salvar preço').click();
        await ver(dono, 'Informe o valor combinado.');
        await botao(dono, 'Usar plano anual').click();
        await conferir(dono, 'preco-combinado');
        await botao(dono, 'Salvar preço').click();
        await ver(dono, /Mude a cobrança de R\$\s79,00 para R\$\s65,83/);
        await dono.goto(`${base}/ajustes/plano`);
        await ver(dono, /Valor combinado até/);
        await dono.goto(`${SITE}/central`);
        await ver(dono, 'A receber por mês');
        await conferir(dono, 'central-precos');
        await botao(dono, 'Mudar tabela').click();
        await campo(dono, 'Faixa 2: a partir de quantos alunos').fill('0');
        await botao(dono, 'Salvar tabela').click();
        await ver(dono, 'Cada faixa precisa começar com mais alunos que a anterior.');
        await campo(dono, 'Faixa 2: a partir de quantos alunos').fill('60');
        await conferir(dono, 'tabela-precos');
        await botao(dono, 'Salvar tabela').click();
        await ver(dono, 'Tabela salva.');
        await ver(dono, '60 a 99 alunos');
        await gestor.goto(`${base}/ajustes`);
        await ver(gestor, 'Unidades');
        if (await gestor.getByText('Plano do sistema').count()) problemas.push('gestor vê o preço do sistema');
      } finally {
        sql(`update academias set demonstracao = true where id = '${id}'; delete from faixas_preco; insert into faixas_preco select (f ->> 'de')::int, (f ->> 'valor')::int from jsonb_array_elements('${faixas}') f`);
      }
    });
    atual = gestor;
    await passo('minha conta: nome, tema, baixar dados', async () => {
      await gestor.goto(`${base}/conta`);
      await campo(gestor, 'Seu nome').fill('Gil Silva');
      await botao(gestor, 'Salvar nome').click();
      await ver(gestor, 'Nome atualizado.');
      await gestor.getByRole('radio', { name: 'Claro' }).click();
      await conferir(gestor, 'conta-claro');
      const [arquivo] = await Promise.all([gestor.waitForEvent('download'), gestor.getByText('Baixar meus dados').click()]);
      if (!fs.readFileSync(await arquivo.path(), 'utf8').includes(mail('gestor'))) problemas.push('exportação sem os dados');
    });
    await passo('sair, recuperar senha e entrar', async () => {
      await gestor.getByText('Sair deste aparelho').click();
      await botao(gestor, 'Esqueci minha senha').click();
      await botao(gestor, 'Enviar código').waitFor();
      await campo(gestor, 'E-mail').fill(mail('gestor'));
      const quando = new Date(Date.now() - 500);
      await botao(gestor, 'Enviar código').click();
      await campo(gestor, 'Código').fill(await codigo(mail('gestor'), quando));
      await campo(gestor, 'Nova senha').fill('outra-senha-2');
      await conferir(gestor, 'nova-senha');
      await botao(gestor, 'Salvar senha').click();
      await ver(gestor, /Sua função/);
      await gestor.goto(`${base}/conta`);
      await gestor.getByText('Sair deste aparelho').click();
      await botao(gestor, 'Esqueci minha senha').waitFor();
      await campo(gestor, 'E-mail').fill(mail('gestor'));
      await campo(gestor, 'Senha').fill('outra-senha-2');
      await botao(gestor, 'Entrar').click();
      await ver(gestor, /Sua função/);
    });
    await passo('trocar a senha na conta pede a atual', async () => {
      await gestor.goto(`${base}/conta`);
      await gestor.getByText('Trocar senha').click();
      await campo(gestor, 'Nova senha').fill('terceira-senha-3');
      await botao(gestor, 'Salvar senha').click();
      await ver(gestor, 'Informe a senha atual.');
      await campo(gestor, 'Senha atual').fill('outra-senha-2');
      await conferir(gestor, 'trocar-senha');
      await botao(gestor, 'Salvar senha').click();
      await ver(gestor, /^Senha trocada/);
    });
    await passo('a entrada das folhas anima, e para com movimento reduzido', async () => {
      for (const reduzir of ['no-preference', 'reduce']) {
        await gestor.emulateMedia({ reducedMotion: reduzir });
        await gestor.goto(`${base}/conta`);
        await gestor.getByText('Trocar senha').waitFor();
        await gestor.evaluate(() => {
          window.entradas = [];
          document.addEventListener('animationstart', (e) => window.entradas.push(getComputedStyle(e.target).animationDuration), true);
        });
        await gestor.getByText('Trocar senha').click();
        await campo(gestor, 'Senha atual').waitFor();
        await gestor.waitForTimeout(300);
        const animou = (await gestor.evaluate(() => window.entradas)).includes('0.24s');
        if (animou !== (reduzir === 'no-preference')) problemas.push(`animação da folha com ${reduzir}: ${animou}`);
      }
    });
    await passo('sem internet avisa e permite tentar', async () => {
      await gestor.route('**/rest/v1/**', (r) => r.abort());
      const marca = problemas.length;
      await gestor.goto(base);
      // O início abre com o que estava salvo, e a parte que não estava oferece tentar de novo.
      await ver(gestor, /^Sem internet/);
      await botao(gestor, 'Tentar de novo').waitFor();
      await gestor.unroute('**/rest/v1/**');
      await botao(gestor, 'Tentar de novo').click();
      await ver(gestor, /Sua função/);
      // As falhas de rede provocadas acima aparecem no console de propósito.
      problemas.splice(marca, problemas.length, ...problemas.slice(marca).filter((x) => !x.includes('ERR_FAILED')));
    });
    await passo('excluir conta', async () => {
      await gestor.goto(`${base}/conta`);
      await botao(gestor, 'Excluir minha conta').click();
      await campo(gestor, 'Digite EXCLUIR para confirmar').fill('excluir');
      await conferir(gestor, 'excluir');
      const marca = problemas.length;
      await botao(gestor, 'Excluir minha conta').click();
      await botao(gestor, 'Entrar com código por e-mail').waitFor();
      // Ao sair, o servidor responde 403 porque o login acabou de ser apagado. É o esperado.
      problemas.splice(marca, problemas.length, ...problemas.slice(marca).filter((x) => !x.includes('status of 403')));
      if (sql(`select count(*) from auth.users where email = '${mail('gestor')}'`) !== '0') problemas.push('o login não foi apagado');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
