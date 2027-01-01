// Eventos: criar, inscrever de graça e pagando, mudar de lugar, presença, medalha, cancelar e permissões.
const { chromium, SITE, mail, sql, problemas, abrir, conferir, botao, campo, ver, criarConta, aceitar, passo, fim } = require('./apoio');

(async () => {
  const navegador = await chromium.launch();
  const dona = await abrir(navegador, 1366, 768);
  const rec = await abrir(navegador, 390, 844);
  const mae = await abrir(navegador, 320, 700);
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
      await criarConta(dona, 'Dora Dono', mail('edona'));
      await aceitar(dona);
      base = `${SITE}/a/${como(mail('edona'), `select criar_academia('Academia Demonstração', 'Recife', '#22b196', 'Centro')`)}`;
      await entrarPelo(rec, 'Rita Recepção', mail('erec'), como(mail('edona'), `select criar_convite('${ac()}', '${mail('erec')}', '{recepcao}')`));
      sql(`with n as (insert into pessoas (academia_id, nome, nascimento) select '${ac()}', x, d::date from (values ('Marta Mãe', '1985-01-01'), ('Caio Lima', '2016-03-01'), ('Bia Lima', '2018-03-01'), ('Davi Souza', '1992-01-01')) v(x, d) returning id, nome)
        insert into alunos (id, academia_id, unidade_id, matricula, inicio) select id, '${ac()}', (select id from unidades where academia_id = '${ac()}'), row_number() over (order by nome), '2025-01-01' from n where nome <> 'Marta Mãe'`);
      sql(`insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro) select '${ac()}', id, '${pessoa('Marta Mãe')}', 'Mãe', true from pessoas where academia_id = '${ac()}' and nome like '% Lima'`);
      await entrarPelo(mae, 'Marta Mãe', mail('emae'), como(mail('edona'), `select convidar_pessoa('${pessoa('Marta Mãe')}', '${mail('emae')}')`));
      await mae.goto(`${base}/pagamentos`);
      await ver(mae, 'Nenhuma cobrança');
    });

    const dia = (n) => sql(`select to_char(privado.hoje('${ac()}') + ${n}, 'DD/MM/YYYY')`);
    const evento = (titulo) => sql(`select id from eventos where academia_id = '${ac()}' and titulo = '${titulo}'`);
    const linha = (p, nome) => p.getByRole('button', { name: new RegExp(nome) }).filter({ visible: true }).first();
    const preencher = async (titulo, n, outros = {}) => {
      await dona.goto(`${base}/eventos/editar`);
      await campo(dona, 'Nome').fill(titulo);
      await campo(dona, 'Dia').fill(dia(n));
      await campo(dona, 'Começa às').fill('09:00');
      await campo(dona, 'Local').fill('Tatame central');
      for (const [c, v] of Object.entries(outros)) await campo(dona, c).fill(v);
    };

    await passo('a dona cria um seminário de graça e avisa', async () => {
      atual = dona;
      await dona.goto(`${base}/eventos`);
      await ver(dona, 'Nenhum evento ainda');
      await botao(dona, 'Criar o primeiro').click();
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Dê um nome ao evento.');
      await preencher('Seminário de guarda', -1, { 'Termina às': '12:00' });
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Escolha um dia e uma hora que ainda não passaram.');
      await campo(dona, 'Dia').fill(dia(10));
      await campo(dona, 'Descrição (opcional)').fill('Leve kimono e água.');
      await conferir(dona, 'evento-novo');
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Evento publicado.');
      await ver(dona, /das 09:00 às 12:00/);
      await ver(dona, 'Ninguém se inscreveu ainda.');
    });

    await passo('competição paga com vagas, evento de adulto e rascunho', async () => {
      await preencher('Copa da cidade', 12, { 'Preço por pessoa (R$)': '9000', Vagas: '2', 'Idade máxima': '15', 'Link do organizador (opcional)': 'copa.exemplo.com.br/2027' });
      await dona.getByRole('radio', { name: 'Competição' }).click();
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Evento publicado.');
      await ver(dona, 'Restam 2 vagas');
      await preencher('Treino de adultos', 5, { 'Idade mínima': '18' });
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Evento publicado.');
      await preencher('Ideia para julho', 60);
      await dona.getByRole('switch', { name: 'Publicar' }).click();
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Rascunho salvo.');
      await dona.goto(`${base}/eventos`);
      await ver(dona, 'Rascunhos');
      await conferir(dona, 'eventos-equipe');
    });

    await passo('a mãe vê o que serve, inscreve os dois e paga um', async () => {
      atual = mae;
      await mae.goto(base);
      await ver(mae, 'Eventos');
      await botao(mae, 'Ver todos os eventos').click();
      const clarao = await mae.evaluate(() => [...document.querySelectorAll('div')].some((e) => e.offsetWidth > 250 && e.offsetHeight > 300 && getComputedStyle(e).backgroundColor === 'rgb(242, 242, 242)'));
      if (clarao) problemas.push('fundo claro atrás da tela escura');
      await linha(mae, 'Copa da cidade').waitFor();
      if (await linha(mae, 'Treino de adultos').count()) throw new Error('mostrou evento de adulto');
      if (await linha(mae, 'Ideia para julho').count()) throw new Error('mostrou rascunho');
      await conferir(mae, 'eventos-familia');
      await linha(mae, 'Seminário de guarda').click();
      await botao(mae, 'Inscrever Caio').click();
      await ver(mae, 'Inscrição confirmada');
      await mae.goto(`${base}/eventos/${evento('Copa da cidade')}`);
      for (const n of ['Caio', 'Bia']) {
        await botao(mae, `Inscrever ${n}`).click();
        await mae.getByRole('button', { name: /^Inscrever por R/ }).filter({ visible: true }).click();
        await botao(mae, new RegExp(`^Pagar .* da inscrição de ${n}$`)).waitFor();
      }
      await ver(mae, 'Vagas esgotadas');
      await conferir(mae, 'evento-familia');
      await botao(mae, /^Pagar .* da inscrição de Caio$/).click();
      await ver(mae, 'Evento: Copa da cidade');
      await botao(mae, 'Ver o evento').click();
      await botao(mae, 'Cancelar inscrição de Bia').click();
      await botao(mae, 'Confirmar cancelamento').click();
      await ver(mae, 'Resta 1 vaga');
      igual(sql(`select string_agg(i.situacao || '/' || c.situacao, ',' order by i.situacao) from evento_inscricoes i join cobrancas c on c.id = i.cobranca_id where i.academia_id = '${ac()}'`), 'inscrito/aberta,cancelado/cancelada');
      await mae.goto(`${base}/eventos/${evento('Treino de adultos')}`);
      await ver(mae, /não tem acesso|Não foi possível|não encontr/i);
      // A recusa do servidor é o que se espera aqui.
      for (let i = problemas.length - 1; i >= 0; i--) if (/403/.test(problemas[i])) problemas.splice(i, 1);
    });

    await passo('a recepção vê o evento, mas não os inscritos nem o formulário', async () => {
      atual = rec;
      await rec.goto(`${base}/ajustes`);
      await rec.getByRole('button', { name: /^Eventos/ }).filter({ visible: true }).last().click();
      await linha(rec, 'Copa da cidade').click();
      await ver(rec, 'Resta 1 vaga');
      if (await rec.getByText('Inscritos').count()) throw new Error('recepção viu os inscritos');
      await rec.goto(`${base}/eventos/editar`);
      await ver(rec, 'Você não tem acesso a esta área');
    });

    await passo('a dona inscreve pelo balcão e muda o local', async () => {
      atual = dona;
      await dona.goto(`${base}/eventos/${evento('Copa da cidade')}`);
      await ver(dona, 'Caio Lima');
      await botao(dona, 'Inscrever aluno').click();
      await dona.getByRole('button', { name: /^Davi Souza/ }).filter({ visible: true }).click();
      await ver(dona, /Fora da idade deste evento/);
      await botao(dona, 'Escolher outra pessoa').click();
      await dona.getByRole('button', { name: /^Bia Lima/ }).filter({ visible: true }).click();
      await botao(dona, 'Inscrever Bia').click();
      await ver(dona, 'Inscrição feita.');
      await ver(dona, /2 pessoas, 2 a pagar/);
      if (await botao(dona, 'Inscrever aluno').count()) throw new Error('deixou inscrever sem vaga');
      await conferir(dona, 'evento-equipe');
      await botao(dona, 'Editar').click();
      await campo(dona, 'Local').fill('Ginásio municipal');
      await campo(dona, 'Vagas').fill('1');
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Já há 2 inscritos. As vagas não podem ser menos que isso.');
      await campo(dona, 'Vagas').fill('2');
      await botao(dona, 'Salvar evento').click();
      await ver(dona, 'Evento atualizado.');
      atual = mae;
      await mae.goto(`${base}/avisos`);
      await ver(mae, 'Mudança: Copa da cidade');
      await mae.getByRole('button', { name: /Mudança: Copa da cidade/ }).filter({ visible: true }).first().click();
      await botao(mae, 'Ver o evento').click();
      await ver(mae, 'Ginásio municipal');
    });

    await passo('no dia: presença, medalha e a ficha do Caio', async () => {
      atual = dona;
      sql(`update eventos set comeca = now() - interval '1 minute' where id = '${evento('Copa da cidade')}'`);
      await dona.goto(`${base}/eventos/${evento('Copa da cidade')}`);
      await filtro(dona, 'Bia Lima veio').click();
      await ver(dona, /1 presente/);
      await botao(dona, 'Opções de Caio Lima').click();
      await botao(dona, 'Registrar resultado').click();
      await botao(dona, 'Salvar resultado').click();
      await ver(dona, 'Informe a categoria.');
      await campo(dona, 'Categoria').fill('Mirim cinza, leve');
      await filtro(dona, 'Ouro').click();
      await botao(dona, 'Salvar resultado').click();
      await ver(dona, 'Resultado salvo.');
      await ver(dona, /1 ouro/);
      await conferir(dona, 'evento-dia');
      await dona.goto(`${base}/alunos/${pessoa('Caio Lima')}`);
      await ver(dona, 'Competições');
      atual = mae;
      await mae.goto(`${base}/familia/${pessoa('Caio Lima')}`);
      await ver(mae, /Ouro em Mirim cinza, leve/);
    });

    await passo('a dona cancela o seminário, apaga o rascunho e confere o histórico', async () => {
      atual = dona;
      await dona.goto(`${base}/eventos/${evento('Seminário de guarda')}`);
      await ver(dona, 'Caio Lima');
      await botao(dona, 'Cancelar evento').click();
      await ver(dona, 'Cancelar este evento?');
      await botao(dona, 'Cancelar evento').click();
      await ver(dona, 'Escreva o motivo. Quem se inscreveu vai ler.');
      await campo(dona, 'Motivo').fill('O convidado adoeceu.');
      await botao(dona, 'Cancelar evento').click();
      await ver(dona, 'Evento cancelado.');
      await dona.goto(`${base}/eventos/${evento('Ideia para julho')}`);
      await botao(dona, 'Apagar').click();
      await botao(dona, 'Apagar evento').click();
      await ver(dona, 'Evento apagado.');
      await dona.goto(`${base}/ajustes/historico`);
      await ver(dona, 'Cancelou o evento Seminário de guarda. Motivo: O convidado adoeceu.');
      await ver(dona, 'Registrou o resultado de Caio Lima em Copa da cidade: Ouro, Mirim cinza, leve');
      if (await dona.getByText('Fez uma alteração').count()) problemas.push('histórico sem frase para alguma ação');
      atual = mae;
      await mae.goto(`${base}/eventos/${evento('Seminário de guarda')}`);
      await ver(mae, 'O convidado adoeceu.');
      await conferir(mae, 'evento-cancelado');
    });
  } catch (e) {
    erro = e;
  }
  await fim(navegador, erro, atual);
})();
