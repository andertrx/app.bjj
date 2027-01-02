// Tela de abertura, espera com a forma do conteúdo e entrada dos números. A rede é atrasada de propósito.
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium, SITE, FOTOS, mail, sql, problemas, abrir, acessivel, criarConta, aceitar, ver, passo, fim } = require('./apoio');

const BANCO = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const conferir = (certo, texto) => certo || problemas.push(texto);
const foto = (p, nome) => FOTOS && p.screenshot({ path: `${FOTOS}/${nome}.png` });
const visivel = (p) => p.evaluate(() => { const a = document.getElementById('abertura'); return !a.hidden && !a.classList.contains('fora'); });

(async () => {
  const navegador = await chromium.launch();
  let erro, p, ac;
  try {
    await passo('academia de demonstração', async () => {
      const contas = ['dona', 'professor', 'familia'];
      p = await abrir(navegador, 390, 844);
      await Promise.all(contas.map(async (papel, i) => {
        const q = i === 0 ? p : await abrir(navegador, 390, 844);
        await q.goto(`${SITE}/criar-conta`);
        await criarConta(q, { dona: 'Clara Martins', professor: 'Rafael Costa', familia: 'Paula Andrade' }[papel], mail(`ab-${papel}`));
        await aceitar(q);
        await ver(q, /Como você quer começar/);
      }));
      execFileSync('psql', [BANCO, '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `select ${contas.map((c) => `set_config('demo.${c}', '${mail(`ab-${c}`)}', false)`).join(', ')}`, '-f', path.join(__dirname, '../../supabase/demonstracao.sql')]);
      ac = sql(`select a.id from academias a join vinculos v on v.academia_id = a.id join auth.users u on u.id = v.conta_id where u.email = '${mail('ab-dona')}' limit 1`);
    });
    const estado = await p.context().storageState();
    const nova = async (largura, altura, opcoes = {}) => {
      const c = await navegador.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR', storageState: estado, ...opcoes });
      const q = await c.newPage();
      q.setDefaultTimeout(15000);
      q.on('console', (m) => ['error', 'warning'].includes(m.type()) && problemas.push(`console: ${m.text().slice(0, 200)}`));
      q.on('pageerror', (e) => problemas.push(`erro: ${e.message.slice(0, 200)}`));
      return q;
    };

    // Cada parte abre as próprias páginas: andam juntas.
    await Promise.all([
      passo('código demorando: a abertura aparece antes do app, e some quando a tela fica pronta', async () => {
        for (const [nome, w, h] of [['celular', 320, 640], ['computador', 1366, 768]]) {
          const q = await nova(w, h, { storageState: undefined });
          await q.route(/_expo.*\.js/, async (r) => { await new Promise((s) => setTimeout(s, 1200)); await r.continue().catch(() => undefined); });
          await q.goto(`${SITE}/entrar`, { waitUntil: 'commit' });
          await ver(q, 'Carregando');
          await q.waitForTimeout(900);
          conferir((await q.evaluate(() => document.getElementById('root').textContent)) === '', 'o app já tinha chegado: o teste não provou nada');
          await foto(q, `abertura-neutra-${nome}`);
          await q.locator('#abertura').waitFor({ state: 'hidden' });
          await ver(q, 'Entrar');
          await q.context().close();
        }
      }),
      passo('marca da academia na segunda visita, no tema escolhido', async () => {
        const q = await nova(390, 844);
        await q.goto(`${SITE}/a/${ac}`);
        await ver(q, 'Alunos ativos');
        for (const tema of ['claro', 'escuro']) {
          await q.evaluate((t) => localStorage.setItem('preferencias-visuais', JSON.stringify({ tema: t })), tema);
          await q.route(/_expo.*\.js/, async (r) => { await new Promise((s) => setTimeout(s, 1200)); await r.continue().catch(() => undefined); });
          await q.goto(`${SITE}/inicio`, { waitUntil: 'commit' });
          await q.waitForTimeout(1000);
          const nome = await q.locator('#abertura .nome').textContent();
          conferir(nome === sql(`select nome from academias where id = '${ac}'`), `abertura sem o nome da academia: "${nome}"`);
          await foto(q, `abertura-academia-${tema}`);
          await q.unroute(/_expo.*\.js/);
          await ver(q, 'Alunos ativos');
          await q.locator('#abertura').waitFor({ state: 'hidden' });
        }
        await q.context().close();
      }),
      passo('se o código não chega, explica e deixa tentar de novo', async () => {
        const q = await nova(320, 640, { storageState: undefined });
        let preso = true;
        await q.route(/_expo.*\.js/, (r) => (preso ? undefined : r.continue()));
        await q.goto(`${SITE}/entrar`, { waitUntil: 'commit' });
        await q.waitForTimeout(3000);
        conferir(!(await q.getByText('Está demorando').isVisible()), 'o aviso de demora apareceu cedo demais');
        await q.getByText('Está demorando mais que o normal').waitFor();
        await q.waitForTimeout(400);
        const caixa = await q.getByRole('link', { name: 'Tentar de novo' }).boundingBox();
        conferir(caixa.height >= 44 && caixa.y + caixa.height <= 640, `toque de tentar de novo: ${JSON.stringify(caixa)}`);
        await foto(q, 'abertura-demora');
        await q.evaluate(require('axe-core').source);
        const falhas = await q.evaluate(async () => (await window.axe.run('#abertura', { runOnly: ['wcag2a', 'wcag2aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 100)}`));
        falhas.forEach((f) => problemas.push(`acessibilidade abertura: ${f}`));
        preso = false;
        await q.getByRole('link', { name: 'Tentar de novo' }).click();
        await ver(q, 'Entrar');
        await q.context().close();
      }),
      passo('dados demorando: o lugar já está guardado e a tela não pula', async () => {
        for (const [rota, pronto, w] of [['', 'Alunos ativos', 390], ['', 'Alunos ativos', 1366], ['financeiro', 'Recebido no mês', 390], ['financeiro', 'Recebido no mês', 1366]]) {
          const q = await nova(w, 844, { reducedMotion: 'reduce' });
          await q.addInitScript(() => {
            window.pulos = [];
            new PerformanceObserver((l) => l.getEntries().forEach((e) => window.pulos.push([+e.value.toFixed(3), e.sources.map((s) => `${(s.node?.textContent ?? '').slice(0, 30)} ${Math.round(s.previousRect.y)}>${Math.round(s.currentRect.y)}`).slice(0, 3)]))).observe({ type: 'layout-shift', buffered: true });
          });
          // Cada resposta do painel chega numa hora.
          let n = 0;
          await q.route(/rpc\/(?!meu_acesso|registrar)/, async (r) => { const espera = 700 + (n++ % 5) * 250; await new Promise((s) => setTimeout(s, espera)); await r.continue().catch(() => undefined); });
          await q.goto(`${SITE}/a/${ac}/${rota}`);
          await q.locator('#abertura').waitFor({ state: 'hidden' });
          await q.waitForTimeout(150);
          await foto(q, `espera-${rota || 'inicio'}-${w}`);
          await ver(q, pronto);
          await q.waitForTimeout(2500);
          await foto(q, `pronto-${rota || 'inicio'}-${w}`);
          const pulos = await q.evaluate(() => window.pulos);
          const soma = pulos.reduce((s, x) => s + x[0], 0);
          console.log(`  ${rota || 'início'} ${w}px: salto ${soma.toFixed(3)}`, process.env.DETALHE ? JSON.stringify(pulos) : '');
          conferir(soma < 0.1, `a tela pulou em ${rota || 'início'} ${w}px: ${soma.toFixed(3)} ${JSON.stringify(pulos).slice(0, 400)}`);
          await acessivel(q, `${rota || 'início'} ${w}`);
          await q.context().close();
        }
      }),
      passo('números contam e barras sobem só na primeira vez; sem animação, já vêm prontos', async () => {
        const certo = sql(`select count(*) from alunos where academia_id = '${ac}' and situacao = 'ativo'`);
        const espiar = () => {
          window.lidos = [];
          const ler = () => {
            for (const b of document.querySelectorAll('[aria-label^="Alunos ativos:"]')) {
              const t = [...b.querySelectorAll('div')].find((d) => !d.children.length && /^\d+$/.test(d.textContent))?.textContent;
              if (t && window.lidos.at(-1) !== t) window.lidos.push(t);
            }
            requestAnimationFrame(ler);
          };
          requestAnimationFrame(ler);
        };
        for (const reducedMotion of ['no-preference', 'reduce']) {
          const q = await nova(1366, 900, { reducedMotion });
          await q.addInitScript(espiar);
          await q.goto(`${SITE}/a/${ac}`);
          await ver(q, 'Alunos ativos');
          await q.waitForTimeout(1500);
          const lidos = await q.evaluate(() => window.lidos);
          conferir(lidos.at(-1) === certo, `número final ${lidos.at(-1)}, no banco ${certo}`);
          conferir(reducedMotion === 'reduce' ? lidos.length === 1 : lidos.length > 2, `contagem com ${reducedMotion}: ${lidos.join(' ')}`);
          if (reducedMotion === 'no-preference') {
            await q.evaluate(() => (window.lidos = []));
            await q.getByRole('link', { name: 'Agenda', exact: true }).first().click();
            await q.waitForURL(/agenda/);
            await q.evaluate(() => (window.lidos = []));
            await q.getByRole('link', { name: 'Início', exact: true }).first().click();
            await ver(q, 'Alunos ativos');
            await q.waitForTimeout(900);
            const volta = await q.evaluate(() => window.lidos);
            conferir(volta.every((v) => v === certo), `contou de novo ao voltar: ${volta.join(' ')}`);
          }
          conferir(!(await visivel(q)), 'a abertura ficou por cima');
          await q.context().close();
        }
      }),
    ]);
    // Por último, porque encerra a sessão que as outras partes usam.
    await passo('ao sair, a marca sai junto: o aparelho pode ser de outra pessoa', async () => {
      const q = await nova(390, 844);
      await q.goto(`${SITE}/a/${ac}`);
      await q.waitForFunction(() => localStorage.getItem('copia:abertura') !== null);
      await q.goto(`${SITE}/conta`);
      await q.getByRole('button', { name: /Sair deste aparelho/ }).first().click();
      await q.waitForURL(/entrar/);
      await q.waitForFunction(() => localStorage.getItem('copia:abertura') === null);
      await q.context().close();
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, p);
})();
