// Vídeos: cadastro pelo link, faixas, rascunho, o que cada filho vê, graduação que libera e apagar.
// O YouTube é trocado por uma página local: aqui se confere o que o app pede, não o serviço.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 390, 844);
  const mae = await abrir(navegador, 320, 700);
  const pedidos = [];
  for (const p of [dona, rec, mae]) {
    await p.route(/youtube-nocookie\.com|player\.vimeo\.com/, (r) => {
      pedidos.push(r.request().url());
      return r.fulfill({ contentType: 'text/html', body: '<body style="background:#123;color:#fff">tocando</body>' });
    });
    await p.route(/i\.ytimg\.com/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#2b5d8a"/></svg>' }));
  }
  let atual = dona;
  let base = '';
  let erro;
  const ac = () => base.split('/').pop();
  const como = (email, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from contas where email = '${email}'), 'role', 'authenticated')::text, false); ${q}`).split('\n').pop();
  const pessoa = (nome) => sql(`select id from pessoas where academia_id = '${ac()}' and nome = '${nome}'`);
  const igual = (veio, esperado) => {
    if (veio !== esperado) throw new Error(`esperava ${esperado}, veio ${veio}`);
  };
  const entrarPelo = async (p, nome, email, link) => {
    atual = p;
    await p.goto(`${SITE}/convite/${link}`);
    await botao(p, 'Criar minha conta').click();
    await criarConta(p, nome, email);
    await aceitar(p);
    await botao(p, 'Aceitar convite').click();
    await p.waitForURL(base);
  };
  const filtro = (p, nome) => p.getByRole('checkbox', { name: nome, exact: true }).filter({ visible: true }).last();
  try {
    await passo('academia com recepção e uma mãe com dois filhos', async () => {
      await dona.goto(`${SITE}/criar-conta`);
      await criarConta(dona, 'Dora Dono', mail('vdona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('vdona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(rec, 'Rita Recepção', mail('vrec'), como(mail('vdona'), `select criar_convite('${ac()}', '${mail('vrec')}', '{recepcao}')`));
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '2016-03-01'), ('Bia Lima', '2018-03-01'), ('Davi Souza', '1992-01-01')) v(x, d) returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2025-01-01' from n where nome <> 'Marta Mãe'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro) select '${ac()}', id, '${pessoa('Marta Mãe')}', 'Mãe', true from pessoas where academia_id = '${ac()}' and nome like '% Lima'`);
      await entrarPelo(mae, 'Marta Mãe', mail('vmae'), como(mail('vdona'), `select convidar_pessoa('${pessoa('Marta Mãe')}', '${mail('vmae')}')`));
      await mae.goto(`${base}/pagamentos`);
      await ver(mae, 'Nenhuma cobrança');
    });

    const novo = async (link, titulo, assunto, faixas, publicar = true) => {
      await dona.goto(`${base}/videos/publicar`);
      await campo(dona, 'Link do vídeo').fill(link);
      await campo(dona, 'Título').fill(titulo);
      await campo(dona, 'Assunto').fill(assunto);
      if (faixas) for (const f of faixas) await filtro(dona, f).click();
      else await dona.getByRole('switch', { name: 'Todos os níveis' }).click();
      if (!publicar) await dona.getByRole('switch', { name: 'Publicar' }).click();
    };
    const cartao = (p, nome) => p.getByRole('button', { name: new RegExp(`^${nome}`) }).filter({ visible: true });
    // Nomes das faixas vêm do cadastro da academia. Kids é a trilha do Caio e da Bia.
    const faixas = (crianca) => JSON.parse(sql(`select json_agg(n.nome || ', ' || t.nome order by n.ordem) from niveis n join trilhas t on t.id = n.trilha_id where t.academia_id = '${ac()}' and n.ativo and t.id = (select (privado.situacao_graduacao('${pessoa(crianca)}') ->> 'trilha')::uuid)`));
    let infantil;

    await passo('a dona cadastra pelo link, confere e publica', async () => {
      atual = dona;
      infantil = faixas('Caio Lima');
      await dona.goto(`${base}/videos`);
      await ver(dona, 'Nenhum vídeo ainda');
      await botao(dona, 'Cadastrar o primeiro').click();
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Cole o link de um vídeo do YouTube ou do Vimeo.');
      await campo(dona, 'Link do vídeo').fill('https://www.youtube.com/@canal');
      await ver(dona, /Não reconhecemos este link/);
      await campo(dona, 'Link do vídeo').fill('https://youtu.be/aaaaaaaaaaa?si=xyz');
      if (pedidos.length) throw new Error('pediu o vídeo antes do toque');
      await botao(dona, 'Assistir o vídeo').click();
      await dona.frameLocator('iframe').getByText('tocando').waitFor();
      igual(pedidos[0], 'https://www.youtube-nocookie.com/embed/aaaaaaaaaaa?autoplay=1&rel=0&playsinline=1&hl=pt-BR');
      await campo(dona, 'Título').fill('Rolamento e queda segura');
      await campo(dona, 'Assunto').fill('Fundamentos');
      await campo(dona, 'Descrição (opcional)').fill('Queixo no peito e braço que bate no chão.');
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Escolha os níveis, ou libere para todos.');
      await conferir(dona, 'video-novo');
      await dona.getByRole('switch', { name: 'Todos os níveis' }).click();
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Vídeo publicado.');
      await ver(dona, 'Queixo no peito e braço que bate no chão.');
      await conferir(dona, 'video');
    });

    await passo('vídeos por faixa, rascunho e vídeo repetido', async () => {
      await novo('https://www.youtube.com/watch?v=bbbbbbbbbbb', 'Fuga de quadril', 'fundamentos', [infantil[0]]);
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Vídeo publicado.');
      await novo('https://youtube.com/shorts/ccccccccccc', 'Raspagem de gancho', 'Raspagem', [infantil[2], infantil[3]]);
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Vídeo publicado.');
      await novo('https://vimeo.com/123456789/abcdef1234', 'Ainda em edição', 'Raspagem', null, false);
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Rascunho salvo.');
      await ver(dona, 'Rascunho: só quem publica vê');
      await novo('https://youtu.be/aaaaaaaaaaa', 'De novo', 'Raspagem', null);
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Este vídeo já está cadastrado como “Rolamento e queda segura”.');
      await dona.goto(`${base}/videos`);
      await cartao(dona, 'Ainda em edição').waitFor();
      igual(sql(`select count(distinct assunto) from videos where academia_id = '${ac()}'`), '2');
      await conferir(dona, 'videos-equipe');
    });

    await passo('a recepção assiste, mas não publica nem vê rascunho', async () => {
      atual = rec;
      await rec.goto(`${base}/ajustes`);
      await rec.getByRole('button', { name: /^Vídeos/ }).filter({ visible: true }).last().click();
      await cartao(rec, 'Raspagem de gancho').waitFor();
      if (await cartao(rec, 'Ainda em edição').count()) throw new Error('recepção viu o rascunho');
      if (await botao(rec, 'Novo vídeo').count()) throw new Error('recepção viu o botão de publicar');
      await rec.goto(`${base}/videos/publicar`);
      await ver(rec, 'Você não tem acesso a esta área');
    });

    await passo('a mãe vê só o que é da faixa dos filhos, e assiste', async () => {
      atual = mae;
      await mae.goto(base);
      await ver(mae, 'Vídeos para estudar');
      await botao(mae, 'Ver todos os vídeos').click();
      await cartao(mae, 'Fuga de quadril').waitFor();
      if (await cartao(mae, 'Raspagem de gancho').count()) throw new Error('mostrou vídeo de faixa adiante');
      await ver(mae, 'Para todos');
      await conferir(mae, 'videos');
      await cartao(mae, 'Rolamento e queda segura').click();
      await botao(mae, 'Assistir Rolamento e queda segura').click();
      await mae.frameLocator('iframe').getByText('tocando').waitFor();
      if (await botao(mae, 'Editar').count()) throw new Error('mãe viu o botão de editar');
      const travado = sql(`select id from videos where academia_id = '${ac()}' and titulo = 'Raspagem de gancho'`);
      await mae.goto(`${base}/videos/${travado}`);
      await ver(mae, 'Este vídeo não está disponível');
    });

    await passo('o Caio gradua e o vídeo novo aparece só para ele', async () => {
      sql(`insert into graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data) select '${ac()}', '${pessoa('Caio Lima')}', n.id, 0, 'inicial', '2026-12-01' from niveis n join trilhas t on t.id = n.trilha_id where t.academia_id = '${ac()}' and n.nome || ', ' || t.nome = $$${infantil[2]}$$`);
      await mae.goto(`${base}/videos`);
      await cartao(mae, 'Raspagem de gancho').waitFor();
      await ver(mae, 'Para Caio');
      await filtro(mae, 'Bia').click();
      await cartao(mae, 'Fuga de quadril').waitFor();
      if (await cartao(mae, 'Raspagem de gancho').count()) throw new Error('mostrou para a irmã');
      await filtro(mae, 'Caio').click();
      await cartao(mae, 'Raspagem de gancho').click();
      await botao(mae, 'Assistir Raspagem de gancho').waitFor();
      await conferir(mae, 'video-em-pe');
    });

    await passo('a dona edita, apaga, e tudo fica no histórico', async () => {
      atual = dona;
      await dona.goto(`${base}/videos`);
      await cartao(dona, 'Fuga de quadril').click();
      await botao(dona, 'Editar').click();
      await campo(dona, 'Título').fill('Fuga de quadril no chão');
      await botao(dona, 'Salvar vídeo').click();
      await ver(dona, 'Vídeo publicado.');
      await ver(dona, 'Fuga de quadril no chão');
      await botao(dona, 'Apagar').click();
      await botao(dona, 'Apagar vídeo').click();
      await ver(dona, 'Vídeo apagado.');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, 'Apagou o vídeo Fuga de quadril no chão');
      await ver(dona, 'Cadastrou o vídeo Ainda em edição. Está como rascunho');
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico sem frase para alguma ação');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
