-- Comunicados e avisos. Roda numa transação e desfaz tudo.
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
create function t.cob(x text, atraso int default null) returns uuid language sql security definer as $$
  select c.id from public.cobrancas c join public.cobranca_itens i on i.cobranca_id = c.id where i.aluno_id = t.id(x) order by c.numero desc limit 1 $$;
create function t.sit(x text) returns text language sql security definer as $$ select situacao::text from public.cobrancas where id = t.cob(x) $$;
create function t.ct(pl text, pag text, v int, prox date, ds jsonb default '[]') returns jsonb language sql as $$ select jsonb_build_object('plano', t.id(pl), 'pagador', t.id(pag), 'valor', v, 'proximo', prox, 'descontos', ds) $$;
create function t.dia(n int) returns date language sql stable security definer as $$ select least(extract(day from privado.hoje(t.id('A')) + n), 28)::int - extract(day from privado.hoje(t.id('A')) + n)::int + privado.hoje(t.id('A')) + n $$;
create function t.hj() returns date language sql stable security definer as $$ select privado.hoje(t.id('A')) $$;
create function t.regra(p jsonb) returns jsonb language sql as $$ select '{"multa_pct":0,"juros_mes_pct":0,"carencia_dias":0,"gerar_antes_dias":10,"bloqueia":false,"bloqueio_dias":15,"junta_familia":false}'::jsonb || p $$;
-- Cobrança avulsa já vencida, criada por dentro para os testes de atraso.
create function t.vencida(al text, pag text, dias int, v int) returns uuid language plpgsql security definer as $$
declare c uuid := privado.nova_cobranca(t.id('A'), t.id(pag), privado.hoje(t.id('A')) - dias, v, false);
begin insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) values (t.id('A'), c, t.id(al), 'Avulsa', v); return c; end $$;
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


