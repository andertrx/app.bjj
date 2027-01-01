import { strFromU8, unzipSync } from 'fflate';

/** Colunas aceitas, na ordem do modelo. Cada uma reconhece os nomes que as pessoas costumam usar. */
const COLUNAS = [
  ['nome', 'Nome completo', 'nome', 'aluno', 'nome do aluno'],
  ['nascimento', 'Nascimento', 'data de nascimento', 'data nascimento', 'nasc', 'dt nascimento'],
  ['telefone', 'Telefone', 'celular', 'whatsapp', 'telefone do aluno'],
  ['email', 'E-mail', 'email'],
  ['cpf', 'CPF', 'cpf do aluno'],
  ['endereco', 'Endereço'],
  ['inicio', 'Início', 'data de inicio', 'inicio na academia', 'data da matricula', 'matricula em'],
  ['unidade', 'Unidade', 'filial'],
  ['responsavel_nome', 'Nome do responsável', 'responsavel', 'mae', 'pai'],
  ['responsavel_telefone', 'Telefone do responsável', 'celular do responsavel', 'whatsapp do responsavel'],
  ['responsavel_cpf', 'CPF do responsável'],
  ['responsavel_email', 'E-mail do responsável', 'email do responsavel'],
  ['parentesco', 'Parentesco'],
  ['emergencia_nome', 'Contato de emergência', 'emergencia'],
  ['emergencia_telefone', 'Telefone de emergência'],
] as const;
export type Coluna = (typeof COLUNAS)[number][0];
export type LinhaAluno = Partial<Record<Coluna, string>>;
export type Planilha = { linhas: LinhaAluno[]; /** Número da linha na planilha, para apontar erros. */ numeros: number[]; ignoradas: string[] };

export const MODELO = `\uFEFF${COLUNAS.map((c) => c[1]).join(';')}\nExemplo Criança (apague esta linha);15/03/2016;;;;Rua das Flores, 10;01/02/2026;;Exemplo Mãe;(81) 98888-7777;;;Mãe;;\nExemplo Adulto (apague esta linha);20/07/1990;(81) 97777-6666;;;;01/02/2026;;;;;;;;\n`;

const simples = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** CSV com vírgula, ponto e vírgula ou tabulação (o que vem ao colar de uma planilha). */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const primeira = t.split('\n', 1)[0];
  const separador = [';', '\t', ','].reduce((a, b) => (primeira.split(b).length > primeira.split(a).length ? b : a));
  const linhas: string[][] = [[]];
  let campo = '';
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') campo += t[++i];
      else aspas = false;
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === separador || c === '\n') {
      linhas[linhas.length - 1].push(campo.trim());
      campo = '';
      if (c === '\n') linhas.push([]);
    } else if (c !== '\r') campo += c;
  }
  linhas[linhas.length - 1].push(campo.trim());
  return linhas;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const semXml = (s: string) =>
  s.replace(/&(#x?)?(\w+);/g, (_, n: string | undefined, v: string) => (n ? String.fromCodePoint(parseInt(v, n === '#x' ? 16 : 10)) : (ENTIDADES[v] ?? '')));
const textos = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => semXml(m[1])).join('');

/** Primeira aba de um arquivo do Excel ou do Google Planilhas. */
export function lerXlsx(bytes: Uint8Array): string[][] {
  const MAXIMO = 30 * 1024 * 1024;
  const partes = unzipSync(bytes, { filter: (f) => f.originalSize < MAXIMO && /^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/.test(f.name) });
  const abas = Object.keys(partes)
    .filter((n) => n.includes('worksheets'))
    .sort((a, b) => Number(/\d+/.exec(a)) - Number(/\d+/.exec(b)));
  if (abas.length === 0) throw new Error('sem abas');
  const comuns = partes['xl/sharedStrings.xml'] ? [...strFromU8(partes['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1])) : [];
  const linhas: string[][] = [];
  for (const l of strFromU8(partes[abas[0]]).matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const numero = Number(/\br="(\d+)"/.exec(l[1])?.[1] ?? linhas.length + 1);
    if (numero > 5000) break;
    while (linhas.length < numero) linhas.push([]);
    for (const c of (l[2] ?? '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const letras = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1];
      if (!letras) continue;
      const coluna = [...letras].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1;
      const tipo = /\bt="(\w+)"/.exec(c[1])?.[1];
      const valor = semXml(/<v>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1] ?? '');
      const texto = tipo === 's' ? (comuns[Number(valor)] ?? '') : tipo === 'inlineStr' ? textos(c[2] ?? '') : valor;
      if (coluna < 200) linhas[numero - 1][coluna] = texto.trim();
    }
  }
  return linhas.map((l) => Array.from(l, (x) => x ?? ''));
}

/** Datas viram aaaa-mm-dd. O que não dá para entender segue inválido, para o servidor apontar a linha. */
function data(v: string): string {
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(v);
  if (br) {
    const ano = br[3].length === 4 ? br[3] : String(Number(br[3]) + (Number(br[3]) > new Date().getFullYear() % 100 ? 1900 : 2000));
    return `${ano}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  // O Excel guarda data como número de dias desde 30/12/1899.
  if (/^\d{4,5}(\.\d+)?$/.test(v)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86_400_000).toISOString().slice(0, 10);
  return 'data inválida';
}
function valorDe(coluna: Coluna, v: string): string {
  if (coluna === 'nascimento' || coluna === 'inicio') return data(v);
  // Número grande no Excel vem como 8.1988887777E10, e CPF perde o zero da frente.
  const numero = /^\d+(\.\d+)?E\+?\d+$/i.test(v) ? String(Number(v)) : v;
  if (coluna.endsWith('cpf') && /^\d{8,10}$/.test(numero)) return numero.padStart(11, '0');
  return numero;
}

export function montarLinhas(tabela: string[][]): Planilha {
  const topo = tabela.findIndex((l) => l.some((c) => c));
  const titulos = (tabela[topo] ?? []).map(simples);
  const colunas = titulos.map((t) => COLUNAS.find((c) => t && c.some((n) => simples(n) === t))?.[0]);
  if (!colunas.includes('nome') || !colunas.includes('nascimento')) throw { code: 'P0001', message: 'Não encontrei as colunas Nome completo e Nascimento na primeira linha. Use o modelo.' };
  const r: Planilha = { linhas: [], numeros: [], ignoradas: tabela[topo].filter((t, i) => t && !colunas[i]) };
  tabela.slice(topo + 1).forEach((l, i) => {
    if (!l.some((c) => c)) return;
    const linha: LinhaAluno = {};
    l.forEach((v, j) => {
      const c = colunas[j];
      if (c && v) linha[c] ??= valorDe(c, v);
    });
    r.linhas.push(linha);
    r.numeros.push(topo + i + 2);
  });
  return r;
}

export function lerPlanilha(bytes: Uint8Array): Planilha {
  // Todo xlsx é um zip, e começa com PK.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let tabela: string[][];
    try {
      tabela = lerXlsx(bytes);
    } catch {
      throw { code: 'P0001', message: 'Não consegui abrir esta planilha. Salve como CSV e tente de novo.' };
    }
    return montarLinhas(tabela);
  }
  let texto = new TextDecoder('utf-8').decode(bytes);
  // O Excel no Windows costuma salvar CSV no formato antigo.
  if (texto.includes('\uFFFD')) texto = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return montarLinhas(lerCsv(texto));
}
