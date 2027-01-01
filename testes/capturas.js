// Imagens das telas para as lojas, tiradas do app de verdade com a academia de demonstração. Uso: npm run capturas
const path = require('path');
const { chromium, SITE, fs, mail, sql, problemas, abrir, botao, criarConta, aceitar, ver, passo, fim } = require('./navegador/apoio');

const pasta = path.join(__dirname, '../lojas/imagens');
const { execFileSync } = require('child_process');
const APARELHOS = {
  'apple-iphone-6.9': { viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 }, // 1320 x 2868
  'apple-ipad-13': { viewport: { width: 1032, height: 1376 }, deviceScaleFactor: 2 }, // 2064 x 2752
  'google-celular': { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5 }, // 1080 x 1920
};

(async () => {
  const navegador = await chromium.launch();
  const paginas = {};
  let erro;
  let atual;
  try {
    await passo('três contas e a academia de demonstração', async () => {
      for (const [papel, nome] of [['dona', 'Clara Martins'], ['professor', 'Rafael Costa'], ['familia', 'Paula Andrade']]) {
        atual = paginas[papel] = await abrir(navegador, 440, 956);
        await atual.goto(`${SITE}/criar-conta`);
        await criarConta(atual, nome, mail(`demo-${papel}`));
        await aceitar(atual);
        await ver(atual, /Criar academia|Crie sua academia|academia/i);
      }
      execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `select set_config('demo.dona', '${mail('demo-dona')}', false), set_config('demo.professor', '${mail('demo-professor')}', false), set_config('demo.familia', '${mail('demo-familia')}', false)`, '-f', path.join(__dirname, '../supabase/demonstracao.sql')]);
    });
    const ac = sql(`select id from academias where demonstracao order by criado_em desc limit 1`);
    await passo('logo da academia', async () => {
      atual = paginas.dona;
      await atual.goto(`${SITE}/a/${ac}/ajustes/identidade`);
      const [escolha] = await Promise.all([atual.waitForEvent('filechooser'), botao(atual, 'Escolher logo').click()]);
      await escolha.setFiles(path.join(__dirname, '../assets/icone.png'));
      await botao(atual, 'Trocar logo').waitFor();
    });
    const aluno = (n) => sql(`select id from pessoas where academia_id = '${ac}' and nome = '${n}'`);
    const aula = sql(`select a.id from aulas a join turmas t on t.id = a.turma_id where a.academia_id = '${ac}' and a.data < current_date and t.nome = 'Avançado' order by a.data desc limit 1`);
    const telas = [
      ['1-inicio-da-academia', 'dona', ''],
      ['2-chamada', 'professor', `chamada/${aula}`],
      ['3-graduacao', 'professor', 'graduacao'],
      ['4-financeiro', 'dona', 'financeiro'],
      ['5-agenda', 'professor', 'agenda'],
      ['6-familia', 'familia', `familia/${aluno('Lucas Andrade')}`],
      ['7-eventos', 'familia', 'eventos'],
    ];
    for (const [aparelho, config] of Object.entries(APARELHOS))
      await passo(aparelho, async () => {
        const destino = path.join(pasta, aparelho);
        fs.rmSync(destino, { recursive: true, force: true });
        fs.mkdirSync(destino, { recursive: true });
        await Promise.all(
          Object.keys(paginas).map(async (papel) => {
            const c = await navegador.newContext({ ...config, reducedMotion: 'reduce', locale: 'pt-BR', colorScheme: 'light', storageState: await paginas[papel].context().storageState() });
            const p = await c.newPage();
            p.setDefaultTimeout(8000);
            p.on('console', (m) => ['error', 'warning'].includes(m.type()) && problemas.push(`console ${p.url()}: ${m.text().slice(0, 200)}`));
            for (const [nome, de, rota] of telas.filter((t) => t[1] === papel)) {
              atual = p;
              await p.goto(`${SITE}/a/${ac}/${rota}`);
              await p.getByRole('heading', { level: 1 }).filter({ visible: true }).first().waitFor();
              await p.waitForFunction(() => !document.querySelector('[aria-label="Carregando"]'));
              await p.waitForTimeout(400);
              if (!p.url().includes(ac)) problemas.push(`saiu da academia: ${rota} (${de})`);
              if (await p.getByText(/^(Não deu certo|Sem internet|Você não tem permissão)/).filter({ visible: true }).count()) problemas.push(`tela com erro: ${rota} (${de})`);
              // JPEG: sem transparência, como a Apple exige, e bem menor.
              await p.screenshot({ path: path.join(destino, `${nome}.jpg`), type: 'jpeg', quality: 90 });
            }
            await c.close();
          }),
        );
      });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
