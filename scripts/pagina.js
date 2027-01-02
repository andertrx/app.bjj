// Junta a página de venda (site/) ao app exportado: ela vira o "/", e o app passa a responder por app.html nos outros endereços.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const dist = path.join(raiz, 'dist');
const origem = path.join(raiz, 'site');
for (const f of ['.env.local', '.env']) if (fs.existsSync(path.join(raiz, f))) process.loadEnvFile(path.join(raiz, f));

const { app } = JSON.parse(fs.readFileSync(path.join(raiz, 'src/dados/identidade.json'), 'utf8'));
// Cada versão tem a própria pasta: o navegador pode guardar os arquivos para sempre.
const soma = crypto.createHash('sha256');
for (const f of fs.readdirSync(origem, { recursive: true }).sort()) if (fs.statSync(path.join(origem, f)).isFile()) soma.update(f).update(fs.readFileSync(path.join(origem, f)));
const base = `/site/${soma.digest('hex').slice(0, 12)}`;

const valores = {
  base,
  nome: app ?? 'Academia',
  // Enquanto o nome não é definido, o Google não guarda a página com o nome provisório.
  robos: app ? '' : '<meta name="robots" content="noindex" />',
  banco: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  chave: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
};
fs.renameSync(path.join(dist, 'index.html'), path.join(dist, 'app.html'));
fs.rmSync(path.join(dist, 'site'), { recursive: true, force: true });
fs.cpSync(origem, path.join(dist, base), { recursive: true, filter: (f) => path.basename(f) !== 'index.html' });
fs.writeFileSync(path.join(dist, 'index.html'), fs.readFileSync(path.join(origem, 'index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, c) => {
  if (!(c in valores)) throw new Error(`site/index.html usa {{${c}}}, que não existe`);
  return valores[c];
}));
console.log(`Página de venda em /, app em app.html (${base})`);
