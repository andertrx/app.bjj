-- Lembretes automáticos, preferências e fila de envio. Roda numa transação e desfaz tudo.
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



-- O relógio dos testes: horário permitido sempre aberto ou sempre fechado, qualquer que seja a hora em que rodam.
create function t.aberto(x boolean) returns void language plpgsql security definer as $$
declare h int := extract(hour from now() at time zone 'America/Sao_Paulo');
begin
  alter table public.horarios_envio drop constraint if exists horarios_envio_das_check, drop constraint if exists horarios_envio_ate_check;
  update public.horarios_envio set das = case when x then 0 else 30 end, ate = case when x then 24 else 31 end where academia_id = t.id('A');
end $$;
create function t.lembrar() returns void language sql security definer as $$ select privado.lembrar(t.id('A')) $$;
create function t.avisos(tp text) returns text language sql security definer as $$ select coalesce(string_agg(v.n || ':' || a.titulo, ',' order by v.n, a.titulo), '') from public.avisos a join t.v v on v.id = a.conta_id where a.tipo::text = tp $$;
create function t.servir() returns void language plpgsql as $$ begin perform set_config('role', 'service_role', true); perform set_config('request.jwt.claims', '{"role":"service_role"}', true); end $$;
create function t.lote(canais text default '{email,push}') returns jsonb language plpgsql as $$ declare r jsonb; begin perform t.servir(); r := public.servidor_mensagens(canais::public.canal_envio[]); perform t.sair(); return r; end $$;
create function t.resultado(p jsonb) returns void language plpgsql as $$ begin perform t.servir(); perform public.servidor_resultados(p); perform t.sair(); end $$;
create function t.fila() returns text language sql security definer as $$ select coalesce(string_agg(v.n || ':' || m.canal || ':' || m.situacao, ',' order by m.id), '') from public.mensagens m join t.v v on v.id = m.conta_id where m.academia_id = t.id('A') $$;
create function t.avisar(quem text, tp text, ch text) returns void language sql security definer as $$ select privado.avisar(t.id('A'), array[t.id(quem)], tp::public.tipo_aviso, ch, 'Título ' || ch, 'Devolvemos R$ 150,00', 'agenda') $$;
create function t.para(j jsonb) returns text language sql as $$ select coalesce(string_agg((x ->> 'canal') || ':' || (x ->> 'para'), ',' order by (x ->> 'id')::int), '') from jsonb_array_elements(j) x $$;
grant execute on all functions in schema t to authenticated, service_role;
grant usage on schema t to service_role;
delete from canais_envio;

-- ------------------------------------------------------------ lembretes de cobrança
select t.aberto(true);
insert into t.v (n, id) values ('c_logo', t.vencida('p_ana', 'p_ana', -2, 15000)), ('c_longe', t.vencida('p_ana', 'p_ana', -6, 100)), ('c_ontem', t.vencida('p_caio', 'p_mae', 1, 20000)), ('c_velha', t.vencida('p_caio', 'p_mae', 40, 300)), ('c_semana', t.vencida('p_ana', 'p_ana', 8, 400)), ('c_pai', t.vencida('p_caio', 'p_pai', 1, 500));
update cobrancas set criado_em = now() - interval '2 days' where academia_id = t.id('A');
select t.lembrar();
select is(t.avisos('vencimento'), '', 'começa tudo desligado: nada sai');
update regras_lembrete set ligado = true where academia_id = t.id('A');
insert into comprovantes (academia_id, cobranca_id, arquivo) values (t.id('A'), t.id('c_ontem'), 'x');
select t.lembrar();
select is(t.avisos('vencimento'), 'adulto:Cobrança em aberto,adulto:Cobrança perto de vencer', 'avisa quem vence logo e quem segue em aberto; comprovante em análise, dívida antiga e vencimento distante ficam de fora');
update comprovantes set situacao = 'recusado' where cobranca_id = t.id('c_ontem');
select t.lembrar(); select t.lembrar();
select is(t.avisos('vencimento'), 'adulto:Cobrança em aberto,adulto:Cobrança perto de vencer,mae:Cobrança vencida', 'cada lembrete sai uma vez só');
select is((select texto from avisos where conta_id = t.id('mae') and tipo = 'vencimento'), 'Olá, mae! A cobrança de R$ 200,00 venceu em ' || to_char(t.hj() - 1, 'DD/MM') || '. Se já pagou, pode desconsiderar.', 'texto preenchido');
select t.entrar('dono');
select cancelar_cobranca(t.id('c_ontem'), 'Engano');
select t.sair();
select unalike(t.avisos('vencimento'), '%mae%', 'cobrança encerrada leva o lembrete não lido');
insert into t.v (n, id) values ('c_nova', t.vencida('p_caio', 'p_mae', 0, 700));
select t.lembrar();
select unalike(t.avisos('vencimento'), '%mae%', 'cobrança recém-criada não gera lembrete na mesma hora');

