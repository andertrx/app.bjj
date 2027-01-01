-- Vídeos: quem publica, quem vê por faixa, rascunho, família e isolamento. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create schema t;
grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid, txt text);
grant select, insert, update on t.v to authenticated;
grant select on t.v to anon;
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
create function t.erro(q text) returns text language plpgsql as $$ begin execute q; return 'passou'; exception when others then return sqlerrm; end $$;
grant execute on all functions in schema t to authenticated, anon;

insert into t.v (n, id) select n, gen_random_uuid() from unnest(array['dono', 'gestor', 'recepcao', 'prof', 'mae', 'adulto']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');
select t.entrar('dono');
insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
select t.sair();
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('gestor', 'recepcao', 'prof', 'mae', 'adulto') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case x.n when 'prof' then 'professor' when 'mae' then 'responsavel' when 'adulto' then 'aluno' else x.n end::papel from v join t.v x on x.id = v.conta_id;
with n as (insert into pessoas (academia_id, nome, nascimento) select t.id('A'), x, d from (values ('mae', '1985-01-01'::date), ('pai', '1984-01-01'), ('ana', '1990-01-01'), ('caio', current_date - 3650), ('bia', current_date - 3000), ('davi', '1992-01-01')) v(x, d) returning id, nome)
  insert into t.v (n, id) select 'p_' || nome, id from n;
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select v.id, t.id('A'), (select id from unidades where academia_id = t.id('A')), row_number() over (order by n), '2024-01-01' from t.v v where n in ('p_ana', 'p_caio', 'p_bia', 'p_davi');
insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) select t.id('A'), t.id(a), t.id(r), 'Resp' from (values ('p_caio', 'p_mae'), ('p_caio', 'p_pai'), ('p_bia', 'p_mae')) v(a, r);
update pessoas set conta_id = t.id('mae') where id = t.id('p_mae');
update pessoas set conta_id = t.id('adulto') where id = t.id('p_ana');
insert into pessoa_privado (pessoa_id, academia_id, telefone) values (t.id('p_pai'), t.id('A'), '81999990000');

create function t.nv(trilha int, pos int) returns uuid language sql stable security definer as $$
  select n.id from public.niveis n where n.trilha_id = (select id from public.trilhas where academia_id = t.id('A') order by ordem offset trilha - 1 limit 1) order by n.ordem offset pos - 1 limit 1 $$;
create function t.trilha_de(quem text) returns int language sql stable security definer as $$
  select (select count(*)::int from public.trilhas x where x.academia_id = t.id('A') and x.ordem <= y.ordem) from public.trilhas y where y.id = (privado.situacao_graduacao(t.id(quem)) ->> 'trilha')::uuid $$;
create function t.graduar(quem text, nivel uuid, em date) returns void language sql security definer as $$
  insert into public.graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data) values (t.id('A'), t.id(quem), nivel, 0, 'inicial', em) $$;
create function t.dados(titulo text, cod text, niveis uuid[] default null, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('titulo', titulo, 'assunto', 'Guarda', 'origem', 'youtube', 'codigo', cod, 'para_todos', niveis is null, 'niveis', coalesce(to_jsonb(niveis), '[]'), 'publicado', true) || extra $$;
create function t.ve() returns text language sql as $$ select coalesce(string_agg(x ->> 'titulo', ',' order by x ->> 'titulo'), '') from jsonb_array_elements(public.ver_videos(t.id('A')) -> 'videos') x $$;
create function t.para(titulo text) returns int language sql as $$ select jsonb_array_length(x -> 'para') from jsonb_array_elements(public.ver_videos(t.id('A')) -> 'videos') x where x ->> 'titulo' = titulo $$;
grant execute on all functions in schema t to authenticated, anon;
insert into t.v (n, id) values ('estranho', gen_random_uuid());
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) values (t.id('estranho'), 'estranho@teste.local', now(), '{"nome":"estranho"}', 'authenticated', 'authenticated');
insert into consentimentos (conta_id, termo_id) select t.id('estranho'), id from termos where vigente and tipo in ('uso', 'privacidade');

