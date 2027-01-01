-- Matrícula online, família, saúde, documentos, importação e exclusão. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create schema t;
grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid, txt text);
grant select, insert, update on t.v to authenticated, anon;
create function t.id(x text) returns uuid language sql stable as $$ select id from t.v where n = x $$;
create function t.txt(x text) returns text language sql stable as $$ select txt from t.v where n = x $$;
create function t.entrar(quem text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', t.id(quem), 'role', 'authenticated')::text, true);
end $$;
create function t.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function t.papeis(quem text) returns text language sql security definer as $$
  select string_agg(vp.papel::text, ',' order by vp.papel) from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id where v.conta_id = t.id(quem) and v.academia_id = t.id('A') and v.ativo $$;
create function t.termo(x text) returns uuid language sql security definer as $$ select id from public.termos where tipo::text = x and vigente $$;
create function t.pessoa(x text) returns uuid language sql security definer as $$ select id from public.pessoas where nome = x and academia_id = t.id('A') $$;
create function t.aula(dias int) returns uuid language sql security definer as $$
  select id from public.aulas where turma_id = t.id('turma') and data = (now() at time zone 'America/Sao_Paulo')::date + dias $$;
create function t.conta(x text) returns bigint language plpgsql security definer as $$ declare n bigint; begin execute 'select count(*) from ' || x into n; return n; end $$;
-- Pedido pronto: filho de quem está logado, ou a própria pessoa.
create function t.pedido(nome text, nasc text, extra jsonb default '{}', al jsonb default '{}') returns uuid language sql as $$
  select enviar_matricula(t.txt('link'), jsonb_build_object('proprio', false, 'aluno', jsonb_build_object('nome', nome, 'nascimento', nasc) || al,
    'responsavel', '{"nome":"Marta Lima","telefone":"(81) 98888-7777","cpf":"529.982.247-25","parentesco":"Mãe"}'::jsonb,
    'unidade_id', t.id('unidade'), 'termo_matricula', t.termo('matricula')) || extra) $$;
grant execute on all functions in schema t to authenticated, anon;

insert into t.v (n, id) select n, gen_random_uuid() from unnest(array['dono', 'recepcao', 'prof', 'mae', 'adulto', 'teen', 'curioso', 'tia']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade') and v.n <> 'curioso';

select t.entrar('dono');
insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
insert into t.v (n, id) select 'unidade', id from unidades;
insert into t.v (n, txt) values ('cr', criar_convite(t.id('A'), 'recepcao@teste.local', '{recepcao}')), ('cp', criar_convite(t.id('A'), 'prof@teste.local', '{professor}'));
select t.entrar('recepcao'); select aceitar_convite(t.txt('cr'));
select t.entrar('prof'); select aceitar_convite(t.txt('cp'));
select t.entrar('dono');
insert into t.v (n, id) values ('turma', salvar_turma(t.id('A'), null, jsonb_build_object('nome', 'Kids', 'vagas', 2, 'unidade_id', t.id('unidade'), 'exige_reserva', true, 'idade_min', 4, 'idade_max', 12,
  'professores', (select jsonb_agg(v.id) from vinculos v where v.conta_id = t.id('prof')),
  'horarios', (select jsonb_agg(jsonb_build_object('dia', d, 'hora', '23:59', 'duracao', 60)) from generate_series(0, 6) d))));
insert into t.v (n, txt) values ('link', link_matricula(t.id('A')) ->> 'codigo');

-- ------------------------------------------------------------ página pública
select t.sair();
set local role anon;
select is(ver_matricula(t.txt('link')) ->> 'academia', 'Academia A', 'a página de matrícula abre sem login');
select is(ver_matricula(t.txt('link')) #>> '{turmas,0,nome}', 'Kids', 'mostra as turmas');
select is(ver_matricula('errado'), null, 'link errado não mostra nada');
select throws_ok($$ select enviar_matricula('x', '{}') $$, '42501', null, 'sem login não envia');
select throws_ok($$ select * from pedidos_matricula $$, '42501', null, 'sem login não lê pedidos');
reset role;
select t.entrar('curioso');
select throws_ok($$ select t.pedido('Ana', '2018-01-01') $$, 'P0001', 'Aceite os termos para continuar.', 'sem aceitar os termos não envia');

-- ------------------------------------------------------------ pedidos
select t.entrar('mae');
select throws_ok($$ select t.pedido('Caio Lima', '2018-01-01', '{"termo_matricula":null}') $$, 'P0001', 'Leia e aceite a autorização para continuar.', 'sem autorização não envia');
select throws_ok($$ select t.pedido('Caio Lima', '2018-01-01', jsonb_build_object('termo_matricula', t.termo('saude'))) $$, 'P0001', null, 'um termo não vale pelo outro');
select throws_ok($$ select t.pedido('Caio Lima', '2018-01-01', '{"saude":{"respostas":[false,false,false,false,false,false,false]}}') $$, 'P0001', null, 'saúde exige autorização própria');
select throws_ok($$ select t.pedido('Caio Lima', '2018-01-01', jsonb_build_object('termo_saude', t.termo('saude'), 'saude', '{"respostas":[true]}'::jsonb)) $$, 'P0001', 'Responda todas as perguntas de saúde.', 'questionário incompleto é recusado');
select throws_ok($$ select t.pedido('Caio Lima', '2018-01-01', '{}', '{"cpf":"123"}') $$, 'P0001', 'CPF inválido. Confira os números.', 'CPF errado é recusado');
select throws_ok($$ select t.pedido('Caio Lima', '2018-01-01', '{}', '{"cpf":"529.982.247-25"}') $$, 'P0001', 'O CPF do aluno é igual ao do responsável.', 'CPF igual ao do responsável é recusado');
select throws_ok($$ select t.pedido('Caio Lima', '2012-01-01', '{"proprio":true}', '{"telefone":"81988887777"}') $$, 'P0001', 'Para menores de 18 anos, quem faz a matrícula é o responsável.', 'menor não se matricula sozinho');
insert into t.v (n, id) values ('p1', t.pedido('Caio Lima', '2018-01-01', jsonb_build_object('turma_id', t.id('turma'), 'termo_saude', t.termo('saude'),
  'saude', '{"respostas":[false,false,false,false,false,false,true],"observacao":"Usa bombinha","alerta":"Asma: bombinha na mochila"}'::jsonb)));
select throws_ok($$ select t.pedido('CAIO LIMA', '2018-01-01') $$, 'P0001', 'Este pedido já foi enviado e está em análise.', 'o mesmo pedido não entra duas vezes');
insert into t.v (n, id) values ('p2', t.pedido('Lia Lima', '2020-06-05', jsonb_build_object('turma_id', t.id('turma')))), ('p3', t.pedido('Téo Lima', '2012-02-02')), ('p4', t.pedido('Erro Lima', '2019-01-01'));
select is(jsonb_array_length(meu_acesso() -> 'pedidos'), 4, 'quem enviou acompanha os pedidos');
select is(meu_acesso() ->> 'academias', '[]', 'antes da aprovação, não entra na academia');
select throws_ok($$ select ver_pedido(t.id('p1')) $$, '42501', null, 'quem enviou não abre a análise');
select throws_ok($$ select aprovar_pedido(t.id('p1'), current_date) $$, '42501', null, 'quem enviou não se aprova');
select throws_ok($$ select * from pedidos_matricula $$, '42501', null, 'a tabela de pedidos não é lida direto');

-- ------------------------------------------------------------ análise
select t.entrar('prof');
select throws_ok($$ select * from listar_pedidos(t.id('A')) $$, '42501', null, 'professor não vê pedidos');
select throws_ok($$ select aprovar_pedido(t.id('p1'), current_date) $$, '42501', null, 'professor não aprova');
select t.entrar('recepcao');
select is((select count(*)::int from listar_pedidos(t.id('A'))), 4, 'recepção vê os pedidos');
select is((pendencias(t.id('A')) ->> 'matriculas')::int, 4, 'e quantos faltam analisar');
select ok(ver_pedido(t.id('p1')) ->> 'respondeu_saude' = 'true' and ver_pedido(t.id('p1'))::text !~ '(bombinha|respostas)', 'a análise diz que respondeu, sem mostrar a saúde');
select is(aprovar_pedido(t.id('p1'), current_date, t.id('turma')) ->> 'inscricao', 'inscrito', 'aprova e já inclui na turma');
select throws_ok($$ select aprovar_pedido(t.id('p1'), current_date) $$, '42501', null, 'não aprova duas vezes');
select is(ver_pedido(t.id('p2')) #>> '{responsavel_existente,dependentes,0}', 'Caio Lima', 'o segundo filho reconhece a mãe');
select is(aprovar_pedido(t.id('p2'), current_date, t.id('turma')) ->> 'inscricao', 'inscrito', 'aprova a irmã');
select aprovar_pedido(t.id('p3'), current_date);
select recusar_pedido(t.id('p4'), 'Cadastro repetido');
select is(t.conta($$ public.pessoas where nome = 'Marta Lima' and academia_id = t.id('A') $$), 1::bigint, 'uma mãe só para os três filhos');
select t.sair();
select is((select aluno::text || coalesce(responsavel::text, '') || coalesce(saude::text, '') from pedidos_matricula where id = t.id('p4')), '{"nome": "Erro Lima"}', 'recusado: os dados enviados são apagados');
select is(t.papeis('mae'), 'responsavel', 'a mãe entra como responsável');
insert into t.v (n, id) values ('caio', t.pessoa('Caio Lima')), ('lia', t.pessoa('Lia Lima')), ('teo', t.pessoa('Téo Lima')), ('marta', t.pessoa('Marta Lima'));
select is((select count(*)::int from aluno_consentimentos where aluno_id = t.id('caio') and por = 'mae'), 2, 'fica a prova de quem autorizou o quê');

-- Um cadastro feito no balcão é aproveitado
select t.entrar('recepcao');
insert into t.v (n, id) values ('nina', salvar_aluno(t.id('A'), null, jsonb_build_object('nome', 'Nina Reis', 'nascimento', '2019-03-03', 'inicio', current_date, 'unidade_id', t.id('unidade')), '{"nome":"Rita Reis","parentesco":"Tia","telefone":"81977776666"}'));
select t.entrar('tia');
insert into t.v (n, id) values ('p5', t.pedido('Nina Reis', '2019-03-03', '{"responsavel":{"nome":"Rita Reis","telefone":"81977776666","parentesco":"Tia"}}'));
select t.entrar('recepcao');
select is((ver_pedido(t.id('p5')) #>> '{parecidos,0,id}')::uuid, t.id('nina'), 'a análise avisa que já existe cadastro parecido');
select throws_ok($$ select aprovar_pedido(t.id('p5'), current_date) $$, 'P0001', 'Já existe um aluno com este nome e data de nascimento.', 'não cria aluno repetido');
select aprovar_pedido(t.id('p5'), current_date, null, t.id('nina'));
select is(t.conta($$ public.pessoas where nome = 'Rita Reis' and conta_id is not null $$), 1::bigint, 'liga a conta ao responsável que já existia');

-- Adulto
select t.entrar('adulto');
insert into t.v (n, id) values ('p6', t.pedido('Davi Sá', '1990-01-01', '{"proprio":true}', '{"telefone":"81966665555"}'));
select t.entrar('recepcao');
insert into t.v (n, id) values ('davi', (aprovar_pedido(t.id('p6'), current_date) ->> 'aluno')::uuid);
select is(t.papeis('adulto'), 'aluno', 'adulto entra como aluno');
-- A mãe também quer treinar
select t.entrar('mae');
select is(ver_matricula(t.txt('link')) ->> 'ja_sou', 'Marta Lima', 'a página reconhece quem já tem cadastro');
insert into t.v (n, id) values ('p7', t.pedido('Marta Lima', '1988-01-01', '{"proprio":true}', '{"telefone":"81988887777"}'));
select t.entrar('recepcao');
select is((aprovar_pedido(t.id('p7'), current_date) ->> 'aluno')::uuid, t.id('marta'), 'responsável que se matricula continua com um cadastro só');
select is(t.papeis('mae'), 'aluno,responsavel', 'e acumula as duas funções');

-- ------------------------------------------------------------ o que a família vê e faz
select t.entrar('mae');
select is(jsonb_array_length(minha_familia(t.id('A'))), 4, 'a mãe vê ela e os três filhos');
select is(meu_acesso() #>> '{academias,0,permissoes}', '[]', 'sem nenhuma permissão da equipe');
select throws_ok($$ select * from listar_alunos(t.id('A')) $$, '42501', null, 'não lista alunos');
select throws_ok($$ select ver_aluno(t.id('caio')) $$, '42501', null, 'não abre a ficha interna, nem do filho');
select throws_ok($$ select ver_minha_ficha(t.id('davi')) $$, '42501', null, 'não vê aluno de outra família');
select throws_ok($$ select ver_saude(t.id('nina')) $$, '42501', null, 'não vê saúde de outra família');
select is((select count(*)::int from contas), 1, 'não vê outras contas');
select is((select count(*)::int from vinculos), 1, 'não vê a equipe');
select is((select count(*)::int from minhas_aulas(t.id('A'), current_date, 2) where estado = 'reservar'), 4, 'vê as aulas dos dois filhos da turma');
select is(reservar_aula(t.aula(1), t.id('caio'))::text, 'confirmada', 'reserva para o primeiro filho');
select is(reservar_aula(t.aula(1), t.id('lia'))::text, 'confirmada', 'reserva para a segunda');
select throws_ok($$ select reservar_aula(t.aula(1), t.id('teo')) $$, 'P0001', 'Fale com a academia para entrar nesta turma.', 'quem não está na turma não reserva');
select throws_ok($$ select reservar_aula(t.aula(1), t.id('davi')) $$, '42501', null, 'não reserva para outra família');
select throws_ok($$ select cancelar_reserva(t.aula(1), t.id('davi')) $$, '42501', null, 'nem cancela');
select is((select string_agg(x ->> 'estado', ',') from jsonb_array_elements(ver_aula(t.aula(1)) -> 'familia') x), 'reserva,reserva', 'a aula mostra a reserva dos filhos');
select ok(ver_aula(t.aula(1))::text !~ '(Davi|Nina|Asma)', 'e nada de outros alunos nem de saúde');
select is(cancelar_reserva(t.aula(1), t.id('lia')), '{}', 'cancela sem saber quem estava na fila');
select throws_ok($$ select inscrever_aluno(t.id('turma'), t.id('teo')) $$, '42501', null, 'não muda de turma sozinha');
select atualizar_contato(t.id('caio'), '{"endereco":"Rua A, 10","cpf":"111.444.777-35","nome":"Outro"}');
select ok(ver_minha_ficha(t.id('caio')) #>> '{privado,endereco}' = 'Rua A, 10' and ver_minha_ficha(t.id('caio')) #>> '{privado,cpf}' is null and ver_minha_ficha(t.id('caio')) ->> 'nome' = 'Caio Lima', 'corrige o contato, mas não nome nem CPF');
select throws_ok($$ select atualizar_contato(t.id('davi'), '{"endereco":"x"}') $$, '42501', null, 'não corrige o de outra família');
select is(jsonb_array_length(exportar_meus_dados() -> 'fichas'), 4, 'baixa os dados dela e dos filhos');

-- ------------------------------------------------------------ saúde
select is(ver_saude(t.id('caio')) #>> '{ficha,observacao}', 'Usa bombinha', 'a mãe lê as respostas do filho');
select is(ver_saude(t.id('caio')) ->> 'acessos', '[]', 'e a leitura dela não conta como acesso da equipe');
select t.entrar('recepcao');
select throws_ok($$ select ver_saude(t.id('caio')) $$, '42501', null, 'recepção não abre o questionário');
select ok(ver_aluno(t.id('caio')) ->> 'saude' = 'respondida' and ver_aluno(t.id('caio')) ->> 'alerta' is null and ver_aluno(t.id('caio'))::text !~ 'bombinha', 'recepção sabe só que foi respondido');
select t.entrar('prof');
select throws_ok($$ select ver_saude(t.id('caio')) $$, '42501', null, 'professor não abre sem permissão');
select is(ver_aluno(t.id('caio')) ->> 'alerta', 'Asma: bombinha na mochila', 'professor da turma vê o aviso autorizado');
select is(ver_aula(t.aula(1)) -> 'alertas' ->> t.id('caio')::text, 'Asma: bombinha na mochila', 'inclusive na aula');
select t.entrar('dono');
select definir_permissao_papel(t.id('A'), 'professor', 'saude.ver', true);
select t.entrar('prof');
select is(ver_saude(t.id('caio')) ->> 'situacao', 'respondida', 'professor liberado lê o do aluno dele');
select throws_ok($$ select ver_saude(t.id('davi')) $$, '42501', null, 'mas não o de quem não é aluno dele');
select t.entrar('mae');
select is(ver_saude(t.id('caio')) #>> '{acessos,0,quem}', 'prof', 'a família vê quem da equipe leu');
select t.sair();
select throws_ok('delete from saude_acessos', '42501', null, 'o registro de leitura não pode ser apagado');
select throws_ok('update saude_acessos set conta_id = gen_random_uuid()', '42501', null, 'nem alterado');
select t.entrar('tia');
select throws_ok($$ select apagar_saude(t.id('caio')) $$, '42501', null, 'outra família não apaga a saúde');
select t.entrar('mae');
select throws_ok($$ select responder_saude(t.id('lia'), '{"respostas":[false,false,false,false,false,false,false]}', null) $$, 'P0001', null, 'responder também exige autorização');
select responder_saude(t.id('lia'), '{"respostas":[false,false,false,false,false,false,false]}', t.termo('saude'));
select is(ver_minha_ficha(t.id('lia')) ->> 'saude', 'respondida', 'responde depois da matrícula');
select apagar_saude(t.id('caio'));
select is(t.conta($$ public.aluno_saude where aluno_id = t.id('caio') $$), 0::bigint, 'retirar a autorização apaga as respostas');
select is(t.conta($$ public.aluno_consentimentos where aluno_id = t.id('caio') and revogado_em is not null $$), 1::bigint, 'e marca a retirada');

-- ------------------------------------------------------------ foto e documentos
insert into t.v (n, txt) select 'pasta', t.id('A') || '/' || t.id('caio') || '/';
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('alunos', t.txt('pasta') || 'foto-00000001.jpg', auth.uid()::text), ('alunos', t.txt('pasta') || 'doc-00000001.pdf', auth.uid()::text), ('alunos', t.txt('pasta') || 'doc-00000002.pdf', auth.uid()::text) $$, 'a mãe envia arquivos do filho');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('alunos', t.id('A') || '/' || t.id('davi') || '/doc-00000001.pdf') $$, '42501', null, 'não envia para outro aluno');
select gravar_foto(t.id('caio'), t.txt('pasta') || 'foto-00000001.jpg');
select registrar_documento(t.id('caio'), t.txt('pasta') || 'doc-00000001.pdf', 'atestado', 'Atestado', current_date + 90);
select registrar_documento(t.id('caio'), t.txt('pasta') || 'doc-00000002.pdf', 'identidade', 'RG');
select throws_ok($$ select registrar_documento(t.id('caio'), t.txt('pasta') || 'doc-00000009.pdf', 'outro', 'x') $$, 'P0001', null, 'não registra arquivo que não chegou');
select t.sair();
insert into t.v (n, id) select tipo::text, id from aluno_documentos where aluno_id = t.id('caio');
select t.entrar('tia');
select is((select count(*)::int from storage.objects where bucket_id = 'alunos'), 0, 'outra família não lê os arquivos');
select throws_ok($$ select abrir_documento(t.id('identidade')) $$, '42501', null, 'nem abre o documento');
select t.entrar('recepcao');
select is((select count(*)::int from storage.objects where bucket_id = 'alunos'), 2, 'recepção lê a foto e a identidade, não o atestado');
select throws_ok($$ select abrir_documento(t.id('atestado')) $$, '42501', null, 'atestado é saúde: exige permissão própria');
select throws_ok($$ select apagar_documento(t.id('atestado')) $$, '42501', null, 'recepção não apaga atestado');
select t.entrar('dono');
select is((select count(*)::int from storage.objects where name = t.txt('pasta') || 'doc-00000001.pdf'), 0, 'nem o dono lê o atestado sem registrar');
select abrir_documento(t.id('atestado'));
select is((select count(*)::int from storage.objects where name = t.txt('pasta') || 'doc-00000001.pdf'), 1, 'depois de registrado, abre');
select is(ver_saude(t.id('caio')) #>> '{acessos,0,o_que}', 'atestado', 'a leitura do atestado fica registrada');
select t.entrar('prof');
select is((select count(*)::int from storage.objects where bucket_id = 'alunos'), 1, 'professor lê só a foto');
select throws_ok($$ select apagar_documento(t.id('identidade')) $$, '42501', null, 'professor não apaga identidade');

-- ------------------------------------------------------------ convite de acesso
select t.entrar('recepcao');
select throws_ok($$ select convidar_pessoa(t.id('teo'), 'teen@teste.local') $$, 'P0001', 'Para menores de 18 anos, quem libera o acesso é o responsável, na conta dele.', 'a equipe não libera acesso de menor');
select throws_ok($$ select convidar_pessoa(t.id('davi'), 'x@teste.local') $$, 'P0001', 'Esta pessoa já tem acesso.', 'não convida quem já tem acesso');
select t.entrar('mae');
select throws_ok($$ select convidar_pessoa(t.id('caio'), 'teen@teste.local') $$, 'P0001', 'Antes dos 13 anos, o acesso é só pela conta do responsável.', 'menor de 13 nunca tem login');
insert into t.v (n, txt) values ('ct', convidar_pessoa(t.id('teo'), 'teen@teste.local'));
select t.sair();
set local role anon;
select is(ver_convite(t.txt('ct')) ->> 'para', 'Téo', 'o convite abre sem login, só com o primeiro nome');
reset role;
select t.entrar('curioso');
select throws_ok($$ select aceitar_convite(t.txt('ct')) $$, 'P0001', null, 'outra pessoa não aceita');
select t.entrar('teen');
select is(aceitar_convite(t.txt('ct')), t.id('A'), 'o adolescente entra');
select is(t.papeis('teen'), 'aluno', 'como aluno');
select throws_ok($$ select aceitar_convite(t.txt('ct')) $$, 'P0001', null, 'o convite vale uma vez');
select is(ver_minha_ficha(t.id('teo')) ->> 'cuida', 'false', 'vê a própria ficha');
select throws_ok($$ select atualizar_contato(t.id('teo'), '{"telefone":"81911112222"}') $$, '42501', null, 'mas quem altera é o responsável');
select throws_ok($$ select t.pedido('Filho', '2024-01-01') $$, 'P0001', 'A matrícula precisa ser feita por um adulto.', 'menor não matricula ninguém');
select t.entrar('mae');
select retirar_acesso_pessoa(t.id('teo'));
select is(t.papeis('teen'), null, 'a mãe retira o acesso na hora');

-- Equipe que também é aluna
select t.entrar('dono');
insert into t.v (n, txt) values ('ce', criar_convite(t.id('A'), 'adulto@teste.local', '{professor}'));
select t.entrar('adulto');
select aceitar_convite(t.txt('ce'));
select is(t.papeis('adulto'), 'professor,aluno', 'aluno pode virar professor');
select t.entrar('dono');
select definir_acesso((select id from vinculos where conta_id = t.id('adulto')), false);
select is(t.papeis('adulto'), 'aluno', 'sair da equipe não tira o acesso de aluno');
select is((select count(*)::int from contas), 3, 'o dono vê as contas da equipe, não as de alunos e responsáveis');

-- ------------------------------------------------------------ importação
select t.entrar('prof');
select throws_ok($$ select importar_alunos(t.id('A'), '[{}]') $$, '42501', null, 'professor não importa');
select t.entrar('recepcao');
insert into t.v (n, txt) values ('plan', '[{"nome":"Ivo Paz","nascimento":"2016-01-01","responsavel_nome":"Zé Paz","responsavel_telefone":"81955554444","parentesco":"Pai"},
  {"nome":"Eva Paz","nascimento":"2018-01-01","responsavel_nome":"ze paz","responsavel_telefone":"(81) 95555-4444","parentesco":"Pai"},{"nome":"Gil Adulto","nascimento":"1980-01-01","telefone":"81944443333","unidade":"centro"}]');
select is(importar_alunos(t.id('A'), t.txt('plan')::jsonb) ->> 'erros', '[]', 'a prévia confere a planilha');
select is(t.conta($$ public.pessoas where nome like '% Paz' $$), 0::bigint, 'e não grava nada');
select is(importar_alunos(t.id('A'), t.txt('plan')::jsonb || '[{"nome":"Sem Resp","nascimento":"2018-01-01"},{"nome":"Data Ruim","nascimento":"2018-13-41"},{"nome":"Ivo Paz","nascimento":"2016-01-01"},{"nome":"Uni","nascimento":"1980-01-01","telefone":"81944443333","unidade":"Lua"}]', true) ->> 'gravado', 'false', 'com erro, nada é gravado');
select is((select string_agg(x ->> 'linha', ',') from jsonb_array_elements(importar_alunos(t.id('A'), t.txt('plan')::jsonb || '[{"nome":"Sem Resp","nascimento":"2018-01-01"},{"nome":"Data Ruim","nascimento":"2018-13-41"},{"nome":"Ivo Paz","nascimento":"2016-01-01"},{"nome":"Uni","nascimento":"1980-01-01","telefone":"81944443333","unidade":"Lua"}]') -> 'erros') x), '4,5,6,7', 'cada erro aponta a linha');
select is(t.conta($$ public.pessoas where nome like '% Paz' $$), 0::bigint, 'nada gravado mesmo');
select is(importar_alunos(t.id('A'), t.txt('plan')::jsonb, true) ->> 'gravado', 'true', 'sem erro, grava');
select is(t.conta($$ public.pessoas where nome = 'Zé Paz' $$), 1::bigint, 'irmãos ficam com o mesmo responsável');

-- ------------------------------------------------------------ exclusão definitiva
select t.entrar('mae');
select pedir_exclusao(t.id('caio'), true);
select t.entrar('recepcao');
select is(pendencias(t.id('A')) ->> 'exclusoes', '[]', 'só o dono recebe pedidos de exclusão');
select throws_ok($$ select excluir_dados_aluno(t.id('caio')) $$, '42501', null, 'só o dono exclui');
select t.entrar('dono');
select is(pendencias(t.id('A')) #>> '{exclusoes,0,nome}', 'Caio Lima', 'o dono vê o pedido');
select throws_ok($$ select excluir_dados_aluno(t.id('caio')) $$, 'P0001', 'Inative o aluno antes de excluir os dados.', 'exige inativar antes');
select mudar_situacao_aluno(t.id('caio'), 'inativo', 'Saiu');
select t.sair();
insert into storage.objects (bucket_id, name, owner_id) values ('alunos', t.txt('pasta') || 'doc-00000007.pdf', t.id('mae')::text);
select t.entrar('dono');
select is((select count(*)::int from storage.objects where name = t.txt('pasta') || 'doc-00000007.pdf'), 0, 'envio incompleto da família não aparece para o dono');
select is(cardinality(excluir_dados_aluno(t.id('caio'))), 4, 'enquanto houver arquivos, diz quais apagar');
select is((select count(*)::int from storage.objects where name like t.txt('pasta') || '%'), 4, 'na exclusão, o dono alcança todos os arquivos');
select t.sair();
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name like t.txt('pasta') || '%';
select t.entrar('dono');
select is(excluir_dados_aluno(t.id('caio')), '{}', 'depois conclui');
select throws_ok($$ select ver_aluno(t.id('caio')) $$, '42501', null, 'a ficha some');
select t.sair();
select is((select nome || coalesce(nascimento::text, '') from pessoas where id = t.id('caio')), 'Aluno removido', 'sobra só o registro anônimo');
select is((select count(*)::int from pessoa_privado where pessoa_id = t.id('caio')) + (select count(*)::int from aluno_documentos where aluno_id = t.id('caio')) + (select count(*)::int from aluno_consentimentos where aluno_id = t.id('caio')), 0, 'sem contato, documentos nem consentimentos');
select ok(not exists (select 1 from auditoria where coalesce(antes::text, '') || coalesce(depois::text, '') ~ '(bombinha|52998224725|98888)'), 'o histórico não guarda dado pessoal nem de saúde');

-- Excluir a conta tira o acesso, não o cadastro dos filhos
select t.entrar('mae');
select lives_ok('select excluir_minha_conta()', 'a mãe exclui a conta');
select t.sair();
select is((select count(*)::int from pessoas where id in (t.id('lia'), t.id('marta')) and conta_id is null), 2, 'o cadastro continua na academia');

select * from finish();
rollback;
