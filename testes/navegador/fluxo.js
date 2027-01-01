// Percorre o sistema como dono, gestor e administrador, no navegador, contra o Supabase LOCAL.
// Uso: veja "Testar o fluxo completo" no README. Recusa qualquer endereço que não seja desta máquina.
const { execFileSync } = require('child_process');
const fs = require('fs');
const { chromium } = require('playwright');

const SITE = 'http://localhost:4173';
const CORREIO = 'http://127.0.0.1:54324';
const BANCO = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const FOTOS = process.env.FOTOS;
const vez = Date.now().toString(36);
const mail = (n) => `${n}-${vez}@teste.local`;
const problemas = [];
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

/** Confere a tela atual em várias larguras: nada cortado e toque com pelo menos 44 px. */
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
}
const passo = async (nome, f) => {
  await f();
  console.log('ok', nome);
};

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const navegador = await chromium.launch();
  const dono = await abrir(navegador, 1366, 768);
  const gestor = await abrir(navegador, 390, 844);
  let atual = dono;
  let base = '';
  let link = '';
  try {
    await passo('entrar: erros e código inválido', async () => {
      await dono.goto(SITE);
      await botao(dono, 'Entrar').click();
      await ver(dono, 'Informe um e-mail válido.');
      await conferir(dono, 'entrar');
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
      await campo(dono, 'Nome da academia').fill('Academia Demonstração');
      await campo(dono, 'Cidade').fill('Recife');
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
      await campo(dono, 'Buscar por nome ou cidade').fill('demonstracao');
      await conferir(dono, 'central');
      await dono.getByText('Academia Demonstração').first().click();
      await botao(dono, 'Suspender academia').click();
      await botao(dono, 'Suspender').click();
      await ver(dono, 'Academia suspensa.');
      await gestor.goto(base);
      await ver(gestor, /Acesso suspenso/);
      await conferir(gestor, 'suspensa');
      await dono.goto(`${SITE}/central`);
      await dono.getByText('Academia Demonstração').first().click();
      await botao(dono, 'Reativar academia').click();
      await ver(dono, 'Academia reativada.');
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
    await passo('sem internet avisa e permite tentar', async () => {
      await gestor.route('**/rest/v1/**', (r) => r.abort());
      const marca = problemas.length;
      await gestor.goto(base);
      await ver(gestor, 'Sem internet');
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
    console.log('PAROU:', e.message.split('\n').slice(0, 4).join(' | '), 'em', atual.url());
    await atual.screenshot({ path: `${FOTOS || '.'}/falha.png` });
    process.exitCode = 1;
  }
  await navegador.close();
  [...new Set(problemas)].forEach((x) => console.log('PROBLEMA', x));
  if (problemas.length) process.exitCode = 1;
  else if (!process.exitCode) console.log('fluxo completo, sem problemas');
})();
