(() => {
  const $ = (id) => document.getElementById(id);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  // Menu do celular
  const menu = $('menu');
  const abrir = document.querySelector('.abrir');
  abrir.addEventListener('click', () => { menu.showModal(); abrir.setAttribute('aria-expanded', 'true'); });
  menu.addEventListener('close', () => abrir.setAttribute('aria-expanded', 'false'));
  menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('a, .fechar')) menu.close(); });

  // Entradas: uma vez só, quando o bloco chega à tela.
  const olho = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visto'); olho.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('.claro h2, .preco h2, .duvidas h2, .guia, .fatos li, .mini, .parede, .aptos, .tres p, .trio article, .conta, .perguntas, .fim h2').forEach((e) => { e.classList.add('entra'); olho.observe(e); });

  // Movimento ligado à rolagem: cada bloco recebe --p, de 0 a 1.
  const rolam = [...document.querySelectorAll('[data-rolagem]')];
  const topo = $('topo');
  let pedido = 0;
  const rolar = () => {
    pedido = 0;
    topo.classList.toggle('solto', scrollY > 24);
    for (const e of rolam) {
      const r = e.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      const preso = r.height > innerHeight * 1.4;
      const p = preso ? -r.top / (r.height - innerHeight) : (innerHeight - r.top) / (innerHeight * 0.75);
      e.style.setProperty('--p', calmo.matches ? 1 : Math.max(0, Math.min(1, p)).toFixed(4));
    }
  };
  const pedir = () => { pedido ||= requestAnimationFrame(rolar); };
  addEventListener('scroll', pedir, { passive: true });
  addEventListener('resize', pedir);
  rolar();

  // Demonstração do check-in, com os mesmos passos do sistema.
  const ck = $('checkin');
  const aluno = $('ck-aluno');
  const prof = $('ck-prof');
  const passo = (n) => {
    ck.dataset.passo = n;
    aluno.querySelector('.rotulo').textContent = ['Fazer check-in', 'Aguardando o professor', 'Presença confirmada'][n];
    $('ck-estado').textContent = ['A chamada está aberta.', 'Agora confirme no celular do professor.', 'Mais um treino na conta da próxima graduação.'][n];
    $('ck-conta').textContent = n === 2 ? 3 : 2;
    aluno.setAttribute('aria-disabled', n > 0);
    prof.disabled = n !== 1;
    prof.textContent = n === 2 ? 'Presente' : 'Confirmar';
    $('ck-refazer').hidden = n !== 2;
  };
  aluno.addEventListener('click', () => { if (ck.dataset.passo === '0') passo(1); });
  prof.addEventListener('click', () => passo(2));
  $('ck-refazer').addEventListener('click', () => { passo(0); aluno.focus({ preventScroll: true }); });
  passo(0);

  // Parede de faixas: as mesmas cores e a mesma ordem que vêm prontas no sistema.
  const C = { branca: '#f3f1ea', cinza: '#83898f', azul: '#1f4fa3', amarela: '#e5b421', laranja: '#d9691e', verde: '#2b7a45', roxa: '#5b2d86', marrom: '#5f3a22', preta: '#17181a', vermelha: '#b3201f', prata: '#b9bec4', ouro: '#c99a2e' };
  const ESPORTES = {
    jiu: { niveis: ['branca', 'cinza', 'amarela', 'laranja', 'verde', 'azul', 'roxa', 'marrom', 'preta'], ponta: true, peca: 'Faixa', nota: 'Infantil e adulto, com graus.' },
    judo: { niveis: ['branca', 'cinza', 'azul', 'amarela', 'laranja', 'verde', 'roxa', 'marrom', 'preta'], peca: 'Faixa', nota: 'Ordem da CBJ. Os dans também vêm prontos.' },
    muay: { niveis: ['branca', 'amarela', 'amarela e branca', 'verde', 'verde e branca', 'azul', 'azul e branca', 'marrom', 'marrom e branca', 'vermelha', 'vermelha e branca', 'preta', 'preta e branca', 'prata', 'ouro', 'ouro e prata'], corda: true, peca: 'Corda', nota: 'Os 16 khans da CBMTT. A escala da CBMT também vem pronta.' },
  };
  const varal = $('varal');
  const escolher = (b) => { varal.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('nivel').textContent = b.getAttribute('aria-label') + '.'; };
  const pendurar = (qual) => {
    const e = ESPORTES[qual];
    varal.className = `varal${e.corda ? ' cordas' : ''}${e.ponta ? ' com-ponta' : ''}`;
    varal.replaceChildren(...e.niveis.map((nome, i) => {
      const [um, dois] = nome.split(' e ');
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${e.peca} ${nome}`);
      b.style.setProperty('--cor', C[um]);
      b.style.setProperty('--cor2', C[dois === 'branca' ? 'branca' : dois] || C[um]);
      b.style.setProperty('--i', i);
      b.style.setProperty('--alto', 0.72 + 0.28 * ((i * 37) % 11) / 10);
      if (nome === 'preta') b.classList.add('preta');
      b.append(document.createElement('span'));
      b.addEventListener('click', () => escolher(b));
      return b;
    }));
    $('nota-esporte').textContent = e.nota;
    escolher(varal.children[Math.min(1, e.niveis.length - 1)]);
  };
  document.querySelectorAll('[data-esporte]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-esporte]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    pendurar(b.dataset.esporte);
  }));

  // A luta escolhida no topo muda a frase, a faixa, as telas de exemplo e a parede.
  const LUTAS = { jiu: ['jiu-jitsu', 'Faixas e graus do infantil ao adulto já vêm prontos.'], judo: ['judô', 'As faixas e os dans, na ordem da CBJ, já vêm prontos.'], muay: ['muay thai', 'As cordas da CBMTT e da CBMT já vêm prontas.'] };
  const ENDERECO = { jiu: 'jiu-jitsu', judo: 'judo', muay: 'muay-thai' };
  const telas = [...document.querySelectorAll('[data-tela]')].map((img) => ({ img, src: img.getAttribute('src') }));
  const lutar = (qual) => {
    document.documentElement.dataset.luta = qual;
    document.querySelectorAll('[data-luta]:is(button)').forEach((b) => b.setAttribute('aria-pressed', b.dataset.luta === qual));
    $('de-luta').textContent = `de ${LUTAS[qual][0]},`;
    $('feito').textContent = LUTAS[qual][1];
    for (const { img, src } of telas) img.src = qual === 'jiu' ? src : src.replace('.webp', `-${qual}.webp`);
    document.querySelector(`[data-esporte=${qual}]`).click();
    document.dispatchEvent(new Event('luta'));
  };
  document.querySelectorAll('.lutas button').forEach((b) => b.addEventListener('click', () => {
    lutar(b.dataset.luta);
    const u = new URL(location.href);
    u.searchParams.set('luta', ENDERECO[b.dataset.luta]);
    history.replaceState(null, '', u);
  }));
  const pedida = document.documentElement.dataset.luta;
  if (pedida) lutar(pedida); else pendurar('jiu');

  // Preço: a tabela vem do banco, a mesma que a Central edita.
  const { banco, chave } = document.body.dataset;
  const inteiro = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: c % 100 ? 2 : 0 });
  const montar = ({ dias_teste: dias, faixas }) => {
    const campo = $('alunos');
    const planos = $('planos');
    planos.replaceChildren(...faixas.map((f, i) => {
      const li = document.createElement('li');
      const nome = document.createElement('span');
      nome.textContent = i === 0 && faixas[1] ? `Até ${faixas[1].de - 1}` : faixas[i + 1] ? `${f.de} a ${faixas[i + 1].de - 1}` : `${f.de} ou mais`;
      const v = document.createElement('b');
      v.textContent = `R$ ${inteiro(f.valor)}`;
      li.append(nome, v);
      return li;
    }));
    campo.max = Math.max(100, Math.ceil((faixas.at(-1).de * 1.25) / 50) * 50);
    let mostrado = null;
    let anda = 0;
    const contar = (ate) => {
      cancelAnimationFrame(anda);
      const de = mostrado ?? ate;
      const inicio = performance.now();
      const quadro = (t) => {
        const k = calmo.matches ? 1 : Math.min(1, (t - inicio) / 320);
        mostrado = k === 1 ? ate : Math.round((de + (ate - de) * (1 - (1 - k) ** 3)) / 100) * 100;
        $('valor').textContent = inteiro(mostrado);
        if (k < 1) anda = requestAnimationFrame(quadro);
      };
      anda = requestAnimationFrame(quadro);
    };
    let atual = -1;
    const mudar = () => {
      const n = Number(campo.value);
      const i = faixas.findLastIndex((f) => f.de <= n);
      $('qtd').textContent = n === Number(campo.max) ? `${n} ou mais` : n;
      campo.style.setProperty('--v', (n - campo.min) / (campo.max - campo.min));
      if (i === atual) return;
      atual = i;
      contar(faixas[i].valor);
      [...planos.children].forEach((li, j) => li.toggleAttribute('data-atual', j === i));
    };
    campo.addEventListener('input', mudar);
    $('por').textContent = `por mês${dias > 0 ? `, depois de ${dias} dias grátis` : ''}. Não pedimos cartão para começar.`;
    $('conta').hidden = false;
    mudar();
  };
  fetch(`${banco}/rest/v1/rpc/precos_publicos`, { method: 'POST', headers: { apikey: chave, 'content-type': 'application/json' }, body: '{}' })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(montar)
    .catch(() => { $('sem-preco').hidden = false; });
})();