-- ------------------------------------------------------------ lembrete de aula
select is(privado.hora_do_lembrete('2027-01-20 19:00-03', 'America/Sao_Paulo', 3, 8, 20), '2027-01-20 16:00-03'::timestamptz, 'três horas antes');
select is(privado.hora_do_lembrete('2027-01-20 06:00-03', 'America/Sao_Paulo', 3, 8, 20), '2027-01-19 19:00-03'::timestamptz, 'aula cedo: lembra na noite anterior');
select is(privado.hora_do_lembrete('2027-01-20 23:30-03', 'America/Sao_Paulo', 1, 8, 20), '2027-01-20 19:00-03'::timestamptz, 'aula tarde: lembra antes de fechar o horário');
insert into turmas (academia_id, unidade_id, modalidade_id, nome, vagas) select t.id('A'), (select id from unidades where academia_id = t.id('A')), (select id from modalidades where academia_id = t.id('A')), 'Kids', 30;
insert into t.v (n, id) select nome, id from turmas where academia_id = t.id('A');
insert into aulas (academia_id, turma_id, data, hora, duracao) select t.id('A'), t.id('Kids'), x::date, x::time, 60 from (select (now() + interval '2 hours') at time zone 'America/Sao_Paulo' as x) q;
insert into t.v (n, id) select 'aula', id from aulas where academia_id = t.id('A');
insert into reservas (academia_id, aula_id, aluno_id, situacao, pedido_em) values (t.id('A'), t.id('aula'), t.id('p_caio'), 'confirmada', now() - interval '2 days'), (t.id('A'), t.id('aula'), t.id('p_ana'), 'confirmada', now()), (t.id('A'), t.id('aula'), t.id('p_davi'), 'espera', now() - interval '2 days');
select t.lembrar(); select t.lembrar();
select is(t.avisos('lembrete_aula'), 'mae:Lembrete de aula', 'só quem tem vaga e não acabou de reservar; da criança, vai para a mãe');
select alike((select texto from avisos where tipo = 'lembrete_aula'), 'caio tem aula de Kids %', 'com nome, turma e hora');
update reservas set situacao = 'cancelada' where aluno_id = t.id('p_caio');
select is(t.avisos('lembrete_aula'), '', 'desistiu da vaga: o lembrete some');

-- ------------------------------------------------------------ o que entra na fila
select t.avisar('mae', 'pagamento', 'p0');
select is(t.fila(), '', 'sem canal ligado, nada entra na fila');
select is(t.lote(), '[]', 'a função de envio se apresenta');
select t.entrar('mae');
select is(ver_preferencias() ->> 'email', 'true', 'agora o e-mail consta como ligado');
select registrar_aparelho('ExponentPushToken[celular-da-mae]', 'android', 'Moto');
select throws_ok($$ select registrar_aparelho('qualquer coisa', 'android', 'Moto') $$, '23514', null, 'código de aparelho inventado não entra');
select t.sair();
select t.avisar('mae', 'pagamento', 'p1');
select t.avisar('mae', 'graduacao', 'g1');
select is(t.fila(), 'mae:email:fila,mae:push:fila,mae:push:fila', 'pagamento vai por e-mail e celular; graduação, só celular');
select t.avisar('mae', 'pagamento', 'p1');
select is((select count(*) from mensagens where academia_id = t.id('A')), 3::bigint, 'o mesmo fato não entra duas vezes');

