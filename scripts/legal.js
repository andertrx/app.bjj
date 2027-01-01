// Documentos legais. Os textos ficam em legal/*.md e os dados da empresa em src/dados/identidade.json.
//   npm run legal              mostra o que falta para lançar e falha enquanto faltar
//   npm run legal -- 2027-03   grava a migração que publica essa versão no banco
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const migracoes = path.join(raiz, 'supabase/migrations');
const TIPOS = ['uso', 'privacidade', 'matricula', 'saude'];
const NOMES = { app: 'nome do aplicativo', empresa: 'nome da empresa', documento: 'CNPJ', endereco: 'endereço da empresa', email: 'e-mail de privacidade' };
const identidade = JSON.parse(fs.readFileSync(path.join(raiz, 'src/dados/identidade.json'), 'utf8'));

/** O texto como vai para o banco. O que ainda não foi definido aparece escrito, para ninguém publicar sem ver. */
function documento(tipo, versao) {
  const [titulo, ...linhas] = fs.readFileSync(path.join(raiz, `legal/${tipo}.md`), 'utf8').trim().split('\n');
  const texto = linhas.join('\n').trim().replace(/\{\{(\w+)\}\}/g, (_, c) => {
    if (!NOMES[c]) throw new Error(`legal/${tipo}.md usa {{${c}}}, que não existe`);
    return identidade[c] || `[${NOMES[c]}, a definir]`;
  });
  return { tipo, titulo: titulo.replace(/^# /, ''), texto: (versao.startsWith('rascunho') ? 'Versão de rascunho, em revisão.\n\n' : '') + texto };
}

const publicada = () => {
  const arquivo = fs.readdirSync(migracoes).filter((f) => f.includes('_termos_')).sort().pop();
  const sql = fs.readFileSync(path.join(migracoes, arquivo), 'utf8');
  return { arquivo, sql, versao: sql.match(/^-- versão: (.+)$/m)[1] };
};

function gerar(versao) {
  const q = (t) => `'${t.replace(/'/g, "''")}'`;
  return `-- versão: ${versao}
-- Gerado por "npm run legal -- ${versao}". Não edite aqui: mude legal/*.md e gere outra versão.
-- Só troca o que mudou. Quem já usa o sistema lê e aceita de novo os documentos que mudaram.
do $publicar$
declare d record;
begin
  for d in select * from (values
${TIPOS.map((t) => documento(t, versao)).map((d) => `(${q(d.tipo)}::public.tipo_termo, ${q(d.titulo)}, ${q(d.texto)})`).join(',\n')}
  ) as novo (tipo, titulo, texto) loop
    continue when exists (select 1 from public.termos t where t.tipo = d.tipo and t.vigente and t.texto = d.texto);
    update public.termos t set vigente = false where t.tipo = d.tipo and t.vigente;
    insert into public.termos (tipo, versao, titulo, texto) values (d.tipo, ${q(versao)}, d.titulo, d.texto);
  end loop;
end $publicar$;
`;
}

function pendencias() {
  const r = Object.entries(NOMES).filter(([c]) => !identidade[c]).map(([c, n]) => `falta ${n} em src/dados/identidade.json ("${c}")`);
  const p = publicada();
  if (p.versao.startsWith('rascunho')) r.push(`os documentos publicados são ${p.versao}: falta a revisão do advogado`);
  if (gerar(p.versao) !== p.sql) r.push(`legal/ ou a identidade mudou depois de ${p.arquivo}: gere outra versão`);
  const { expo } = JSON.parse(fs.readFileSync(path.join(raiz, 'app.json'), 'utf8'));
  if (!identidade.app || expo.name !== identidade.app) r.push('o nome em app.json não é o da identidade');
  if (!expo.ios.bundleIdentifier || !expo.android.package) r.push('faltam os identificadores das lojas em app.json (ios.bundleIdentifier e android.package)');
  if (!expo.extra?.eas?.projectId) r.push('falta o projeto do Expo em app.json (extra.eas.projectId)');
  return r;
}

module.exports = { TIPOS, NOMES, documento, gerar, publicada, pendencias };

if (require.main === module) {
  const versao = process.argv[2];
  if (!versao) {
    const r = pendencias();
    r.forEach((x) => console.log('FALTA', x));
    if (!r.length) console.log('Tudo preenchido.');
    process.exitCode = r.length ? 1 : 0;
  } else {
    if (!/^[a-z0-9-]+$/.test(versao)) throw new Error('Use só letras minúsculas, números e hífen na versão.');
    if (fs.readdirSync(migracoes).some((f) => f.endsWith(`_termos_${versao.replace(/-/g, '_')}.sql`))) throw new Error(`A versão ${versao} já existe.`);
    const ultima = fs.readdirSync(migracoes).sort().pop().slice(0, 8);
    const dia = new Date(Date.UTC(+ultima.slice(0, 4), +ultima.slice(4, 6) - 1, +ultima.slice(6) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    const nome = `${dia}000100_termos_${versao.replace(/-/g, '_')}.sql`;
    fs.writeFileSync(path.join(migracoes, nome), gerar(versao));
    console.log('gravado', nome);
  }
}
