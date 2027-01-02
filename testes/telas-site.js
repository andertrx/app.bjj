// Telas reais mostradas na página de venda, tiradas da academia de demonstração. Uso: npm run telas-site
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium, SITE, mail, sql, abrir, criarConta, aceitar, ver } = require('./navegador/apoio');

const pasta = path.join(__dirname, '../site/telas');
const BANCO = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const contas = { dona: 'Clara Martins', professor: 'Rafael Costa', familia: 'Paula Andrade', aluna: 'Isabela Rocha' };

(async () => {
  const navegador = await chromium.launch();
  const p = {};
  await Promise.all(Object.entries(contas).map(async ([papel, nome]) => {
    const q = (p[papel] = await abrir(navegador, 390, 844));
    await q.goto(`${SITE}/criar-conta`);
    await criarConta(q, nome, mail(`ts-${papel}`));
    await aceitar(q);
    await ver(q, /Como você quer começar/);
  }));
  execFileSync('psql', [BANCO, '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `select ${['dona', 'professor', 'familia'].map((c) => `set_config('demo.${c}', '${mail(`ts-${c}`)}', false)`).join()}`, '-f', path.join(__dirname, '../supabase/demonstracao.sql')]);
  const conta = `(select id from contas where email = '${mail('ts-aluna')}')`;
  const ac = sql(`select v.academia_id from vinculos v join contas c on c.id = v.conta_id where c.email = '${mail('ts-dona')}'`);
  const aluna = sql(`select id from pessoas where academia_id = '${ac}' and nome = 'Isabela Rocha'`);
  sql(`begin; set local session_replication_role = replica;
    update academias set nome = 'Academia Exemplo', cor = '#ef6537' where id = '${ac}';
    update pessoas set conta_id = ${conta} where id = '${aluna}';
    insert into vinculos (academia_id, conta_id) values ('${ac}', ${conta}) on conflict do nothing;
    insert into vinculo_papeis (academia_id, vinculo_id, papel) select '${ac}', id, 'aluno' from vinculos where academia_id = '${ac}' and conta_id = ${conta};
    commit;`);
  const aula = sql(`select a.id from aulas a join turmas t on t.id = a.turma_id where a.academia_id = '${ac}' and a.data < current_date and t.nome = 'Avançado' order by a.data desc limit 1`);
  const telas = [
    ['inicio-dono', 'dona', '', 390, 844], ['risco', 'dona', 'retencao', 390, 844], ['interessados', 'dona', 'interessados', 390, 844],
    ['chamada', 'professor', `chamada/${aula}`, 390, 844], ['inicio-professor', 'professor', '', 390, 844], ['graduacao', 'professor', 'graduacao', 390, 844],
    ['inicio-aluno', 'aluna', '', 390, 844], ['ficha-aluno', 'aluna', `familia/${aluna}`, 390, 844], ['treinos-aluno', 'aluna', `familia/${aluna}/treinos`, 390, 844],
    ['painel', 'dona', '', 1440, 900], ['financeiro', 'dona', 'financeiro', 1440, 900],
  ];
  const estados = Object.fromEntries(await Promise.all(Object.entries(p).map(async ([k, q]) => [k, await q.context().storageState()])));
  const fila = [...telas];
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let t = fila.shift(); t; t = fila.shift()) {
      const [nome, papel, rota, width, height] = t;
      const c = await navegador.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'pt-BR', storageState: estados[papel], colorScheme: 'light' });
      const q = await c.newPage();
      await q.goto(`${SITE}/a/${ac}/${rota}`);
      await q.waitForTimeout(4500);
      await q.screenshot({ path: `${pasta}/${nome}.png` });
      await c.close();
    }
  }));
  await navegador.close();
  // WebP no tamanho em que aparece na página: o PNG pesaria dez vezes mais.
  execFileSync('python3', ['-c', `
import glob, os, sys
from PIL import Image
for f in glob.glob(sys.argv[1] + '/*.png'):
    i = Image.open(f).convert('RGB')
    i.save(f[:-4] + '.webp', quality=82, method=6)
    os.remove(f)
`, pasta]);
})().catch((e) => { console.error(e); process.exit(1); });
