// Veste a tela de abertura antes de o app chegar: tema escolhido e, para quem já entrou, a marca da própria academia.
// Fica fora do HTML porque a proteção do site não aceita código embutido na página.
(function () {
  var raiz = document.documentElement;
  function ler(chave) {
    try {
      return JSON.parse(localStorage.getItem(chave)) || {};
    } catch (e) {
      return {};
    }
  }
  function tema() {
    var p = ler('preferencias-visuais');
    var escuro = p.tema === 'escuro' || (p.tema === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
    raiz.toggleAttribute('data-escuro', escuro);
    raiz.toggleAttribute('data-parado', p.reduzirMovimento === true);
  }
  function vestir() {
    tema();
    var tela = document.getElementById('abertura');
    if (!tela) return;
    var a = ler('copia:abertura');
    var caminho = location.pathname;
    var dela = a.id && (caminho.split('/')[2] === a.id || (caminho === '/inicio' && a.unica));
    var cor = dela && /^#[0-9a-f]{6}$/i.test(a.cor) ? a.cor : '';
    tela.style.setProperty('--cor', cor || '#ef6537');
    tela.classList.toggle('dela', Boolean(dela));
    tela.querySelector('.iniciais').textContent = dela ? a.iniciais : '';
    tela.querySelector('.iniciais').style.color = dela ? a.sobre : '';
    tela.querySelector('.nome').textContent = dela ? a.nome : '';
    var foto = tela.querySelector('img');
    foto.hidden = true;
    if (dela && a.logo) {
      // Sem internet a foto não vem: as iniciais continuam no lugar.
      foto.onload = function () {
        foto.hidden = false;
      };
      foto.src = a.logo;
    }
  }
  tema();
  window.vestirAbertura = vestir;
  document.addEventListener('readystatechange', function pronto() {
    document.removeEventListener('readystatechange', pronto);
    vestir();
  });
})();
