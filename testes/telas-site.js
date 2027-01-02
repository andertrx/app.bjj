// Telas reais mostradas na página de venda, tiradas da academia de demonstração. Uso: npm run telas-site (jiu-jitsu), ou npm run telas-site -- judo | muay
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium, SITE, mail, sql, abrir, criarConta, aceitar, ver } = require('./navegador/apoio');

const pasta = path.join(__dirname, '../site/telas');
const BANCO = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const contas = { dona: 'Clara Martins', professor: 'Rafael Costa', familia: 'Paula Andrade', aluna: 'Isabela Rocha' };

// A mesma academia de demonstração, com a graduação de cada luta. Fora do jiu-jitsu, o que conta é tempo: as datas ficam mais espalhadas.
const esporte = process.argv[2];
const OUTRAS = {
  judo: { valor: 'judo', sistema: 'null', trilhas: ['Desde criança', 'Começou com 16 ou mais'], niveis: { cinza: 'cinza', 'cinza e branca': 'branca ponta cinza', amarela: 'azul', 'amarela e branca': 'azul ponta amarela', laranja: 'amarela', branca: 'branca', azul: 'laranja', roxa: 'roxa', marrom: 'marrom', preta: 'preta, 1º dan' } },
  muay: { valor: 'muay_thai', sistema: "'cbmtt'", trilhas: ['Khan', 'Khan'], niveis: { cinza: 'amarela, 2º khan', 'cinza e branca': 'branca, 1º khan', amarela: 'amarela, 2º khan', 'amarela e branca': 'amarela e branca, 3º khan', laranja: 'verde, 4º khan', branca: 'branca, 1º khan', azul: 'azul, 6º khan', roxa: 'azul e branca, 7º khan', marrom: 'vermelha, 10º khan', preta: 'preta, 12º khan' } },
};
const demonstracao = () => {
  let texto = fs.readFileSync(path.join(__dirname, '../supabase/demonstracao.sql'), 'utf8');
  const o = OUTRAS[esporte];
  if (!o) return texto;
  const trocar = (de, para) => { const novo = texto.replace(de, para); if (novo === texto) throw new Error(`demonstracao.sql mudou: ${de}`); texto = novo; };
  trocar("'#22b196', 'Unidade Centro')", `'#22b196', 'Unidade Centro', p_esporte => '${o.valor}', p_sistema => ${o.sistema})`);
  trocar(/'(Infantil|Iniciantes|Avançado|Manhã)', '([^']+)', \d, (\d+)\)/g, (_, turma, nivel, meses) => `'${turma}', '${o.niveis[nivel]}', 0, ${meses})`);
  trocar("then 'Infantil' else 'Adulto' end", `then '${o.trilhas[0]}' else '${o.trilhas[1]}' end`);
  trocar('al.n * 17 % 75', 'al.n * 53 % 400');
  return texto;
};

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
  execFileSync('psql', [BANCO, '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `select ${['dona', 'professor', 'familia'].map((c) => `set_config('demo.${c}', '${mail(`ts-${c}`)}', false)`).join()}`, '-f', '-'], { input: demonstracao() });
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
  if (esporte) telas.splice(0, telas.length, ...telas.filter(([nome]) => ['ficha-aluno', 'graduacao'].includes(nome)).map(([nome, ...resto]) => [`${nome}-${esporte}`, ...resto]));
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
