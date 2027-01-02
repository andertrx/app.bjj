// Roda antes de desenhar. Quem já entrou vai direto para o sistema; "?site" deixa ver a página mesmo assim.
(function () {
  document.documentElement.classList.add('js');
  // "?luta=muay-thai" abre a página já na luta do anúncio.
  var luta = { 'jiu-jitsu': 'jiu', judo: 'judo', 'muay-thai': 'muay' }[(/[?&]luta=([a-z-]+)/.exec(location.search) || [])[1]];
  if (luta) document.documentElement.dataset.luta = luta;
  try {
    if (!/[?&]site\b/.test(location.search) && !location.hash && Object.keys(localStorage).some(function (k) { return /^sb-.+-auth-token$/.test(k); })) location.replace('/inicio');
  } catch (e) { /* Sem acesso ao armazenamento: fica na página. */ }
})();