-- Turmas: Kids (caio, bia) é do professor; Adulto (ana, davi) não. Ana e mãe têm conta; davi e pai não.
insert into turmas (academia_id, unidade_id, modalidade_id, nome, vagas) select t.id('A'), (select id from unidades where academia_id = t.id('A')), (select id from modalidades where academia_id = t.id('A')), n, 1 + (n = 'Adulto')::int * 9 from unnest(array['Kids', 'Adulto']) n;
insert into t.v (n, id) select nome, id from turmas where academia_id = t.id('A');
insert into turma_professores (academia_id, turma_id, vinculo_id) select t.id('A'), t.id('Kids'), id from vinculos where academia_id = t.id('A') and conta_id = t.id('prof');
insert into turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select t.id('A'), t.id(tu), t.id(al), s::situacao_inscricao, '2024-01-01' from (values ('Kids', 'p_caio', 'inscrito'), ('Kids', 'p_bia', 'espera'), ('Adulto', 'p_ana', 'inscrito'), ('Adulto', 'p_davi', 'inscrito')) v(tu, al, s);
create function t.com(pub text, alvos uuid[] default '{}', mais jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('titulo', 'Aviso ' || pub, 'texto', 'Texto do aviso', 'publico', pub, 'alvos', to_jsonb(alvos)) || mais $$;
create function t.und() returns uuid language sql security definer as $$ select id from public.unidades where academia_id = t.id('A') $$;
create function t.recebeu(c text) returns text language sql security definer as $$ select coalesce(string_agg(v.n, ',' order by v.n), '') from public.avisos a join t.v v on v.id = a.conta_id where a.comunicado_id = t.id(c) $$;
create function t.avisos(quem text, tp text) returns text language sql security definer as $$ select coalesce(string_agg(titulo || ': ' || texto, ' | ' order by id), '') from public.avisos where conta_id = t.id(quem) and tipo = tp::public.tipo_aviso $$;
grant execute on all functions in schema t to authenticated;

-- ------------------------------------------------------------ quem pode
select t.entrar('recepcao');
select throws_ok($$ select salvar_comunicado(t.id('A'), null, t.com('todos')) $$, '42501', null, 'recepção começa sem enviar');
select throws_ok($$ select listar_comunicados(t.id('A')) $$, '42501', null, 'nem vê a lista');
select t.entrar('prof');
select throws_ok($$ select salvar_comunicado(t.id('A'), null, t.com('turmas', array[t.id('Kids')])) $$, '42501', null, 'professor começa sem enviar');
select t.entrar('mae');
select throws_ok($$ select salvar_comunicado(t.id('A'), null, t.com('todos')) $$, '42501', null, 'família não envia');
select throws_ok($$ select prever_comunicado(t.id('A'), 'todos') $$, '42501', null, 'nem consulta o público');
select t.entrar('dono');
select definir_permissao_papel(t.id('A'), 'professor', 'comunicados.enviar', true);
select t.entrar('prof');
select is(fala_com_todos(t.id('A')), false, 'e o app sabe que ele só fala com as próprias');
select lives_ok($$ insert into t.v (n, id) values ('doProf', salvar_comunicado(t.id('A'), null, t.com('turmas', array[t.id('Kids')]))) $$, 'com permissão, o professor fala com a turma dele');
select throws_ok($$ select salvar_comunicado(t.id('A'), null, t.com('turmas', array[t.id('Kids'), t.id('Adulto')])) $$, '42501', null, 'mas não com a turma de outro');
select throws_ok($$ select salvar_comunicado(t.id('A'), null, t.com('todos')) $$, '42501', null, 'nem com todos');
select throws_ok($$ select salvar_comunicado(t.id('A'), null, t.com('equipe')) $$, '42501', null, 'nem com a equipe');
select throws_ok($$ select prever_comunicado(t.id('A'), 'turmas', array[t.id('Adulto')]) $$, '42501', null, 'nem prevê a turma de outro');

-- ------------------------------------------------------------ público e alcance
select is(t.recebeu('doProf'), 'mae', 'turma: só quem está inscrito, pela conta do responsável');
select t.entrar('gestor');
select is(prever_comunicado(t.id('A'), 'todos'), '{"alunos": 4, "contas": 2, "sem_acesso": 1}', 'a prévia conta contas uma vez e quem ficou sem acesso');
insert into t.v (n, id) values ('todos', salvar_comunicado(t.id('A'), null, t.com('todos'))), ('unid', salvar_comunicado(t.id('A'), null, t.com('unidades', array[t.und()]))), ('equipe', salvar_comunicado(t.id('A'), null, t.com('equipe')));
select is(t.recebeu('todos'), 'adulto,mae', 'todos: cada conta uma vez, mesmo com dois filhos');
select is(t.recebeu('unid'), 'adulto,mae', 'por unidade');
select is(t.recebeu('equipe'), 'dono,gestor,prof,recepcao', 'equipe não chega às famílias');
select is(ver_comunicado(t.id('todos')) -> 'sem_acesso' -> 0 ->> 'nome', 'davi', 'mostra quem não foi alcançado');
select is(jsonb_array_length(listar_comunicados(t.id('A'))), 4, 'gestor vê os de todos');
select t.entrar('prof');
select is(jsonb_array_length(listar_comunicados(t.id('A'))), 1, 'professor vê só os dele');
select throws_ok($$ select ver_comunicado(t.id('todos')) $$, '42501', null, 'e não abre o de outro');
select throws_ok($$ select retirar_comunicado(t.id('todos')) $$, '42501', null, 'nem retira');
select t.entrar('gestor');
select is(t.erro($$ select salvar_comunicado(t.id('A'), null, t.com('todos')) $$), 'Você acabou de enviar este mesmo comunicado. Ele já está na lista.', 'toque repetido não manda de novo');
select is(t.erro($$ select salvar_comunicado(t.id('A'), null, t.com('turmas')) $$), 'Escolha quem vai receber.', 'turma sem escolher qual');
select is(t.erro($$ select salvar_comunicado(t.id('A'), null, t.com('todos', '{}', '{"titulo":"a"}')) $$), 'Dê um título de 3 a 80 letras.', 'título curto');
select is(t.erro($$ select salvar_comunicado(t.id('A'), t.id('todos'), t.com('todos', '{}', '{"titulo":"Outro"}')) $$), 'Este comunicado já saiu e não muda mais. Retire e escreva outro.', 'publicado não muda');

-- ------------------------------------------------------------ caixa de avisos
select t.entrar('mae');
select is((ver_avisos(t.id('A')) ->> 'nao_lidos')::int, 3, 'três não lidos');
select is(jsonb_array_length(ver_avisos(t.id('A'), (ver_avisos(t.id('A')) -> 'avisos' -> 0 ->> 'id')::bigint) -> 'avisos'), 2, 'a página seguinte continua de onde parou');
select marcar_avisos(t.id('A'), array[(ver_avisos(t.id('A')) -> 'avisos' -> 0 ->> 'id')::bigint]);
select is((ver_avisos(t.id('A')) ->> 'nao_lidos')::int, 2, 'marca só o que abriu');
select t.entrar('adulto');
select is((ver_avisos(t.id('A')) ->> 'nao_lidos')::int, 2, 'a leitura de uma pessoa não muda a da outra');
select marcar_avisos(t.id('A'), (select array_agg(id) from (select generate_series(1, 100000)::bigint id) x));
select t.entrar('mae');
select is((ver_avisos(t.id('A')) ->> 'nao_lidos')::int, 2, 'nem mandando o número do aviso alheio');
select marcar_avisos(t.id('A'));
select is((ver_avisos(t.id('A')) ->> 'nao_lidos')::int, 0, 'marca todos');
select ok(exportar_meus_dados()::text like '%Aviso todos%', 'a exportação dos dados traz os avisos');
select t.entrar('gestor');
select retirar_comunicado(t.id('todos'));
select is(ver_comunicado(t.id('todos')) ->> 'lidos', '2', 'retirado continua na lista da academia, com as leituras');
select t.entrar('mae');
select ok(ver_avisos(t.id('A'))::text not like '%Aviso todos%', 'e some para quem recebeu');
select t.sair();
update vinculos set ativo = false where conta_id = t.id('adulto');
select t.entrar('adulto');
select throws_ok($$ select ver_avisos(t.id('A')) $$, '42501', null, 'sem acesso à academia, não lê avisos');
select t.sair();
update vinculos set ativo = true where conta_id = t.id('adulto');

-- ------------------------------------------------------------ agendamento
select t.entrar('dono');
select is(t.erro($$ select salvar_comunicado(t.id('A'), null, t.com('todos', '{}', jsonb_build_object('titulo', 'Passado', 'data', t.hj() - 1, 'hora', '10:00'))) $$), 'Escolha um horário que ainda não passou.', 'não agenda no passado');
insert into t.v (n, id) values ('ag', salvar_comunicado(t.id('A'), null, t.com('todos', '{}', jsonb_build_object('titulo', 'Seminário', 'data', t.hj() + 2, 'hora', '10:00'))));
select is(t.recebeu('ag'), '', 'agendado não chega antes da hora');
select is(listar_comunicados(t.id('A')) -> 0 ->> 'titulo', 'Seminário', 'agendado aparece primeiro');
select lives_ok($$ select salvar_comunicado(t.id('A'), t.id('ag'), t.com('turmas', array[t.id('Adulto')], jsonb_build_object('titulo', 'Seminário novo', 'data', t.hj() + 3, 'hora', '11:00'))) $$, 'agendado ainda muda');
select t.sair();
select is((select publicar_em at time zone 'America/Sao_Paulo' from comunicados where id = t.id('ag')), (t.hj() + 3 + time '11:00')::timestamp, 'no horário da academia');
select privado.publicar_agendados();
select is(t.recebeu('ag'), '', 'o agendador respeita o horário');
update comunicados set publicar_em = now() - interval '1 minute' where id = t.id('ag');
select privado.publicar_agendados();
select privado.publicar_agendados();
select privado.publicar(t.id('ag'));
select is(t.recebeu('ag'), 'adulto', 'na hora sai uma vez, para o público novo');
select is((select count(*) from avisos where comunicado_id = t.id('ag')), 1::bigint, 'rodar de novo não repete');
select t.entrar('dono');
insert into t.v (n, id) values ('ag2', salvar_comunicado(t.id('A'), null, t.com('todos', '{}', jsonb_build_object('titulo', 'Cancelar', 'data', t.hj() + 2, 'hora', '10:00'))));
select retirar_comunicado(t.id('ag2'));
select t.sair();
select is((select count(*) from comunicados where id = t.id('ag2')), 0::bigint, 'agendado cancelado some');
select is((select count(*) from auditoria where academia_id = t.id('A') and tabela = 'comunicados'), 9::bigint, 'envio, agendamento e retirada ficam no histórico');

-- ------------------------------------------------------------ avisos automáticos
insert into aulas (id, academia_id, turma_id, data, hora, duracao) select gen_random_uuid(), t.id('A'), t.id('Kids'), t.hj() + d, '18:00', 60 from unnest(array[1, 2, -1]) d;
insert into t.v (n, id) select 'aula' || (data - t.hj()), id from aulas where turma_id = t.id('Kids');
select t.entrar('dono');
select mudar_aula(t.id('aula1'), true, 'Professor viajou');
select is(t.avisos('mae', 'aula'), 'Aula cancelada: Kids, ' || to_char(t.hj() + 1, 'DD/MM') || ' às 18:00. Professor viajou.', 'aula cancelada avisa a família');
select is(t.avisos('adulto', 'aula'), '', 'e só quem é da turma');
select mudar_aula(t.id('aula1'), false);
select is(t.avisos('mae', 'aula'), '', 'desfeito antes de ler: o aviso some');
select mudar_aula(t.id('aula1'), true);
select t.entrar('mae');
select marcar_avisos(t.id('A'));
select t.entrar('dono');
select mudar_aula(t.id('aula1'), false);
select ok(t.avisos('mae', 'aula') like '%A aula vai acontecer: Kids%', 'desfeito depois de ler: avisa de novo');
select t.sair();
update aulas set situacao = 'cancelada', cancelada_por = 'pessoa' where id = t.id('aula-1');
update aulas set situacao = 'cancelada', cancelada_por = 'grade' where id = t.id('aula2');
select is((select count(*) from avisos where tipo = 'aula' and conta_id = t.id('mae')), 2::bigint, 'aula passada ou mudança de grade não avisam');
select t.entrar('dono');
select is(t.avisos('mae', 'vaga'), '', 'ninguém saiu da espera ainda');
select retirar_da_turma(t.id('Kids'), t.id('p_caio'));
select is(t.avisos('mae', 'vaga'), 'Saiu vaga para bia: Kids. Agora com lugar na turma.', 'vaga na turma avisa quem esperava');
select t.sair();
insert into graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data) select t.id('A'), t.id(al), (select id from niveis where academia_id = t.id('A') and lower(nome) = 'azul' limit 1), g, tp::tipo_graduacao, t.hj() - dd
  from (values ('p_ana', 0, 'inicial', 0), ('p_ana', 1, 'promocao', 400), ('p_ana', 2, 'promocao', 0)) v(al, g, tp, dd);
