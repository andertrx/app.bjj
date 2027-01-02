// A mesma dona cria uma academia de judô e uma de muay thai, e cada uma nasce com a graduação do seu esporte.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const p = await abrir(navegador, 390, 844);
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const opcao = (nome) => p.getByRole('checkbox', { name: nome, exact: true }).filter({ visible: true }).last();
  const criar = async (nome, escolher, foto) => {
    await p.goto(`${SITE}/criar-academia`);
    await campo(p, 'Nome da academia').fill(nome);
    await campo(p, 'Cidade').fill('Recife');
    await campo(p, 'Telefone da academia').fill('81977770000');
    await escolher();
    await p.getByRole('switch', { name: /Você também dá aulas/ }).click();
    await conferir(p, foto);
    await botao(p, 'Criar academia').click();
    await p.waitForURL(/\/a\/[0-9a-f-]{36}$/);
    base = p.url();
  };
  const aluno = (nome, nasc) => {
    sql(`with n as (insert into pessoas (academia_id, nome, nascimento) values ('${ac()}', '${nome}', '${nasc}') returning id) insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), 1, '2024-01-01' from n`);
    sql(`insert into papel_permissoes values ('${ac()}', 'dono', 'graduacao.registrar', true) on conflict do nothing`);
    return sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  };
  try {
    await passo('sem escolher o esporte, não cria', async () => {
      await p.goto(`${SITE}/criar-conta`);
      await criarConta(p, 'Dora Dono', mail('edona'));
      await aceitar(p);
      await p.getByText('Como você quer começar?').waitFor();
      await p.goto(`${SITE}/criar-academia`);
      await botao(p, 'Criar academia').click();
      await ver(p, 'Escolha o esporte.');
    });
    await passo('judô nasce com as faixas da CBJ', async () => {
      await criar('Academia Demonstração Judô', () => opcao('Judô').click(), 'esporte-criar-judo');
      await p.goto(`${base}/ajustes/graduacao`);
      await ver(p, 'Começou com 16 ou mais');
      await ver(p, 'Branca ponta cinza');
      await conferir(p, 'esporte-judo-faixas');
      const id = aluno('Bia', '2019-05-01');
      await p.goto(`${base}/alunos/${id}`);
      await botao(p, 'Informar a faixa atual').click();
      await p.getByRole('radio', { name: /^Cinza ponta azul/ }).click();
      await conferir(p, 'esporte-judo-informar');
      await campo(p, 'Na faixa desde (opcional)').fill('01/01/2026');
      await botao(p, 'Salvar faixa').click();
      await ver(p, /Cumpre o exigido para a faixa azul/);
      await conferir(p, 'esporte-judo-aluno');
    });
    await passo('muay thai pede a escala e fala em corda', async () => {
      await criar('Academia Demonstração Muay', async () => {
        await opcao('Muay thai').click();
        await botao(p, 'Criar academia').click();
        await ver(p, 'Escolha a escala de cordas.');
        await opcao('CBMTT, com khans').click();
      }, 'esporte-criar-muay');
      await p.goto(`${base}/ajustes/graduacao`);
      await ver(p, 'Cordas e exigências');
      await ver(p, 'Ouro e prata, 16º khan');
      await conferir(p, 'esporte-muay-cordas');
      await p.getByRole('button', { name: /^Amarela e branca/ }).click();
      await campo(p, 'Nome da corda').waitFor();
      await conferir(p, 'esporte-muay-editar');
      const id = aluno('Leo', '1990-01-01');
      await p.goto(`${base}/alunos/${id}`);
      await ver(p, /A corda ainda não foi informada/);
      await botao(p, 'Informar a corda atual').click();
      await p.getByRole('radio', { name: /^Verde e branca/ }).click();
      await campo(p, 'Na corda desde (opcional)').fill('01/01/2026');
      await botao(p, 'Salvar corda').click();
      await ver(p, /Cumpre o exigido para a corda azul, 6º khan/);
      await conferir(p, 'esporte-muay-aluno');
      await botao(p, 'Graduar').click();
      await botao(p, 'Registrar graduação').click();
      await ver(p, /certificado/i);
      const cod = sql(`select codigo from graduacoes where academia_id = '${ac()}' and tipo = 'promocao'`);
      await p.goto(`${SITE}/c/${cod}`);
      await ver(p, 'Certificado de graduação em Muay thai');
      await ver(p, 'Corda azul, 6º khan');
      await conferir(p, 'esporte-muay-certificado');
    });
    await passo('com aluno graduado, não troca de esporte', async () => {
      await p.goto(`${base}/ajustes/graduacao`);
      await botao(p, 'Trocar o esporte').click();
      await opcao('Judô').click();
      await botao(p, 'Trocar esporte').click();
      await ver(p, 'Já há alunos graduados nesta academia. Para outro esporte, crie outra academia.');
      for (let i = problemas.length - 1; i >= 0; i--) if (/status of 400/.test(problemas[i])) problemas.splice(i, 1);
    });
    await passo('sem aluno, troca para a outra escala', async () => {
      await criar('Academia Demonstração Três', () => opcao('Jiu-jitsu').click(), 'esporte-criar-jiu');
      await p.goto(`${base}/ajustes/graduacao`);
      await botao(p, 'Trocar o esporte').click();
      await opcao('Muay thai').click();
      await opcao('CBMT, com pontas').click();
      await conferir(p, 'esporte-trocar');
      await botao(p, 'Trocar esporte').click();
      await ver(p, 'Preta ponta branca e vermelha');
      await conferir(p, 'esporte-cbmt-cordas');
      await p.goto(`${base}/ajustes/historico`);
      await ver(p, /Trocou o esporte da academia: Muay thai, CBMT/);
      await p.goto(`${SITE}/inicio`);
      await ver(p, /^Judô\. Dono/);
      await conferir(p, 'esporte-inicio');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, p);
})();