insert into t.v (n, txt) values ('tr', t.trilha_de('p_ana')::text);
create function t.tr() returns int language sql stable as $$ select txt::int from t.v where n = 'tr' $$;
grant execute on function t.tr() to authenticated;

-- ------------------------------------------------------------ quem publica
select t.entrar('recepcao');
select throws_ok($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa')) $$, '42501', null, 'recepção não publica');
select t.entrar('prof');
select throws_ok($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa')) $$, '42501', null, 'professor só publica se o dono liberar');
select t.entrar('mae');
select throws_ok($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa')) $$, '42501', null, 'família não publica');
select t.entrar('gestor');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados(' ', 'aaaaaaaaaaa')) $$), 'Dê um título ao vídeo, com até 100 letras.', 'título vazio');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa', null, '{"assunto":""}')) $$), 'Informe o assunto, com até 40 letras.', 'assunto vazio');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados('X1', '"><script>')) $$), 'Cole o link de um vídeo do YouTube ou do Vimeo.', 'código estranho é recusado');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa', null, '{"origem":"outro"}')) $$), 'Cole o link de um vídeo do YouTube ou do Vimeo.', 'outro serviço é recusado');
select throws_ok($$ select salvar_video(t.id('A'), null, t.dados('X1', '12345678', null, '{"origem":"vimeo","chave":"x&autoplay"}')) $$, '23514', null, 'chave do Vimeo com outro formato é recusada');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa', '{}')) $$), 'Escolha ao menos uma faixa.', 'sem faixa escolhida');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa', array[gen_random_uuid()])) $$), 'Escolha ao menos uma faixa.', 'faixa de outro lugar não conta');

