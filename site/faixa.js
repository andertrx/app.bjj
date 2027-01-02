// A faixa de tecido que atravessa a página: caminhos, cores e ritmo. O desenho em 3D fica em fita.js; o plano, aqui embaixo, é a reserva.
(() => {
  const CORES = { branca: '#f3f1ea', azul: '#1f4fa3', roxa: '#5b2d86', marrom: '#6b4226', preta: '#1b1b1e', laranja: '#d9691e', vermelha: '#b3201f' };
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const tom = (c, l) => `rgb(${c.map((v) => Math.round(l > 0 ? v + (255 - v) * l : v * (1 + l))).join()})`;

  // Caminhos em fração da área: x, y. Um desenho para tela larga e outro para tela em pé.
  const DESENHOS = {
    heroi: { larga: [[1.12, 0.0], [0.97, 0.07], [0.83, 0.17], [0.86, 0.29], [0.965, 0.28], [0.95, 0.17], [0.85, 0.2], [0.68, 0.39], [0.36, 0.45], [0.08, 0.5], [0.01, 0.66], [0.12, 0.82], [0.4, 0.9], [0.75, 0.88], [1.1, 0.8]], alta: [[1.25, 0.42], [0.9, 0.47], [0.5, 0.535], [0.12, 0.55], [0.02, 0.6], [0.2, 0.635], [0.5, 0.6], [0.85, 0.62], [1.02, 0.72], [0.78, 0.84], [0.35, 0.86], [-0.25, 0.9]] },
    azul: { larga: [[-0.1, 0.2], [0.14, 0.34], [0.36, 0.66], [0.54, 0.6], [0.56, 0.3], [0.44, 0.24], [0.4, 0.5], [0.58, 0.74], [0.82, 0.62], [1.1, 0.72]] },
    roxa: { larga: [[1.1, 0.16], [0.84, 0.3], [0.62, 0.66], [0.38, 0.72], [0.2, 0.44], [-0.1, 0.62]] },
    marrom: { larga: [[-0.1, 0.6], [0.16, 0.66], [0.3, 0.36], [0.46, 0.28], [0.52, 0.56], [0.4, 0.72], [0.34, 0.5], [0.56, 0.34], [0.82, 0.56], [1.1, 0.34]] },
    preta: { larga: [[-0.1, 0.9], [0.1, 0.84], [0.34, 0.9], [0.56, 0.84], [0.72, 0.62], [0.86, 0.36], [0.93, 0.1]], alta: [[-0.2, 0.93], [0.14, 0.9], [0.45, 0.95], [0.7, 0.88], [0.86, 0.74], [0.9, 0.62]] },
  };

  // Caminhos em 3D: x, y (fração da área), z (em larguras, maior fica na frente) e giro do pano.
  const EM_3D = {
    heroi: { lado: [-0.3, 0.64, 0.7], larga: [[1.14, 0.03, 0, 0], [0.98, 0.07, 0, 0], [0.84, 0.15, 0.1, 0], [0.815, 0.27, 0.3, 0], [0.89, 0.34, 0.9, 0], [0.965, 0.26, 1.5, 0], [0.915, 0.155, 2.1, 0], [0.8, 0.2, 2.4, 0], [0.72, 0.345, 2.2, 0.15], [0.52, 0.45, 1.6, 0.1], [0.2, 0.48, 1, -0.1], [0.02, 0.55, 0.5, 0], [0.03, 0.72, 0.2, 0], [0.2, 0.86, 0, 0], [0.55, 0.91, 0, 0.1], [1.14, 0.84, 0, 0]], alta: [[1.3, 0.43, 0, 0], [0.9, 0.475, 0, 0.1], [0.45, 0.53, 0.2, 0], [0.06, 0.55, 0.6, 0], [-0.02, 0.6, 1, 0], [0.2, 0.64, 1.2, 0], [0.6, 0.63, 1.2, 0], [1.02, 0.68, 0.8, 0], [0.9, 0.8, 0.4, 0], [0.35, 0.86, 0, 0], [-0.3, 0.9, 0, 0]] },
    azul: { lado: [0.1, 0.72, 0.68], larga: [[-0.14, 0.3, 0, 0], [0.1, 0.36, 0, 0.12], [0.34, 0.6, 0.1, 0], [0.53, 0.68, 0.4, 0], [0.63, 0.46, 0.7, 0], [0.53, 0.24, 1.6, 0], [0.41, 0.36, 2.3, 0], [0.47, 0.6, 2.6, 0.1], [0.68, 0.66, 2.2, 0], [0.88, 0.52, 1.4, -0.12], [1.14, 0.56, 1, 0]] },
    roxa: { lado: [0.3, 0.76, 0.58], larga: [[1.14, 0.3, 0, 0], [0.88, 0.36, 0.2, 0.2], [0.66, 0.6, 0.5, 0], [0.42, 0.62, 0.7, -0.35], [0.2, 0.4, 0.4, 0], [-0.14, 0.5, 0, 0.1]] },
    marrom: { lado: [0.1, 0.72, 0.68], larga: [[-0.14, 0.52, 0, 0], [0.14, 0.62, 0, 0.1], [0.38, 0.64, 0.3, 0], [0.52, 0.44, 0.7, 0], [0.43, 0.23, 1.5, 0], [0.31, 0.34, 2.2, 0], [0.36, 0.56, 2.5, 0.1], [0.58, 0.6, 2.2, 0], [0.84, 0.42, 1.4, -0.12], [1.14, 0.48, 1, 0]] },
    preta: { lado: [0.72, 0.1, 0.68], larga: [[0.6, 1.25, 0, 0], [0.665, 1.02, 0.1, 0.1], [0.73, 0.82, 0.4, 0.05], [0.8, 0.62, 0.8, -0.1], [0.83, 0.42, 1.1, -0.15], [0.875, 0.2, 1, 0]], alta: [[0.12, 1.3, 0, 0], [0.3, 1.02, 0.1, 0.1], [0.52, 0.88, 0.4, 0.05], [0.7, 0.77, 0.8, -0.1], [0.78, 0.65, 1.1, -0.15], [0.87, 0.5, 1, 0]] },
  };
  // A ponta da faixa de jiu-jitsu pendurada no topo, e a corda atravessando a tela.
  EM_3D.pendurada = { lado: [-0.3, 0.64, 0.7], larga: [[1.14, 0.9, 0, 0], [0.55, 0.9, 0, 0.1], [0.2, 0.86, 0, 0], [0.03, 0.72, 0.2, 0], [0.02, 0.55, 0.5, 0], [0.2, 0.47, 1, -0.1], [0.52, 0.45, 1.6, 0.1], [0.71, 0.34, 2.2, 0.15], [0.79, 0.19, 2.4, 0], [0.87, 0.13, 2.1, 0], [0.93, 0.2, 1.5, 0], [0.905, 0.3, 1.2, 0], [0.87, 0.42, 1, 0.1]], alta: [[-0.3, 0.9, 0, 0], [0.35, 0.86, 0, 0], [0.9, 0.8, 0.4, 0], [1.02, 0.68, 0.8, 0], [0.6, 0.63, 1.2, 0], [0.2, 0.64, 1.2, 0], [-0.02, 0.6, 1, 0], [0.06, 0.55, 0.6, 0], [0.4, 0.515, 0.4, 0], [0.84, 0.475, 0.2, 0.1]] };
  DESENHOS.pendurada = { larga: EM_3D.pendurada.larga, alta: EM_3D.pendurada.alta };

  // O que cada faixa da página vira conforme a luta escolhida no topo. Sem escolha, a do meio é uma corda.
  const TECIDO = { heroi: { de: 'branca', para: 'branca' }, azul: { de: 'branca', para: 'azul', palavra: 'azul' }, roxa: { de: 'azul', para: 'roxa', palavra: 'roxa' }, marrom: { de: 'roxa', para: 'marrom', palavra: 'marrom' }, preta: { de: 'preta', para: 'preta' } };
  const LUTAS = {
    todas: { ...TECIDO, roxa: { de: 'branca', para: 'vermelha', trama: 'branca', palavra: 'corda' }, marrom: { de: 'azul', para: 'marrom', palavra: 'marrom' }, preta: { ...TECIDO.preta, ponta: true } },
    jiu: { ...TECIDO, heroi: { de: 'branca', para: 'branca', ponta: true, tarja: 'preta', caminho: 'pendurada' }, preta: { ...TECIDO.preta, ponta: true } },
    judo: { ...TECIDO, heroi: { de: 'branca', para: 'laranja' } },
    muay: { heroi: { de: 'branca', para: 'vermelha', trama: 'branca' }, azul: { de: 'branca', para: 'azul', trama: 'branca', palavra: 'azul' }, roxa: { de: 'azul', para: 'marrom', trama: 'branca', palavra: 'marrom' }, marrom: { de: 'marrom', para: 'vermelha', trama: 'branca', palavra: 'vermelha' }, preta: { de: 'preta', para: 'preta', trama: 'branca' } },
  };
  const fita = window.criarFita?.() ?? null;
  // Aparelho lento: primeiro a faixa perde nitidez; se não bastar, para de ondular sozinha e só se move com a rolagem.
  let nitidez = 1;
  let ondula = true;
  let lentos = 0;
  let anterior = 0;
  function desenhar3d(f, tempo) {
    const { ctx, l, a, escala, d, avanco } = f;
    const alta = l < 760;
    const largura = Math.max(62, Math.min(150, l * 0.098)) * (d.trama ? 0.82 : 1);
    const caminho = EM_3D[d.caminho ?? f.tela.dataset.faixa];
    const pontos = ((alta && caminho.alta) || caminho.larga).map(([x, y, z, g], i) => [x * l + Math.sin(tempo * 0.5 + i * 1.7) * largura * 0.07, y * a + Math.cos(tempo * 0.6 + i * 1.3) * largura * 0.1, z * largura, g + Math.sin(tempo * 0.55 + i * 1.1) * 0.07 + (avanco - 0.5) * 0.18]);
    const imagem = fita({ l, a, escala: escala * nitidez, pontos, largura, lado: caminho.lado, de: CORES[d.de], para: CORES[d.para], avanco: d.de === d.para ? 1 : avanco, ponta: d.ponta, tarja: d.tarja && CORES[d.tarja], trama: d.trama && CORES[d.trama], graus: Math.floor(avanco * 5.5), sombra: f.tela.dataset.faixa === 'heroi' ? 0 : f.tela.dataset.faixa === 'preta' ? 0.34 : 0.3 });
    if (!imagem) return false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, f.tela.width, f.tela.height);
    ctx.drawImage(imagem, 0, 0, f.tela.width, f.tela.height);
    return true;
  }

  function curva(p, n) {
    const saida = [];
    const fim = p.length - 1;
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * fim;
      const k = Math.min(fim - 1, Math.floor(u));
      const t = u - k;
      const [a, b, c, d] = [p[Math.max(0, k - 1)], p[k], p[k + 1], p[Math.min(fim, k + 2)]];
      saida.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t)));
    }
    return saida;
  }

  // Reserva plana da corda: três cordões desenhados do fundo para a frente.
  function trancar(ctx, c, s, largura, d, avanco) {
    const fios = [d.para, d.para, d.trama].map((x) => rgb(CORES[x]));
    const de = rgb(CORES[d.de]);
    const total = s.at(-1);
    const onde = (i, f) => {
      const k = Math.max(0, Math.min(c.length - 1, i));
      const q = c[Math.min(c.length - 1, k + 1)];
      const o = c[Math.max(0, k - 1)];
      const m = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
      const t = (s[k] / largura) * 3.6 + (f * Math.PI * 2) / 3;
      const lado = Math.sin(t) * largura * 0.27;
      return [c[k][0] - ((q[1] - o[1]) / m) * lado, c[k][1] + ((q[0] - o[0]) / m) * lado, Math.sin(2 * t)];
    };
    ctx.lineCap = 'round';
    for (let i = 0; i < c.length - 1; i += 2) {
      for (const f of [0, 1, 2].sort((x, y) => onde(i, x)[2] - onde(i, y)[2])) {
        const [a, b] = [onde(i - 1, f), onde(i + 3, f)];
        const cor = s[i] / total < avanco || d.de === d.para ? fios[f] : de;
        for (const [grosso, luz] of [[0.44, -0.55], [0.38, -0.12], [0.16, 0.12]]) {
          ctx.lineWidth = largura * grosso;
          ctx.strokeStyle = tom(cor, luz);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
      }
    }
  }

  function desenhar(f, tempo) {
    const { ctx, l, a, escala, d, avanco } = f;
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.clearRect(0, 0, l, a);
    const caminho = DESENHOS[d.caminho ?? f.tela.dataset.faixa];
    const alta = l < 760 && caminho.alta;
    const largura = Math.max(46, Math.min(118, l * 0.074));
    const pontos = (alta || caminho.larga).map(([x, y], i) => [x * l + Math.sin(tempo * 0.5 + i * 1.7) * largura * 0.1, y * a + Math.cos(tempo * 0.6 + i * 1.3) * largura * 0.16]);
    const n = l < 760 ? 192 : 288;
    const c = curva(pontos, n);
    // Distância percorrida, para a costura e as listras terem tamanho constante.
    const s = [0];
    for (let i = 1; i <= n; i++) s.push(s[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
    const total = s[n];
    if (d.trama) return trancar(ctx, c, s, largura, d, avanco);
    const lados = c.map((p, i) => {
      const q = c[Math.min(n, i + 1)];
      const o = c[Math.max(0, i - 1)];
      const m = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
      const giro = Math.sin((s[i] / largura) * 0.34 - tempo * 0.45 + avanco * 2.2) * 0.95;
      const meia = (largura / 2) * (0.42 + 0.58 * Math.cos(giro));
      const nx = -(q[1] - o[1]) / m;
      const ny = (q[0] - o[0]) / m;
      return { x: p[0], y: p[1], nx: nx * meia, ny: ny * meia, luz: Math.sin(giro) * 0.3 - 0.04 + ny * 0.07 };
    });
    const de = rgb(CORES[d.de]);
    const para = rgb(CORES[d.para]);
    const cor = (i) => {
      if (d.ponta) {
        const ate = (total - s[i]) / largura;
        if (ate > 0.55 && ate < 3.1) {
          const k = (ate - 0.85) / 0.55;
          const grau = Math.floor(k);
          if (grau >= 0 && grau < 4 && k - grau < 0.5 && avanco * 5.5 > 4 - grau) return [243, 241, 234];
          return d.tarja ? rgb(CORES[d.tarja]) : [184, 32, 31];
        }
      }
      return s[i] / total < avanco ? para : de;
    };
    const claro = (k) => k[0] + k[1] + k[2] > 560;
    const PASSO = 6;
    // Trechos em que a faixa passa por cima dela mesma: recebem sombra embaixo.
    const perto = (i) => { for (let j = 0; j < i - 24; j += 3) if (Math.hypot(lados[j].x - lados[i].x, lados[j].y - lados[i].y) < largura * 1.15) return true; return false; };
    const sobre = [];
    for (let i = 0; i <= n; i += PASSO) sobre.push(perto(i));
    for (let i = 0; i < n; i += PASSO) {
      const ate = Math.min(n, i + PASSO);
      const k = i / PASSO;
      if (sobre[k] && !sobre[k - 1]) {
        let fimSombra = i;
        while (sobre[fimSombra / PASSO] && fimSombra < n) fimSombra = Math.min(n, fimSombra + PASSO);
        ctx.fillStyle = 'rgba(0,0,0,.07)';
        for (const abre of [1.08, 1.18, 1.3, 1.44]) {
          ctx.beginPath();
          for (let j = i; j <= fimSombra; j++) ctx.lineTo(lados[j].x + lados[j].nx * abre, lados[j].y + lados[j].ny * abre);
          for (let j = fimSombra; j >= i; j--) ctx.lineTo(lados[j].x - lados[j].nx * abre, lados[j].y - lados[j].ny * abre);
          ctx.fill();
        }
      }
      const p = lados[i];
      const q = lados[ate];
      const luz = ctx.createLinearGradient(p.x, p.y, q.x, q.y);
      for (let j = i; j <= ate; j++) {
        const onde = (j - i) / (ate - i);
        const c0 = cor(j);
        const pinta = (c) => tom(c, claro(c) ? Math.min(0.2, lados[j].luz * 0.75 - 0.03) : lados[j].luz * 0.9);
        if (j > i && cor(j - 1) !== c0 && String(cor(j - 1)) !== String(c0)) luz.addColorStop(onde, pinta(cor(j - 1)));
        luz.addColorStop(onde, pinta(c0));
      }
      ctx.fillStyle = luz;
      ctx.beginPath();
      for (let j = i; j <= ate; j++) ctx.lineTo(lados[j].x + lados[j].nx, lados[j].y + lados[j].ny);
      // Um fio a mais na frente: sem ele, aparece um risco entre os pedaços.
      const fx = ate < n ? (lados[ate].x - lados[ate - 1].x) * 0.3 : 0;
      const fy = ate < n ? (lados[ate].y - lados[ate - 1].y) * 0.3 : 0;
      ctx.lineTo(q.x + q.nx + fx, q.y + q.ny + fy);
      ctx.lineTo(q.x - q.nx + fx, q.y - q.ny + fy);
      for (let j = ate; j >= i; j--) ctx.lineTo(lados[j].x - lados[j].nx, lados[j].y - lados[j].ny);
      ctx.fill();
      // Costura: linhas ao longo do tecido.
      const escura = claro(cor(i));
      for (let m = -4; m <= 4; m++) {
        const o = m / 4.6;
        ctx.beginPath();
        for (let j = i; j <= ate; j++) ctx.lineTo(lados[j].x + lados[j].nx * o, lados[j].y + lados[j].ny * o);
        ctx.strokeStyle = escura ? 'rgba(60,50,30,.2)' : 'rgba(0,0,0,.3)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        if (!escura) {
          ctx.translate(0, 1.2);
          ctx.strokeStyle = 'rgba(255,255,255,.09)';
          ctx.stroke();
          ctx.translate(0, -1.2);
        }
      }
    }
  }

  let luta = LUTAS[document.documentElement.dataset.luta] ?? LUTAS.todas;
  const faixas = [...document.querySelectorAll('canvas[data-faixa]')].map((tela) => ({ tela, ctx: tela.getContext('2d'), d: luta[tela.dataset.faixa], desde: 0, visivel: false, avanco: 0, l: 0, a: 0 }));
  const medir = (f) => {
    const r = f.tela.getBoundingClientRect();
    f.escala = Math.min(devicePixelRatio || 1, r.width < 760 ? 1.5 : 2);
    f.l = r.width;
    f.a = r.height;
    f.tela.width = Math.round(r.width * f.escala);
    f.tela.height = Math.round(r.height * f.escala);
  };
  const vestir = (f) => {
    f.d = luta[f.tela.dataset.faixa];
    const palavra = f.tela.parentElement.querySelector('.palavra');
    if (palavra && f.d.palavra) { palavra.textContent = f.d.palavra; palavra.style.setProperty('--corpo', `${Math.min(25, 104 / f.d.palavra.length)}vw`); }
  };
  faixas.forEach(vestir);
  // A luta muda no topo: a faixa some, troca de tecido e a cor nova corre por ela.
  document.addEventListener('luta', () => {
    luta = LUTAS[document.documentElement.dataset.luta] ?? LUTAS.todas;
    for (const f of faixas) {
      if (calmo.matches || !f.visivel) { f.desde = 0; vestir(f); continue; }
      f.tela.classList.add('trocando');
      clearTimeout(f.troca);
      f.troca = setTimeout(() => { vestir(f); f.desde = performance.now(); f.tela.classList.remove('trocando'); pedir(); }, 190);
    }
    pedir();
  });
  const avancar = (f) => {
    const r = f.tela.getBoundingClientRect();
    // Na ponta, os graus aparecem enquanto ela está à vista.
    const v = f.tela.dataset.faixa === 'preta' ? (innerHeight * 0.75 - r.top - (r.width < 760 ? r.height * 0.5 : 0)) / (innerHeight * 0.55) : (innerHeight * 0.82 - r.top) / (r.height * 0.55 + innerHeight * 0.3);
    f.avanco = calmo.matches ? 1 : Math.max(0, Math.min(1, v));
    // No topo a cor corre sozinha, ao chegar e a cada troca.
    if (f.tela.dataset.faixa === 'heroi' && !calmo.matches) { f.desde ||= performance.now(); const k = Math.min(1, (performance.now() - f.desde) / 1500); f.avanco = 1 - (1 - k) ** 3; }
  };
  let pedido = 0;
  const quadro = (t) => {
    pedido = 0;
    const ativas = faixas.filter((f) => f.visivel && f.l);
    const passou = t - anterior;
    anterior = t;
    if (fita && ondula && passou < 400) {
      lentos = passou > 42 ? lentos + 1 : Math.max(0, lentos - 0.5);
      if (lentos > 24) { lentos = 0; if (nitidez > 0.6) nitidez -= 0.25; else ondula = false; }
    }
    for (const f of ativas) {
      avancar(f);
      const tempo = calmo.matches || !ondula ? 0 : t / 1000;
      if (!fita || !desenhar3d(f, tempo)) desenhar(f, tempo);
    }
    if (ativas.length && (ondula || ativas.some((f) => f.avanco < 1 && f.tela.dataset.faixa === 'heroi')) && !calmo.matches && !document.hidden) pedir();
  };
  const pedir = () => { pedido ||= requestAnimationFrame(quadro); };
  const olho = new IntersectionObserver((es) => { for (const e of es) faixas.find((f) => f.tela === e.target).visivel = e.isIntersecting; pedir(); }, { rootMargin: '80px' });
  const regua = new ResizeObserver((es) => { for (const e of es) medir(faixas.find((f) => f.tela === e.target)); pedir(); });
  for (const f of faixas) { olho.observe(f.tela); regua.observe(f.tela); }
  document.addEventListener('visibilitychange', pedir);
  addEventListener('scroll', () => { if (!ondula) pedir(); }, { passive: true });
  calmo.addEventListener('change', pedir);
})();
