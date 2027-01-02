// Roda antes de desenhar. Quem já entrou vai direto para o sistema; "?site" deixa ver a página mesmo assim.
(function () {
  document.documentElement.classList.add('js');
  try {
    if (!/[?&]site\b/.test(location.search) && !location.hash && Object.keys(localStorage).some(function (k) { return /^sb-.+-auth-token$/.test(k); })) location.replace('/inicio');
  } catch (e) { /* Sem acesso ao armazenamento: fica na página. */ }
})();
