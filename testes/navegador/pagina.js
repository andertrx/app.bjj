// Página de venda: leve, sem erro, sem sobra lateral, com os acessos certos e o preço que está no banco.
const { chromium, SITE, FOTOS, mail, sql, problemas, abrir, acessivel, criarConta, aceitar, ver, passo, fim } = require('./apoio');

const conferir = (certo, texto) => certo || problemas.push(texto);

(async () => {
  const navegador = await chromium.launch();
  let erro, p;
  try {
    await Promise.all([320, 390, 768, 1366].map((largura) => passo(`página inteira em ${largura}`, async () => {
      const q = await abrir(navegador, largura, largura < 700 ? 700 : 850);
      await q.emulateMedia({ reducedMotion: 'reduce' });
      await q.goto(SITE);
      await q.locator('#conta').waitFor();
      const sobra = await q.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      conferir(sobra <= 0, `${largura}: sobra lateral de ${sobra}`);
      const pequenos = await q.evaluate(() => [...document.querySelectorAll('a, button, summary')].filter((e) => e.offsetWidth && !e.closest('.pular') && getComputedStyle(e).visibility !== 'hidden').map((e) => [e.textContent.trim(), e.getBoundingClientRect()]).filter(([, r]) => r.height < 44).map(([t, r]) => `${t} ${Math.round(r.height)}`));
      conferir(pequenos.length === 0, `${largura}: alvos baixos: ${pequenos.join(', ')}`);
      await acessivel(q, `pagina-${largura}`);
      if (FOTOS) await q.screenshot({ path: `${FOTOS}/pagina-${largura}.png`, fullPage: true });
      await q.context().close();
    })));
    await passo('check-in, esportes e preço respondem ao toque', async () => {
      p = await abrir(navegador, 390, 844);
      await p.goto(SITE);
      await p.locator('#ck-aluno').click();
      await p.locator('#ck-prof').click();
      await ver(p, 'Presença confirmada');
      conferir((await p.locator('#ck-conta').textContent()) === '3', 'a contagem de presentes não subiu');
      await p.locator('#ck-refazer').click();
      await ver(p, 'Fazer check-in');
      for (const [nome, quantas] of [['Judô', 9], ['Muay thai', 16], ['Jiu-jitsu', 9]]) {
        await p.locator('.esportes').getByRole('button', { name: nome, exact: true }).click();
        conferir((await p.locator('#varal button').count()) === quantas, `${nome}: quantidade de faixas`);
      }
      for (const linha of sql(`select de || '|' || valor from faixas_preco order by de`).split('\n')) {
        const [de, valor] = linha.split('|').map(Number);
        await p.locator('#alunos').fill(String(Math.max(10, de)));
        await p.waitForTimeout(450);
        conferir((await p.locator('#valor').textContent()) === (valor / 100).toLocaleString('pt-BR'), `preço para ${de} alunos`);
      }
      await p.getByRole('button', { name: 'Menu' }).click();
      await p.getByRole('dialog').getByRole('link', { name: 'Área do aluno' }).click();
      await ver(p, 'Área do aluno');
      conferir((await p.getByRole('button', { name: 'Criar conta' }).count()) === 0, 'a área do aluno oferece criar conta');
    });
    await passo('a luta escolhida muda a frase, as telas e a parede, e o link do anúncio já abre nela', async () => {
      const q = await abrir(navegador, 390, 844);
      await q.goto(SITE);
      const confere = async (frase, tela, quantas, botao) => {
        conferir((await q.locator('h1').innerText()).replace(/\s+/g, ' ') === `Sua academia de ${frase}, do treino ao caixa.`, `${frase}: frase do topo`);
        conferir((await q.locator('[data-tela=graduacao]').getAttribute('src')).endsWith(`/graduacao${tela}.webp`), `${frase}: tela de graduação`);
        conferir(await q.evaluate(() => Promise.all([...document.querySelectorAll('[data-tela]')].map((i) => { i.loading = 'eager'; return i.decode().then(() => true, () => false); })).then((v) => v.every(Boolean))), `${frase}: imagem quebrada`);
        conferir((await q.locator('#varal button').count()) === quantas, `${frase}: parede`);
        conferir((await q.locator('.lutas [aria-pressed=true]').allInnerTexts()).join() === botao, `${frase}: botão marcado`);
      };
      await confere('luta', '', 9, '');
      for (const [nome, frase, tela, quantas, endereco] of [['Muay thai', 'muay thai', '-muay', 16, 'muay-thai'], ['Judô', 'judô', '-judo', 9, 'judo'], ['Jiu-jitsu', 'jiu-jitsu', '', 9, 'jiu-jitsu']]) {
        await q.locator('.lutas').getByRole('button', { name: nome }).click();
        await confere(frase, tela, quantas, nome);
        conferir(q.url().endsWith(`luta=${endereco}`), `${nome}: endereço`);
        await q.goto(`${SITE}/?luta=${endereco}`);
        await confere(frase, tela, quantas, nome);
        for (const largura of [320, 390, 768, 1366]) {
          await q.setViewportSize({ width: largura, height: 800 });
          conferir(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: sobra lateral em ${largura}`);
        }
        await q.setViewportSize({ width: 390, height: 844 });
        await q.emulateMedia({ reducedMotion: 'reduce' });
        await acessivel(q, `pagina-${endereco}`);
        await q.emulateMedia({ reducedMotion: 'no-preference' });
      }
      await q.goto(`${SITE}/?luta=outra`);
      await confere('luta', '', 9, '');
      await q.context().close();
    });
    await passo('professor e dono entram pelo mesmo lugar', async () => {
      const q = await abrir(navegador, 1366, 800);
      await q.goto(SITE);
      await q.getByRole('banner').getByRole('link', { name: 'Professor e dono' }).click();
      await ver(q, 'A mesma entrada para os dois. Cada um vê o que pode acessar.');
      await q.context().close();
    });
    await passo('testar grátis leva da conta ao cadastro da academia, e quem entrou não volta para a página de venda', async () => {
      await p.goto(SITE);
      await p.locator('.heroi').getByRole('link', { name: 'Testar grátis' }).click();
      await ver(p, 'Primeiro a sua conta. Em seguida, os dados da academia.');
      await criarConta(p, 'Nova Dona', mail('pg-dona'));
      await aceitar(p);
      await p.waitForURL(/\/criar-academia$/);
      await p.goto(SITE);
      await p.waitForURL(/\/inicio$/);
      await p.goto(`${SITE}/?site`);
      await ver(p, 'Sua academia');
    });
    await passo('aluno sem academia não vê a opção de criar uma', async () => {
      const q = await abrir(navegador, 390, 844);
      await q.goto(`${SITE}/entrar?area=aluno`);
      await ver(q, 'Área do aluno');
      await q.goto(`${SITE}/criar-conta`);
      await criarConta(q, 'Aluno Novo', mail('pg-aluno'));
      await aceitar(q);
      await ver(q, 'Falta ligar sua conta à academia.');
      conferir((await q.getByRole('button', { name: 'Criar minha academia' }).count()) === 0, 'aluno vê criar academia');
      await q.context().close();
    });
    await passo('a faixa em 3D desenha todas as cores, e sem placa de vídeo entra o desenho plano', async () => {
      const outro = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
      for (const [nav, endereco, em3d] of [[outro, '/?site&faixa=3d', true], [navegador, '/?site', false], [outro, '/?site&faixa=3d&luta=muay-thai', true], [navegador, '/?site&luta=muay-thai', false]]) {
        const q = await abrir(nav, 390, 844);
        await q.emulateMedia({ reducedMotion: 'reduce' });
        await q.goto(SITE + endereco);
        if (!em3d) { await q.addInitScript(() => { const pegar = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) { return tipo === 'webgl2' ? null : pegar.call(this, tipo, ...resto); }; }); await q.reload(); }
        if (em3d) conferir(await q.evaluate(() => !!window.criarFita()), 'o 3D não abriu');
        for (const cor of ['heroi', 'azul', 'roxa', 'marrom', 'preta']) {
          const tela = q.locator(`[data-faixa=${cor}]`);
          await tela.scrollIntoViewIfNeeded();
          await q.waitForTimeout(500);
          const pintados = await tela.evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((t, v, i) => t + (i % 4 === 3 && v > 200 ? 1 : 0), 0) / (c.width * c.height));
          conferir(pintados > 0.02, `faixa ${cor} vazia em ${endereco} (${em3d ? '3D' : 'plana'})`);
        }
        await q.context().close();
      }
      await outro.close();
    });
    await passo('sem a tabela, a página avisa em vez de inventar preço', async () => {
      const c = await navegador.newContext({ locale: 'pt-BR' });
      const q = await c.newPage();
      await q.route('**/rpc/precos_publicos', (r) => r.abort());
      await q.goto(SITE);
      await q.locator('#sem-preco').waitFor();
      conferir(!(await q.locator('#conta').isVisible()), 'mostrou preço sem ter a tabela');
      await c.close();
    });
  } catch (e) {
    erro = e;
  }
  // Aviso do simulador de placa de vídeo usado aqui; em placa de verdade a imagem não volta para a memória.
  for (let i = problemas.length - 1; i >= 0; i--) if (problemas[i].includes('GPU stall due to ReadPixels')) problemas.splice(i, 1);
  await fim(navegador, erro, p);
})();
