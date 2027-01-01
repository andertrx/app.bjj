// Desenha o ícone, a abertura e as imagens das lojas a partir da mesma faixa do app. Uso: npm run icones
// Não leva nome nem letra: continua valendo quando o nome for escolhido.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '..');
const { app } = JSON.parse(fs.readFileSync(path.join(raiz, 'src/dados/identidade.json'), 'utf8'));
const TECIDO = '#22b196'; // a cor padrão do app, antes de a academia escolher a dela
const FUNDO = '#f2f3f1'; // claro, para a ponteira preta aparecer

/** Ponta da faixa com os quatro graus. Largura e altura em unidades do desenho. */
function faixa({ x = 0, y = 0, l = 1024, a = 1024, ponta = 0.66, mono, preto = '#15181a' }) {
  const px = x + l * (1 - ponta) / 2;
  const pl = l * ponta;
  const g = pl / 11; // quatro graus e cinco vãos
  const vao = (pl - 4 * g) / 5;
  const graus = [0, 1, 2, 3].map((i) => `<rect x="${px + vao + i * (g + vao)}" y="${y}" width="${g}" height="${a}" fill="#fff"/>`).join('');
  if (mono) return `<path fill-rule="evenodd" fill="#fff" d="M${x} ${y}H${x + l}V${y + a}H${x}Z${[0, 1, 2, 3].map((i) => `M${px + vao + i * (g + vao)} ${y + a * 0.14}h${g}v${a * 0.72}h${-g}Z`).join('')}"/>`;
  const costura = Array.from({ length: 7 }, (_, i) => `<rect x="${x}" y="${y + (a * (i + 0.5)) / 7 - a / 260}" width="${l}" height="${a / 130}" fill="#000" opacity=".13"/>`).join('');
  return `<rect x="${x}" y="${y}" width="${l}" height="${a}" fill="${TECIDO}"/><rect x="${px}" y="${y}" width="${pl}" height="${a}" fill="${preto}"/>${graus}${costura}`;
}
const svg = (l, a, corpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${a}" viewBox="0 0 ${l} ${a}">${corpo}</svg>`;
const inclinada = (lado, altura, extra = {}) => `<g transform="rotate(-24 ${lado / 2} ${lado / 2})">${faixa({ x: -lado * 0.3, y: (lado - altura) / 2, l: lado * 1.6, a: altura, ponta: 0.4, ...extra })}</g>`;
const solta = (lado, l, a, extra) => `<g transform="rotate(-24 ${lado / 2} ${lado / 2})">${faixa({ x: (lado - l) / 2, y: (lado - a) / 2, l, a, ponta: 0.62, ...extra })}</g>`;
const chao = (l, a) => `<rect width="${l}" height="${a}" fill="${FUNDO}"/>`;

const imagens = {
  'assets/icone.png': [1024, 1024, chao(1024, 1024) + inclinada(1024, 440)],
  // O Android corta em círculo, gota ou quadrado: o desenho passa das bordas e o importante fica no miolo.
  'assets/icone-android.png': [1024, 1024, inclinada(1024, 300, { ponta: 0.3 }), true],
  'assets/icone-android-mono.png': [1024, 1024, solta(1024, 560, 270, { mono: true, ponta: 0.8 }), true],
  'assets/abertura.png': [1024, 1024, solta(1024, 820, 300, { preto: '#3a4147' }), true],
  'assets/notificacao.png': [96, 96, solta(96, 80, 46, { mono: true, ponta: 0.8 }), true],
  'assets/favicon.png': [64, 64, chao(64, 64) + inclinada(64, 30)],
  'lojas/imagens/google-icone-512.png': [512, 512, chao(512, 512) + inclinada(512, 220)],
};

(async () => {
  const navegador = await chromium.launch();
  const p = await navegador.newPage();
  const gravar = async (nome, l, a, html, transparente) => {
    await p.setViewportSize({ width: l, height: a });
    await p.setContent(`<style>*{margin:0}body{background:transparent;overflow:hidden}svg{display:block}</style>${html}`);
    await p.evaluate(() => document.fonts.ready);
    fs.mkdirSync(path.dirname(path.join(raiz, nome)), { recursive: true });
    await p.screenshot({ path: path.join(raiz, nome), omitBackground: !!transparente, clip: { x: 0, y: 0, width: l, height: a } });
    console.log(nome);
  };
  for (const [nome, [l, a, corpo, transparente]] of Object.entries(imagens)) await gravar(nome, l, a, svg(l, a, corpo), transparente);
  const fonte = (n) => fs.readFileSync(path.join(raiz, `node_modules/@expo-google-fonts/archivo/${n}/Archivo_${n}.ttf`)).toString('base64');
  await gravar('lojas/imagens/google-destaque-1024x500.png', 1024, 500, `<style>@font-face{font-family:A;src:url(data:font/ttf;base64,${fonte('700Bold')})}h1{position:absolute;left:64px;top:${app ? 64 : 72}px;width:700px;color:#15181a;font:700 60px/1.06 A;letter-spacing:-2px}</style>${svg(1024, 500, `${chao(1024, 500)}<g transform="rotate(-8 512 360)">${faixa({ x: -100, y: 300, l: 1400, a: 130, ponta: 0.2 })}</g>`)}<h1>${app ? `${app}<br>` : ''}Sua academia de jiu-jitsu em dia</h1>`);
  await navegador.close();
})();