select is(t.avisos('adulto', 'graduacao'), 'Graduação de ana: Faixa azul, 2 graus. Parabéns!', 'só a graduação nova avisa');
update graduacoes set anulada_em = now() where aluno_id = t.id('p_ana') and grau = 2;
select is(t.avisos('adulto', 'graduacao'), '', 'anulada, o aviso sai');
insert into t.v (n, id) values ('c1', t.vencida('p_bia', 'p_mae', 0, 123456)), ('c2', t.vencida('p_ana', 'p_ana', 0, 20000));
insert into pagamentos (academia_id, cobranca_id, valor, forma, em) values (t.id('A'), t.id('c1'), 123456, 'pix', t.hj());
select is(t.avisos('mae', 'pagamento'), 'Pagamento confirmado: Recebemos R$ 1.234,56. O recibo está em Pagamentos.', 'pagamento avisa quem paga');
insert into comprovantes (academia_id, cobranca_id, arquivo) values (t.id('A'), t.id('c2'), 'a'), (t.id('A'), t.id('c1'), 'b');
update comprovantes set situacao = 'recusado', motivo = 'Trocado por outro envio' where arquivo = 'b';
update comprovantes set situacao = 'recusado', motivo = 'Valor errado', avaliado_por = t.id('dono') where arquivo = 'a';
select is(t.avisos('adulto', 'pagamento'), 'Comprovante recusado: Valor errado. Veja o que fazer em Pagamentos.', 'comprovante recusado avisa com o motivo');
select unalike(t.avisos('mae', 'pagamento'), '%recusado%', 'trocar o comprovante não gera aviso');

-- ------------------------------------------------------------ adulto com conta própria, início da família e exclusão
insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) values (t.id('A'), t.id('p_ana'), t.id('p_mae'), 'Mãe');
select is((select count(*) from privado.contas_de(array[t.id('p_ana')])), 1::bigint, 'adulto com conta própria recebe sozinho');
insert into presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em) values (t.id('A'), t.id('aula1'), t.id('p_bia'), 'confirmada', 'botao', now());
select t.entrar('mae');
select is((select string_agg(x ->> 'nome', ',') from jsonb_array_elements(treinos_da_familia(t.id('A'))) x), 'bia,caio', 'a mãe vê os treinos dos filhos, não os da filha adulta');
select t.entrar('dono');
select is(treinos_da_familia(t.id('A')), '[]', 'quem não acompanha ninguém não recebe nada');
select t.sair();
update alunos set situacao = 'inativo' where id = t.id('p_bia');
select t.entrar('dono');
select is(excluir_dados_aluno(t.id('p_bia')), '{}', 'exclui os dados');
select is(t.avisos('mae', 'vaga'), '', 'e os avisos que citam o aluno vão junto');
select * from finish();
rollback;