-- ------------------------------------------------------------ quem vê
insert into t.v (n, id) values ('todos', salvar_video(t.id('A'), null, t.dados('1 todos', 'aaaaaaaaaaa')));
select lives_ok($$ select salvar_video(t.id('A'), null, t.dados('2 primeira', 'bbbbbbbbbbb', array[t.nv(t.trilha_de('p_ana'), 1)], '{"assunto":"guarda"}')) $$, 'vídeo de uma faixa');
select lives_ok($$ select salvar_video(t.id('A'), null, t.dados('3 terceira', 'ccccccccccc', array[t.nv(t.trilha_de('p_ana'), 3)])) $$, 'vídeo de faixa adiante');
select lives_ok($$ select salvar_video(t.id('A'), null, t.dados('4 rascunho', '12345678', null, '{"origem":"vimeo","chave":"abc123def4","publicado":false}')) $$, 'rascunho do Vimeo');
select lives_ok($$ select salvar_video(t.id('A'), null, t.dados('5 infantil', 'ddddddddddd', array[t.nv(t.trilha_de('p_caio'), 1)])) $$, 'vídeo infantil');
select is(t.erro($$ select salvar_video(t.id('A'), null, t.dados('X1', 'aaaaaaaaaaa')) $$), 'Este vídeo já está cadastrado.', 'não repete o mesmo vídeo');
select is((select count(distinct x ->> 'assunto')::int from jsonb_array_elements(ver_videos(t.id('A')) -> 'videos') x), 1, '"guarda" e "Guarda" são o mesmo assunto');
select is(t.ve(), '1 todos,2 primeira,3 terceira,4 rascunho,5 infantil', 'quem publica vê tudo');
select t.entrar('recepcao');
select is(t.ve(), '1 todos,2 primeira,3 terceira,5 infantil', 'a equipe não vê rascunho');
select t.entrar('adulto');
select isnt(t.trilha_de('p_ana'), t.trilha_de('p_caio'), 'adulto e criança seguem trilhas diferentes');
select is(t.ve(), '1 todos,2 primeira', 'sem faixa informada, vale a primeira');
select is(ver_videos(t.id('A')) ->> 'equipe', 'false', 'e aluno não é equipe');
select t.sair(); select t.graduar('p_ana', t.nv(t.tr(), 2), '2025-01-01'); select t.entrar('adulto');
select is(t.ve(), '1 todos,2 primeira', 'na segunda faixa: segue vendo a anterior, e a terceira não');
select t.sair(); select t.graduar('p_ana', t.nv(t.trilha_de('p_caio'), 1), '2020-01-01'); select t.entrar('adulto');
select is(t.ve(), '1 todos,2 primeira,5 infantil', 'faixa infantil que já teve continua valendo');
select t.sair(); select t.graduar('p_ana', t.nv(t.tr(), 3), '2026-01-01'); select t.entrar('adulto');
select is(t.ve(), '1 todos,2 primeira,3 terceira,5 infantil', 'graduou: o vídeo novo aparece sozinho');
select t.entrar('mae');
select is(t.ve(), '1 todos,5 infantil', 'a mãe vê o que é dos filhos');
select is(t.para('1 todos'), 2, 'e para quem é cada um');
select t.entrar('gestor');
select lives_ok($$ select salvar_video(t.id('A'), t.id('todos'), t.dados('1 todos', 'aaaaaaaaaaa', null, '{"publicado":false}')) $$, 'tira do ar');
select t.entrar('mae');
select is(t.ve(), '5 infantil', 'fora do ar some da família');
select t.sair(); update alunos set situacao = 'trancado' where id in (t.id('p_caio'), t.id('p_bia')); select t.entrar('mae');
select is(t.ve(), '', 'matrícula trancada não assiste');
select is(ver_videos(t.id('A')) -> 'pessoas' -> 0 ->> 'ativo', 'false', 'e a tela sabe o motivo');
select t.sair(); update alunos set situacao = 'ativo' where id in (t.id('p_caio'), t.id('p_bia'));
insert into niveis (academia_id, trilha_id, ordem, nome, cor, cor_ponteira, cor_grau, graus_max) select academia_id, trilha_id, 0, 'Provisória', cor, cor_ponteira, cor_grau, 0 from niveis where id = t.nv(t.trilha_de('p_caio'), 1);
select t.entrar('gestor');
select lives_ok($$ select salvar_video(t.id('A'), null, t.dados('6 provisória', 'fffffffffff', array[t.nv(t.trilha_de('p_caio'), 1)])) $$, 'vídeo de uma faixa que vai sumir');
select t.entrar('mae');
select is(t.ve(), '6 provisória', 'antes de apagar, a família vê: agora ela é a primeira faixa');
select t.sair(); delete from niveis where academia_id = t.id('A') and nome = 'Provisória'; select t.entrar('mae');
select is(t.ve(), '5 infantil', 'apagar a faixa não abre o vídeo para todo mundo');

-- ------------------------------------------------------------ isolamento, apagar e histórico
select throws_ok($$ select * from videos $$, '42501', null, 'a tabela não é lida direto');
select throws_ok($$ select apagar_video(t.id('todos')) $$, '42501', null, 'família não apaga');
select t.entrar('estranho');
select throws_ok($$ select ver_videos(t.id('A')) $$, '42501', null, 'quem é de fora não vê nada');
insert into t.v (n, id) values ('B', criar_academia('Academia B', 'Olinda', '#22b196', 'Centro'));
select throws_ok($$ select apagar_video(t.id('todos')) $$, '42501', null, 'dono de outra academia não apaga');
select throws_ok($$ select salvar_video(t.id('B'), t.id('todos'), t.dados('Roubado', 'eeeeeeeeeee')) $$, '42501', null, 'nem puxa para a dele');
select lives_ok($$ select salvar_video(t.id('B'), null, t.dados('Da B', 'aaaaaaaaaaa')) $$, 'duas academias podem usar o mesmo vídeo');
select t.entrar('dono');
select lives_ok($$ select apagar_video(t.id('todos')) $$, 'dono apaga');
select is((select string_agg(acao, ',' order by id) from ver_auditoria(t.id('A')) where tabela = 'videos' and alvo = '1 todos'), 'insert,update,delete', 'tudo no histórico');
select t.sair();
select * from finish();
rollback;
