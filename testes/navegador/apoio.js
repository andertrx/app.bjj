// Apoio dos roteiros de navegador. Endereços fixos desta máquina: nunca toca num projeto remoto.
const { execFileSync } = require('child_process');
const fs = require('fs');
const { chromium } = require('playwright');
const axe = require('axe-core').source;

const SITE = 'http://localhost:4173';
const CORREIO = 'http://127.0.0.1:54324';
const BANCO = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const FOTOS = process.env.FOTOS;
// Com o número do processo: dois roteiros podem começar no mesmo milissegundo.
const vez = Date.now().toString(36) + process.pid.toString(36);
const mail = (n) => `${n}-${vez}@teste.local`;
const problemas = [];
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
const sql = (q) => execFileSync('psql', [BANCO, '-qAt', '-c', q]).toString().trim();

async function codigo(para, depoisDe) {
  for (let i = 0; i < 40; i++) {
    const r = await (await fetch(`${CORREIO}/api/v1/search?query=${encodeURIComponent(`to:"${para}"`)}`)).json();
    const m = r.messages.find((x) => new Date(x.Created) >= depoisDe);
    if (m) {
      const { Text, HTML } = await (await fetch(`${CORREIO}/api/v1/message/${m.ID}`)).json();
      const achado = (Text + HTML.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')).match(/(?<![\d#])\d{6}(?!\d)/);
      if (achado) return achado[0];
    }
    await new Promise((s) => setTimeout(s, 250));
  }
  throw new Error(`nenhum e-mail para ${para}`);
}

async function abrir(navegador, largura, altura) {
  const c = await navegador.newContext({ viewport: { width: largura, height: altura }, reducedMotion: 'reduce', locale: 'pt-BR', acceptDownloads: true });
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && problemas.push(`console ${new URL(p.url()).pathname}: ${m.text().slice(0, 200)}`));
  p.on('pageerror', (e) => problemas.push(`erro ${p.url()}: ${e.message.slice(0, 200)}`));
  return p;
}

/** Leitor de tela, contraste e nomes: as regras automáticas do WCAG 2.2 AA. */
async function acessivel(p, nome) {
  await p.evaluate(axe);
  const achados = await p.evaluate(async () => {
    // Fora: a regra experimental de rótulo, que erra com texto em várias linhas (a nossa vem abaixo), e as páginas de terceiros.
    const r = await window.axe.run(document, { iframes: false, rules: { 'label-content-name-mismatch': { enabled: false } }, runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] });
    const puro = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const nomes = [...document.querySelectorAll('[aria-label]:is(button,a,[role=button],[role=link],[role=radio],[role=switch],[role=checkbox])')].filter((e) => e.offsetWidth).flatMap((e) => {
      const visivel = [...e.querySelectorAll('div,span')].find((x) => !x.children.length && !x.closest('[aria-hidden=true]') && puro(x.textContent));
      return visivel && !puro(e.ariaLabel).includes(puro(visivel.textContent)) ? [`nome "${e.ariaLabel}" não diz o que se lê: "${visivel.textContent}"`] : [];
    });
    return nomes.concat(r.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${(n.any[0] ?? n.all[0] ?? n.none[0])?.message.slice(0, 150)} em ${n.html.replace(/ (class|style)="[^"]*"/g, '').slice(0, 130)}`)));
  });
  // Uma folha embaixo de outra perde o papel de diálogo de propósito, na biblioteca da web.
  achados.filter((a) => !a.includes('aria-modal=')).forEach((a) => problemas.push(`acessibilidade ${nome}: ${a}`));
}

/** Confere a tela atual em várias larguras: nada cortado, toque com pelo menos 44 px e acessibilidade. */
async function conferir(p, nome) {
  const antes = p.viewportSize();
  for (const [w, h] of [[320, 640], [390, 844], [820, 1180], [1366, 768]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(120);
    const achados = await p.evaluate(() => {
      const r = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) r.push('rolagem lateral');
      for (const e of document.querySelectorAll('button,a,input,[role=button],[role=link],[role=radio],[role=switch]')) {
        const b = e.getBoundingClientRect();
        if (!b.width || e.closest('[aria-hidden=true]')) continue;
        if (b.right > innerWidth + 1 || b.left < -1) r.push(`cortado: ${e.ariaLabel || e.textContent}`);
        if (b.height < 43.5 || b.width < 43.5) r.push(`toque ${Math.round(b.width)}x${Math.round(b.height)}: ${e.ariaLabel || e.textContent}`);
      }
      return r;
    });
    achados.forEach((a) => problemas.push(`${nome} ${w}px: ${a}`));
    if (w === 390 || w === 1366) await acessivel(p, `${nome} ${w}px`);
    if (FOTOS && w !== 820) await p.screenshot({ path: `${FOTOS}/${nome}-${w}.png` });
  }
  await p.setViewportSize(antes);
}

const botao = (p, nome, exact = true) => p.getByRole('button', { name: nome, exact }).filter({ visible: true }).last();
const campo = (p, nome) => p.getByLabel(nome, { exact: true }).filter({ visible: true }).last();
const ver = (p, texto) => p.getByText(texto).filter({ visible: true }).first().waitFor();

async function criarConta(p, nome, email) {
  await campo(p, 'Seu nome').fill(nome);
  await campo(p, 'E-mail').fill(email);
  await campo(p, 'Senha').fill('senha-forte-1');
  const quando = new Date(Date.now() - 1000);
  await botao(p, 'Criar conta').click();
  await campo(p, 'Código').fill(await codigo(email, quando));
  await ver(p, 'Antes de começar');
}
async function aceitar(p) {
  await p.getByRole('switch', { name: /Li e aceito/ }).click();
  await botao(p, 'Continuar').click();
  // Só segue com o aceite gravado: os roteiros vão direto ao banco depois daqui.
  await p.getByRole('switch', { name: /Li e aceito/ }).waitFor({ state: 'detached' });
}
const passo = async (nome, f) => {
  await f();
  console.log('ok', nome);
};


async function fim(navegador, erro, pagina) {
  if (erro) {
    console.log('PAROU:', erro.message.split('\n').slice(0, 4).join(' | '), 'em', pagina.url());
    await pagina.screenshot({ path: `${FOTOS || '.'}/falha-${vez}.png` });
  }
  await navegador.close();
  [...new Set(problemas)].forEach((x) => console.log('PROBLEMA', x));
  process.exitCode = erro || problemas.length ? 1 : 0;
  if (!process.exitCode) console.log('fluxo completo, sem problemas');
}

module.exports = { chromium, fs, SITE, FOTOS, mail, problemas, sql, codigo, abrir, acessivel, conferir, botao, campo, ver, criarConta, aceitar, passo, fim };
