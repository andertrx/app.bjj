-- Federações do aluno: lista por esporte, quem preenche, quem confere, limites, privacidade e isolamento.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
create schema t; grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid); grant select, insert on t.v to authenticated, anon;
create function t.id(x text) returns uuid language sql stable as $$ select id from t.v where n = x $$;
create function t.entrar(q text) returns void language plpgsql as $$ begin perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', json_build_object('sub', t.id(q), 'role', 'authenticated')::text, true); end $$;
create function t.sair() returns void language plpgsql as $$ begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function t.erro(q text) returns text language plpgsql as $$ begin execute q; return 'passou'; exception when others then return sqlerrm; end $$;
create function t.salvar(al text, dados jsonb, reg text default null) returns uuid language sql as $$ select public.salvar_federacao(t.id(al), t.id(reg), dados) $$;
create function t.reg(al text, i int default 0) returns jsonb language sql as $$ select public.ver_federacoes(t.id(al)) -> 'registros' -> i $$;
grant execute on all functions in schema t to authenticated, anon;
insert into t.v select n, gen_random_uuid() from unnest(array['dono', 'outro', 'prof', 'recep', 'mae', 'rui', 'teen']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');
create table t.contas as select * from t.v;

select t.entrar('dono');
insert into t.v values ('bjj', criar_academia('Jiu', 'Recife', '#22b196', 'Centro'));
insert into t.v values ('judo', criar_academia('Judô', 'Recife', '#22b196', 'Centro', p_esporte => 'judo'));
insert into t.v values ('khan', criar_academia('Khan', 'Recife', '#22b196', 'Centro', p_esporte => 'muay_thai', p_sistema => 'cbmtt'));
select t.entrar('outro');
insert into t.v values ('bjj2', criar_academia('Outra', 'Santos', '#22b196', 'Centro'));
select t.sair();
create function t.aluno(ac text, nome text, nasc date, conta text default null) returns void language plpgsql as $$
declare p uuid;
begin
  insert into pessoas (academia_id, nome, nascimento, conta_id) values (t.id(ac), nome, nasc, t.id(conta)) returning id into p;
  insert into alunos (id, academia_id, unidade_id, matricula, inicio) select p, t.id(ac), u.id, (select count(*) + 1 from alunos where academia_id = t.id(ac)), '2024-01-01' from unidades u where u.academia_id = t.id(ac);
  insert into t.v values (nome, p);
end $$;
select t.aluno('bjj', 'aRui', '1990-01-01', 'rui'), t.aluno('bjj', 'aBia', current_date - 3000), t.aluno('bjj', 'aTeen', current_date - 5500, 'teen'), t.aluno('bjj', 'aLeo', '1991-01-01'), t.aluno('judo', 'aJu', '1990-01-01'), t.aluno('khan', 'aKa', '1990-01-01'), t.aluno('bjj2', 'aZe', '1990-01-01');
with m as (insert into pessoas (academia_id, nome, conta_id) values (t.id('bjj'), 'Mãe', t.id('mae')) returning id) insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) select t.id('bjj'), a, m.id, 'Mãe' from m, unnest(array[t.id('aBia'), t.id('aTeen')]) a;
select privado.sincronizar_acesso(t.id('bjj'), t.id(c)) from unnest(array['mae', 'rui', 'teen']) c;
with v as (insert into vinculos (academia_id, conta_id) select t.id('bjj'), t.id(c) from unnest(array['prof', 'recep']) c returning id, academia_id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select academia_id, id, case when conta_id = t.id('prof') then 'professor' else 'recepcao' end::papel from v;

-- ------------------------------------------------------------ lista por esporte
create function t.opcoes(al text) returns jsonb language sql as $$ select public.ver_federacoes(t.id(al)) -> 'opcoes' $$;
grant execute on all functions in schema t to authenticated;
select is_empty($$ select f.id from federacoes f where not exists (select 1 from federacoes n where n.esporte = f.esporte and n.uf is null) $$, 'todo esporte tem uma nacional');
select is((select count(*) from federacoes where esporte = 'judo' and uf is not null), 27::bigint, 'judô: as 27 estaduais da CBJ');
select is((select count(distinct uf) from federacoes where esporte = 'judo' and uf is not null), 27::bigint, 'uma por estado');
select t.entrar('dono');
select is((select string_agg(x ->> 'sigla', ' ') from jsonb_array_elements(t.opcoes('aRui')) x where x ->> 'uf' is null), 'IBJJF CBJJ AJP SJJIF CBJJE CBJJD CBJJO CBJJI CJJB', 'jiu-jitsu só vê as do jiu-jitsu');
select is(t.opcoes('aJu') -> 0 ->> 'sigla', 'CBJ', 'judô vê a CBJ');
select is((select count(*) from jsonb_array_elements(t.opcoes('aJu')) x where x ->> 'id' not like 'judo\_%'), 0::bigint, 'e nada de outro esporte');
select is((select count(*) from jsonb_array_elements(t.opcoes('aKa')) x where x ->> 'id' not like 'mt\_%'), 0::bigint, 'muay thai também');
select is(t.erro($$ select t.salvar('aJu', '{"federacao": "jj_ibjjf", "numero": "1"}') $$), 'Esta federação não é do esporte da academia.', 'o servidor recusa federação de outro esporte');

-- ------------------------------------------------------------ o aluno preenche
select t.entrar('rui');
select is(ver_federacoes(t.id('aRui')) ->> 'pode_editar', 'true', 'o aluno adulto edita os seus');
select is(ver_federacoes(t.id('aRui')) ->> 'pode_conferir', 'false', 'mas não confere');
insert into t.v select 'r1', t.salvar('aRui', jsonb_build_object('federacao', 'jj_ibjjf', 'numero', ' 123456 ', 'validade', current_date + 10));
insert into t.v select 'r2', t.salvar('aRui', '{"outra": "Federação do Bairro"}');
select is(t.reg('aRui') ->> 'numero', '123456', 'guarda o número sem espaços');
select is(t.reg('aRui') ->> 'prazo', 'vencendo', 'avisa que está perto de vencer');
select is(t.reg('aRui', 1) ->> 'nome', 'Federação do Bairro', 'mais de uma, e uma escrita à mão');
select is(t.erro($$ select t.salvar('aRui', '{"federacao": "jj_ibjjf", "numero": "9"}') $$), 'Esta federação já está no cadastro.', 'não repete');
select is(t.erro($$ select t.salvar('aRui', '{"outra": "federação do BAIRRO"}') $$), 'Esta federação já está no cadastro.', 'nem escrita de outro jeito');
select is(t.erro($$ select t.salvar('aRui', '{"outra": "ibjjf"}') $$), 'Esta federação já está no cadastro.', 'IBJJF escrita à mão é a da lista');
select is(t.erro($$ select t.salvar('aRui', '{}') $$), 'Escolha a federação.', 'precisa da federação');
select is(t.erro($$ select t.salvar('aRui', '{"outra": "X"}') $$), 'Escreva o nome da federação, com até 80 letras.', 'nome curto demais');
select is(t.erro($$ select t.salvar('aRui', '{"federacao": "jj_cbjj", "validade": "2026-02-31"}') $$), 'Data inválida.', 'data que não existe');
select is(t.erro($$ select t.salvar('aRui', '{"federacao": "jj_cbjj", "validade": "2999-01-01"}') $$), 'Confira a validade.', 'validade absurda');
select is(t.erro(format($$ select t.salvar('aRui', '{"federacao": "jj_cbjj", "numero": "%s"}') $$, repeat('9', 41))), 'O número pode ter até 40 caracteres.', 'número longo demais');
select is(t.erro($$ select conferir_federacao(t.id('r1'), '123456', true) $$), 'Você não tem permissão para fazer isso.', 'o aluno não confere o próprio número');
select is(t.erro($$ select ver_federacoes(t.id('aLeo')) $$), 'Você não tem permissão para fazer isso.', 'nem vê o do colega');
select is(t.erro($$ select t.salvar('aLeo', '{"federacao": "jj_cbjj"}') $$), 'Você não tem permissão para fazer isso.', 'nem mexe');

-- ------------------------------------------------------------ responsável e adolescente
select t.entrar('mae');
insert into t.v select 'r3', t.salvar('aTeen', '{"federacao": "jj_cbjj", "numero": "77"}');
select is(t.erro($$ select t.salvar('aBia', '{"federacao": "jj_cbjj", "numero": "78"}') $$), 'passou', 'a mãe preenche para os filhos');
select is(t.erro($$ select remover_federacao(t.id('r1')) $$), 'Você não tem permissão para fazer isso.', 'mas não para os outros');
select t.entrar('teen');
select is(t.reg('aTeen') ->> 'numero', '77', 'o adolescente com conta vê');
select is(ver_federacoes(t.id('aTeen')) ->> 'pode_editar', 'false', 'e quem muda é o responsável');
select is(t.erro($$ select remover_federacao(t.id('r3')) $$), 'Você não tem permissão para fazer isso.', 'também no servidor');

-- ------------------------------------------------------------ a equipe confere
select t.entrar('recep');
select lives_ok($$ select conferir_federacao(t.id('r1'), '123456', true) $$, 'a recepção confere');
select isnt(t.reg('aRui') ->> 'conferido_em', null, 'e a marca aparece');
select is(t.erro($$ select conferir_federacao(t.id('r1'), '999', true) $$), 'O número mudou. Confira de novo.', 'não marca um número que não é o atual');
select is(t.erro($$ select conferir_federacao(t.id('r2'), null, true) $$), 'O número mudou. Confira de novo.', 'sem número não há o que conferir');
select t.entrar('rui');
select lives_ok($$ select t.salvar('aRui', jsonb_build_object('federacao', 'jj_ibjjf', 'numero', '123456', 'validade', current_date + 10), 'r1') $$, 'salvar sem mudar nada');
select isnt(t.reg('aRui') ->> 'conferido_em', null, 'mantém a marca');
select lives_ok($$ select t.salvar('aRui', jsonb_build_object('federacao', 'jj_ibjjf', 'numero', '654321', 'validade', current_date - 1), 'r1') $$, 'trocar o número');
select is(t.reg('aRui') ->> 'conferido_em', null, 'tira a marca');
select is(t.reg('aRui') ->> 'prazo', 'vencido', 'e vencido aparece');
select t.entrar('prof');
select is(t.erro($$ select conferir_federacao(t.id('r1'), '654321', true) $$), 'Você não tem permissão para fazer isso.', 'professor sem edição de alunos não confere');

-- ------------------------------------------------------------ limite, outra academia e sem login
select t.entrar('dono');
select t.salvar('aLeo', jsonb_build_object('outra', 'Liga ' || i)) from generate_series(1, 10) i;
select is(t.erro($$ select t.salvar('aLeo', '{"outra": "Liga 11"}') $$), 'Cabem até 10 federações por aluno.', 'limite por aluno');
select is(t.erro($$ select t.salvar('aLeo', '{"outra": "Roubo"}', 'r1') $$), 'Este registro não existe mais.', 'não muda o registro de um aluno passando outro');
select t.entrar('outro');
select is(t.erro($$ select ver_federacoes(t.id('aRui')) $$), 'Você não tem permissão para fazer isso.', 'outra academia não vê');
select is(t.erro($$ select t.salvar('aRui', '{"federacao": "jj_cbjj"}') $$), 'Você não tem permissão para fazer isso.', 'nem inclui');
select is(t.erro($$ select t.salvar('aZe', '{"federacao": "jj_cbjj", "numero": "1"}', 'r1') $$), 'Este registro não existe mais.', 'nem muda passando um aluno seu');
select is(t.erro($$ select remover_federacao(t.id('r1')) $$), 'Você não tem permissão para fazer isso.', 'nem apaga');
select is(t.erro($$ select conferir_federacao(t.id('r1'), '654321', true) $$), 'Você não tem permissão para fazer isso.', 'nem confere');
select throws_ok($$ select * from registros_federacao $$, '42501', null, 'a tabela não abre direto');
select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
select throws_ok($$ select ver_federacoes(t.id('aRui')) $$, '42501', null, 'sem login, nada');
select t.sair();

-- ------------------------------------------------------------ meus dados, histórico e exclusão
select t.entrar('rui');
select ok(exportar_meus_dados() -> 'federacoes' @> '[{"numero": "654321"}]', 'vai no arquivo dos meus dados');
select ok(exportar_meus_dados() ? 'contatos_de_cobranca', 'sem perder o que já ia');
select is(t.erro($$ select remover_federacao(t.id('r2')) $$), 'passou', 'o aluno retira');
select t.entrar('dono');
select is((select alvo from ver_auditoria(t.id('bjj')) where tabela = 'registros_federacao' and acao = 'delete' limit 1), 'aRui', 'o histórico diz de quem');
select is((select count(*) from ver_auditoria(t.id('bjj')) where tabela = 'registros_federacao' and (antes::text || depois::text) ~ '654321'), 0::bigint, 'e não guarda o número');
select mudar_situacao_aluno(t.id('aRui'), 'inativo');
select excluir_dados_aluno(t.id('aRui'));
select t.sair();
select is((select count(*) from registros_federacao where aluno_id = t.id('aRui')), 0::bigint, 'excluir os dados apaga os registros');
select * from finish();
rollback;