-- ------------------------------------------------------------ horário e entrega
select t.aberto(false);
select is(t.lote(), '[]', 'fora do horário, espera');
select t.avisar('mae', 'aula', 'a1');
select is(t.para(t.lote()), 'push:ExponentPushToken[celular-da-mae]', 'aula cancelada sai na hora');
select t.aberto(true);
create temp table lote as select t.lote() as j;
select is(t.para((select j from lote)), 'email:mae@teste.local,push:ExponentPushToken[celular-da-mae],push:ExponentPushToken[celular-da-mae]', 'no horário, sai o que esperava');
select is((select j -> 1 ->> 'texto' from lote), 'Toque para ver os detalhes.', 'valor em dinheiro não aparece na tela bloqueada');
select is((select j -> 0 ->> 'texto' from lote), 'Devolvemos R$ 150,00', 'mas vai no e-mail');
select is((select j -> 0 ->> 'caminho' from lote), '/a/' || t.id('A') || '/agenda', 'com o endereço da tela');
select is(t.lote(), '[]', 'quem já foi entregue não é entregue de novo');

-- ------------------------------------------------------------ resultados
select t.resultado((select jsonb_build_array(jsonb_build_object('id', j -> 0 -> 'id', 'ok', false, 'erro', 'caiu'), jsonb_build_object('id', j -> 1 -> 'id', 'ok', true, 'externo', 'e1')) from lote));
select is(t.fila(), 'mae:email:fila,mae:push:enviada,mae:push:enviando,mae:push:enviando', 'falha volta para a fila; sucesso encerra');
select is(t.lote(), '[]', 'a nova tentativa espera alguns minutos');
update mensagens set proxima_em = now() - interval '1 minute' where situacao = 'enviando';
select t.lote();
select is(t.fila(), 'mae:email:fila,mae:push:enviada,mae:push:falhou,mae:push:falhou', 'notificação sem resposta não é repetida');
update mensagens set proxima_em = now(), tentativas = 3 where canal = 'email';
select t.resultado(jsonb_build_array(jsonb_build_object('id', t.lote() -> 0 -> 'id', 'ok', false, 'erro', 'O serviço de e-mail não respondeu')));
select is((select situacao::text from mensagens where canal = 'email'), 'falhou', 'desiste depois de quatro tentativas');
select t.entrar('dono');
select is(ver_lembretes(t.id('A')) -> 'envios', '{"email":0,"push":1,"fila":0,"falhas":3}', 'a academia vê os números');
select is(ver_lembretes(t.id('A')) #>> '{falhas,2,erro}', 'O serviço de e-mail não respondeu', 'e o motivo das falhas');
select t.sair();

-- ------------------------------------------------------------ o que não sai mais
delete from mensagens;
select t.avisar('mae', 'pagamento', 'lido'); update avisos set lido_em = now() where chave = 'lido';
select t.avisar('mae', 'vaga', 'velha'); update mensagens set criado_em = now() - interval '3 days' where aviso_id = (select id from avisos where chave = 'velha');
select is(t.lote(), '[]', 'não manda o que a pessoa já leu, nem o que passou da hora');
select is((select string_agg(distinct erro, ',' order by erro) from mensagens), 'Já tinha lido no app,Passou da hora', 'e guarda o motivo');
delete from mensagens;
select t.avisar('mae', 'vaga', 'v1');
select t.entrar('mae');
select salvar_preferencia('aulas', 'push', false);
select t.sair();
select is(t.lote(), '[]', 'desligou antes de sair: não recebe');
select t.avisar('mae', 'vaga', 'v2');
select is((select count(*) from mensagens where situacao = 'fila'), 0::bigint, 'nem entra mais na fila');
delete from mensagens;
select t.avisar('mae', 'pagamento', 'fora');
update vinculos set ativo = false where conta_id = t.id('mae');
select is(t.lote(), '[]', 'quem saiu da academia não recebe');
update vinculos set ativo = true where conta_id = t.id('mae');
update academias set demonstracao = true where id = t.id('A');
delete from mensagens;
select t.avisar('mae', 'pagamento', 'demo');
select is(t.fila(), '', 'academia de demonstração nunca envia para fora');
update academias set demonstracao = false where id = t.id('A');
update auth.users set email_confirmed_at = null where id = t.id('adulto');
select t.avisar('adulto', 'pagamento', 'naoconf');
select is(t.fila(), '', 'e-mail não confirmado não recebe');
update auth.users set email_confirmed_at = now() where id = t.id('adulto');

-- ------------------------------------------------------------ aparelhos
select t.entrar('adulto');
select registrar_aparelho('ExponentPushToken[celular-da-mae]', 'android', 'Moto');
select t.entrar('mae');
select is(ver_preferencias() -> 'aparelhos', '[]', 'o celular que trocou de conta deixa a anterior');
select esquecer_aparelho('ExponentPushToken[celular-da-mae]');
select t.entrar('adulto');
select is(jsonb_array_length(ver_preferencias() -> 'aparelhos'), 1, 'ninguém remove o celular de outra pessoa');
select registrar_aparelho('ExponentPushToken[segundo]', 'ios', 'iPhone');
select manter_so_este_aparelho('ExponentPushToken[segundo]');
select is(ver_preferencias() #>> '{aparelhos,0,nome}', 'iPhone', 'trocar a senha tira os outros');
select is(jsonb_array_length(ver_preferencias() -> 'aparelhos'), 1, 'e só os outros');
select t.sair();
select t.avisar('adulto', 'graduacao', 'sumiu');
select t.resultado(jsonb_build_array(jsonb_build_object('id', t.lote() -> 0 -> 'id', 'ok', false, 'sumiu', true, 'erro', 'O celular não recebe mais notificações')));
select is((select count(*) from aparelhos_push where conta_id = t.id('adulto')), 0::bigint, 'app desinstalado: o aparelho sai da lista');

-- ------------------------------------------------------------ permissões e ajustes
select t.entrar('recepcao');
select throws_ok($$ select ver_lembretes(t.id('A')) $$, '42501', null, 'recepção não abre os ajustes');
select throws_ok($$ select salvar_lembretes(t.id('A'), '{}') $$, '42501', null, 'nem muda');
select throws_ok($$ select servidor_mensagens('{email}') $$, '42501', null, 'o app não alcança a fila');
select throws_ok($$ select * from aparelhos_push $$, '42501', null, 'nem os aparelhos');
select t.sair();
select is(t.erro($$ select set_config('request.jwt.claims', '{"role":"authenticated"}', true); select public.servidor_resultados('[]') $$) <> 'passou', true, 'mesmo por dentro, exige o servidor');
select t.sair();
update horarios_envio set das = 8, ate = 20 where academia_id = t.id('A');
create function t.regras(x jsonb) returns jsonb language sql security definer as $$ select jsonb_build_object('das', 8, 'ate', 20, 'regras', (select jsonb_object_agg(tipo, jsonb_build_object('ligado', ligado, 'quando', quando, 'texto', coalesce(texto, ''))) from public.regras_lembrete where academia_id = t.id('A')) || x) $$;
grant execute on function t.regras(jsonb) to authenticated;
select t.entrar('gestor');
select salvar_lembretes(t.id('A'), t.regras('{}'));
select t.sair();
select is((select count(*) from auditoria where tabela = 'regras_lembrete'), 0::bigint, 'salvar sem mudar não vai para o histórico');
select t.entrar('gestor');
select is(t.erro($$ select salvar_lembretes(t.id('A'), t.regras('{"vence":{"ligado":true,"quando":11}}')) $$), 'Confira quando cada lembrete sai.', 'limite de dias');
select is(t.erro($$ select salvar_lembretes(t.id('A'), t.regras('{"vence":{"ligado":true,"quando":2,"texto":"oi"}}')) $$), 'Cada texto precisa ter de 10 a 300 letras.', 'texto curto');
select is(t.erro($$ select salvar_lembretes(t.id('A'), t.regras('{}') || '{"das":3}') $$), 'O horário começa entre 6h e 12h e termina entre 13h e 22h.', 'ninguém recebe de madrugada');
select salvar_lembretes(t.id('A'), t.regras('{"vence":{"ligado":true,"quando":5,"texto":"{nome}, vence em {vencimento}."}}'));
select is(ver_lembretes(t.id('A')) #>> '{regras,vence,texto}', '{nome}, vence em {vencimento}.', 'guarda o texto da academia');
select t.sair();
select is((select count(*) from auditoria where tabela = 'regras_lembrete'), 1::bigint, 'mudança vai para o histórico');
select t.entrar('mae');
select ok(exportar_meus_dados() -> 'escolhas_de_aviso' @> '[{"assunto":"aulas","canal":"push","ligado":false}]', 'as escolhas entram na exportação');
select t.sair();
select * from finish();
rollback;
