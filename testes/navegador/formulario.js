// Formulário público de aula experimental: fechado, aberto, preenchido sem conta, na lista da recepção, e o link trocado.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const visita = await abrir(navegador, 320, 700);
  let atual = dona;
  let base = '';
  let url = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome, exact: true }).filter({ visible: true }).last();
  const chave = () => dona.getByRole('switch', { name: 'Receber pedidos pelo formulário' });
  const link = () => sql(`select codigo from links_experimental where academia_id = '${ac()}'`);
  try {
    await passo('a dona abre o formulário, que nasce fechado', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('fdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('fdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      como(mail('fdona'), `select salvar_turma('${ac()}', null, jsonb_build_object('nome', 'Kids', 'vagas', 20, 'idade_min', 6, 'idade_max', 11, 'exige_reserva', false, 'unidade_id', (select id from unidades where academia_id = '${ac()}'),
        'professores', '[]'::jsonb, 'horarios', '[{"dia": 1, "hora": "18:00", "duracao": 60}, {"dia": 3, "hora": "18:00", "duracao": 60}]'::jsonb))`);
      await dona.goto(`${base}/interessados`);
      await botao(dona, 'Formulário de aula experimental').click();
      await chave().waitFor();
      url = `${SITE}/experimental/${link()}`;
      atual = visita;
      await visita.goto(url);
      await ver(visita, 'Formulário fechado');
      await conferir(visita, 'formulario-fechado');
      atual = dona;
      await chave().click();
      await ver(dona, 'Formulário aberto.');
      await ver(dona, url);
      await conferir(dona, 'formulario-divulgar');
    });
    await passo('a visita preenche sem criar conta', async () => {
      atual = visita;
      await visita.reload();
      await ver(visita, 'Para quem é a aula');
      await botao(visita, 'Pedir aula experimental').click();
      await ver(visita, 'Diga para quem é a aula.');
      await filtro(visita, 'Para uma criança ou adolescente').click();
      await ver(visita, 'Coloque o seu nome e o seu WhatsApp, não os da criança.');
      await botao(visita, 'Pedir aula experimental').click();
      await ver(visita, 'Informe o seu nome.');
      await campo(visita, 'Seu nome').fill('Nina Nova');
      await campo(visita, 'Seu WhatsApp').fill('8197777');
      await botao(visita, 'Pedir aula experimental').click();
      await ver(visita, 'Informe o WhatsApp com DDD.');
      await campo(visita, 'Seu WhatsApp').fill('81977770000');
      await filtro(visita, 'Instagram').click();
      await filtro(visita, 'Kids').click();
      await ver(visita, /6 a 11 anos/);
      await conferir(visita, 'formulario-cheio');
      await botao(visita, 'Pedir aula experimental').click();
      await ver(visita, 'Recebemos, Nina!');
      await conferir(visita, 'formulario-enviado');
      if (!sql(`select rastro from envios_experimental where academia_id = '${ac()}'`)) problemas.push('o limite por endereço não reconheceu o aparelho');
    });
    await passo('a política de privacidade abre sem login', async () => {
      await visita.reload();
      await botao(visita, 'Política de privacidade').click();
      await ver(visita, 'Quem cuida dos seus dados');
    });
    await passo('a recepção encontra o pedido para chamar', async () => {
      atual = dona;
      await dona.goto(base);
      await ver(dona, '1 interessado para chamar');
      await dona.getByRole('button', { name: 'Avisos, 1 novo' }).filter({ visible: true }).first().waitFor();
      await dona.goto(`${base}/avisos`);
      await dona.getByRole('button', { name: /^Pedido de aula experimental/ }).filter({ visible: true }).last().click();
      await ver(dona, 'Ver interessados');
      await conferir(dona, 'formulario-aviso');
      await botao(dona, 'Ver interessados').click();
      await dona.getByRole('button', { name: /^Nina Nova/ }).click();
      await ver(dona, 'Pediu pelo formulário. A aula é para uma criança ou adolescente. Turma: Kids.');
      if (!(await campo(dona, 'Mensagem').inputValue()).startsWith('Oi, Nina!')) problemas.push('sem a mensagem de primeiro contato');
      await conferir(dona, 'formulario-recebido');
    });
    await passo('trocar o link desliga o antigo', async () => {
      await dona.goto(`${base}/interessados`);
      await botao(dona, 'Formulário de aula experimental').click();
      await botao(dona, 'Trocar o link').click();
      await botao(dona, 'Trocar link').click();
      await ver(dona, 'Link trocado.');
      atual = visita;
      await visita.goto(url);
      await ver(visita, 'Formulário fechado');
      await visita.goto(`${SITE}/experimental/${link()}`);
      await ver(visita, 'Para quem é a aula');
      atual = dona;
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, 'Trocou o link da aula experimental');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
