-- Fila de atrasados, promessas, mensagens de cobrança e atestados perto de vencer. Roda numa transação e desfaz tudo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
create schema t; grant usage on schema t to authenticated, anon;
create table t.v (n text primary key, id uuid default gen_random_uuid()); grant select, insert on t.v to authenticated;
create function t.id(x text) returns uuid language sql security definer as $$ select id from t.v where n = x $$;
create function t.entrar(x text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', t.id(x), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function t.sair() returns void language plpgsql as $$ begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function t.erro(q text) returns text language plpgsql as $$ begin execute q; return 'passou'; exception when others then return sqlerrm; end $$;
create function t.hj() returns date language sql stable security definer as $$ select privado.hoje(t.id('A')) $$;
create function t.vencida(al text, pag text, dias int, v int) returns uuid language plpgsql security definer as $$
declare c uuid := privado.nova_cobranca(t.id('A'), t.id(pag), t.hj() - dias, v, false);
begin insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) values (t.id('A'), c, t.id(al), 'Mensalidade', v); return c; end $$;
create function t.linha(quem text) returns jsonb language sql as $$ select d from jsonb_array_elements(ver_atrasados(t.id('A')) -> 'devedores') d where d ->> 'id' = t.id(quem)::text $$;
create function t.registrar(quem text, r text, dias int, canal text default 'whatsapp') returns text language sql as $$
  select t.erro(format('select registrar_contato_cobranca(%L, %L)', t.id(quem), jsonb_build_object('canal', canal, 'resultado', r, 'ate', t.hj() + dias, 'observacao', 'Combinado por mensagem'))) $$;

insert into t.v (n) values ('dono'), ('recepcao'), ('prof'), ('mae'), ('fora');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '-atr@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente;
grant execute on all functions in schema t to authenticated;
select t.entrar('dono');
insert into t.v select 'A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro');
select t.sair();
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('recepcao', 'prof', 'mae') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case x.n when 'prof' then 'professor' when 'mae' then 'responsavel' else x.n end::papel from v join t.v x on x.id = v.conta_id;
insert into t.v (n) values ('p_mae'), ('p_ana'), ('p_caio'), ('p_bia');
insert into pessoas (id, academia_id, nome, nascimento, conta_id) values (t.id('p_mae'), t.id('A'), 'Marta Mãe', '1985-01-01', t.id('mae')), (t.id('p_ana'), t.id('A'), 'Ana Adulta', '1990-01-01', null),
  (t.id('p_caio'), t.id('A'), 'Caio', current_date - 3650, null), (t.id('p_bia'), t.id('A'), 'Bia', current_date - 3000, null);
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select v.id, t.id('A'), (select id from unidades where academia_id = t.id('A')), row_number() over (order by n), '2024-01-01' from t.v v where n in ('p_ana', 'p_caio', 'p_bia');
insert into responsabilidades (academia_id, aluno_id, responsavel_id, parentesco) values (t.id('A'), t.id('p_caio'), t.id('p_mae'), 'Mãe'), (t.id('A'), t.id('p_bia'), t.id('p_mae'), 'Mãe');
insert into pessoa_privado (pessoa_id, academia_id, telefone) values (t.id('p_mae'), t.id('A'), '81999990000');
update regras_cobranca set multa_pct = 2, pix_chave = 'pix@teste.local' where academia_id = t.id('A');

-- ------------------------------------------------------------ a fila
select t.entrar('recepcao');
select is(ver_atrasados(t.id('A')), '{"total": 0, "prometido": 0, "recuperado": 0, "devedores": []}'::jsonb, 'sem atraso, fila vazia');
select is(t.registrar('p_mae', 'prometeu', 3), 'Esta pessoa não tem mais nada atrasado.', 'sem dívida não há o que registrar');
select t.sair();
insert into t.v select 'c1', t.vencida('p_caio', 'p_mae', 20, 10000);
insert into t.v select 'c2', t.vencida('p_bia', 'p_mae', 5, 10000);
insert into t.v select 'c3', t.vencida('p_ana', 'p_ana', 2, 5000);
insert into t.v select 'c4', t.vencida('p_ana', 'p_ana', -4, 5000);
select t.entrar('recepcao');
select is(jsonb_array_length(ver_atrasados(t.id('A')) -> 'devedores'), 2, 'uma linha por quem paga');
select is(t.linha('p_mae') - 'id' - 'venceu' - 'foto', '{"nome": "Marta Mãe", "dias": 20, "falar": true, "total": 20400, "alunos": ["Bia", "Caio"], "contato": null, "quantas": 2, "quebrou": false}'::jsonb, 'a mãe aparece uma vez, com as duas cobranças e a multa');
select is(t.linha('p_ana') ->> 'total', '5100', 'o que ainda vai vencer não entra');
select is(ver_atrasados(t.id('A')) -> 'devedores' -> 0 ->> 'nome', 'Marta Mãe', 'o atraso mais antigo vem primeiro');

-- ------------------------------------------------------------ promessa
select is(t.registrar('p_mae', 'prometeu', -1), 'A promessa precisa ser de hoje até três meses.', 'promessa não fica no passado');
select is(t.registrar('p_mae', 'sem_resposta', 0), 'O retorno precisa ser de amanhã até três meses.', 'retorno é a partir de amanhã');
select is(t.registrar('p_mae', 'prometeu', 91), 'A promessa precisa ser de hoje até três meses.', 'nem passa de três meses');
select is(t.erro(format('select registrar_contato_cobranca(%L, %L)', t.id('p_mae'), '{"canal": "whatsapp", "resultado": "prometeu"}')), 'Informe a data.', 'promessa precisa de data');
select is(t.erro(format('select registrar_contato_cobranca(%L, %L)', t.id('p_mae'), '{}')), 'Diga como foi o contato e o resultado.', 'e de resultado');
select is(t.registrar('p_mae', 'prometeu', 0), 'passou', 'promete para hoje');
select is((t.linha('p_mae') ->> 'falar')::boolean, false, 'no dia prometido ainda se espera');
select is(ver_atrasados(t.id('A')) ->> 'prometido', '20400', 'o prometido é somado');
select t.sair(); update contatos_cobranca set ate = t.hj() - 1; select t.entrar('recepcao');
select is((t.linha('p_mae') ->> 'quebrou') || (t.linha('p_mae') ->> 'falar'), 'truetrue', 'passou do dia: promessa vencida, falar de novo');
select is(ver_atrasados(t.id('A')) ->> 'prometido', '0', 'e deixa de contar como prometido');
select ok(ver_devedor(t.id('p_mae')) ->> 'mensagem' like '%{combinado}%', 'a mensagem lembra o combinado');
select ok(ver_devedor(t.id('p_ana')) ->> 'mensagem' not like '%{combinado}%', 'quem nunca prometeu recebe a comum');
select is(t.registrar('p_ana', 'sem_resposta', 1, 'ligacao'), 'passou', 'não atendeu: tentar amanhã');
select is((t.linha('p_ana') ->> 'falar')::boolean, false, 'some da lista de hoje');
select t.sair(); update contatos_cobranca set ate = t.hj() where pagador_id = t.id('p_ana'); select t.entrar('recepcao');
select is((t.linha('p_ana') ->> 'falar')::boolean, true, 'e volta no dia marcado');

-- ------------------------------------------------------------ pagou
select t.entrar('dono');
select receber_cobranca(t.id('c3'), 'pix', t.hj());
select is(t.linha('p_ana'), null, 'pagou, sai da fila');
select is(ver_atrasados(t.id('A')) ->> 'recuperado', '5100', 'o que entrou depois de uma conversa é contado');
select receber_cobranca(t.id('c2'), 'dinheiro', t.hj() - 1);
select is(ver_atrasados(t.id('A')) ->> 'recuperado', '5100', 'pago antes da conversa não conta');
select t.sair();
update contatos_cobranca set em = now() - interval '60 days' where pagador_id = t.id('p_mae');
select t.entrar('recepcao');
select is(t.linha('p_mae') ->> 'contato', null, 'conversa de dívida antiga não vale para a nova');
select is(jsonb_array_length(ver_devedor(t.id('p_mae')) -> 'contatos'), 1, 'mas continua no histórico dela');
select t.sair();
insert into comprovantes (academia_id, cobranca_id, arquivo) select t.id('A'), t.id('c1'), t.id('A') || '/' || t.id('c1') || '/x.pdf';
select t.entrar('recepcao');
select is(t.linha('p_mae'), null, 'com comprovante em análise, ninguém cobra');
select t.sair(); delete from comprovantes where cobranca_id = t.id('c1');

-- ------------------------------------------------------------ quem pode
select t.entrar('recepcao');
select is(ver_devedor(t.id('p_mae')) ->> 'telefone', '81999990000', 'a recepção vê o telefone');
select is(ver_devedor(t.id('p_mae')) -> 'pix' ->> 'chave', 'pix@teste.local', 'e a chave Pix para mandar junto');
select is(t.registrar('p_mae', 'prometeu', 5), 'passou', 'registra');
select t.sair(); insert into t.v select 'k', id from contatos_cobranca where pagador_id = t.id('p_mae') order by em desc limit 1;
select t.entrar('prof');
select is(t.erro(format('select ver_atrasados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'professor não vê a fila');
select is(t.erro(format('select ver_devedor(%L)', t.id('p_mae'))), 'Você não tem permissão para fazer isso.', 'nem uma pessoa dela');
select is(t.erro(format('select apagar_contato_cobranca(%L)', t.id('k'))), 'Você não tem permissão para fazer isso.', 'nem apaga registro');
select t.entrar('dono'); select definir_permissao_papel(t.id('A'), 'professor', 'cobrancas.ver', true);
select t.entrar('prof');
select is(ver_devedor(t.id('p_mae')) ->> 'telefone', null, 'liberado para cobranças, ainda não vê telefone de quem não é aluno dele');
select t.entrar('mae');
select is(t.erro(format('select ver_atrasados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'quem paga não vê a fila');
select is(t.erro(format('select ver_devedor(%L)', t.id('p_mae'))), 'Você não tem permissão para fazer isso.', 'nem as anotações sobre si dentro do app');
select is(jsonb_array_length(exportar_meus_dados() -> 'contatos_de_cobranca'), 2, 'mas baixa todas nos próprios dados');
select t.entrar('fora');
select is(t.erro(format('select ver_atrasados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'de fora não vê nada');
select is(t.erro('select * from contatos_cobranca'), 'permission denied for table contatos_cobranca', 'nem lê a tabela');
select t.entrar('dono');
select is(t.erro(format('select apagar_contato_cobranca(%L)', t.id('k'))), 'Só quem registrou pode apagar.', 'nem o dono apaga o registro de outro');

-- ------------------------------------------------------------ lembrete automático
select t.sair();
select is(privado.promessa_de_pe(t.id('p_mae'), t.hj() - 20), true, 'com promessa de pé, o lembrete automático espera');
update contatos_cobranca set ate = t.hj() - 1 where id = t.id('k');
select is(privado.promessa_de_pe(t.id('p_mae'), t.hj() - 20), false, 'promessa vencida: volta a lembrar');
select is(privado.promessa_de_pe(t.id('p_ana'), t.hj()), false, 'sem conversa, lembra normalmente');
select t.entrar('recepcao');
select is(t.erro(format('select apagar_contato_cobranca(%L)', t.id('k'))), 'passou', 'quem registrou apaga');
select t.entrar('dono');
select ok(exists (select 1 from auditoria where academia_id = t.id('A') and tabela = 'contatos_cobranca'), 'e fica no histórico');

-- ------------------------------------------------------------ mensagens
select t.entrar('recepcao');
select is(t.erro(format('select salvar_mensagens_cobranca(%L, %L)', t.id('A'), '{}')), 'Você não tem permissão para fazer isso.', 'recepção não muda o texto');
select t.entrar('dono');
select is(t.erro(format('select salvar_mensagens_cobranca(%L, %L)', t.id('A'), '{"cobranca": "curta"}')), 'Cada mensagem precisa ter de 10 a 600 letras.', 'texto curto não serve');
select salvar_mensagens_cobranca(t.id('A'), '{"cobranca": "Olá {nome}, falta {valor}."}');
select is(ver_mensagens_cobranca(t.id('A')) ->> 'cobranca', 'Olá {nome}, falta {valor}.', 'guarda o texto da academia');
select salvar_mensagens_cobranca(t.id('A'), '{"cobranca": ""}');
select ok(ver_mensagens_cobranca(t.id('A')) ->> 'cobranca' like 'Oi, {nome}!%', 'vazio volta ao original');

-- ------------------------------------------------------------ atestados
select t.sair();
insert into aluno_documentos (academia_id, aluno_id, tipo, nome, arquivo, validade) values
  (t.id('A'), t.id('p_ana'), 'atestado', 'Antigo', 'a1', t.hj() - 10), (t.id('A'), t.id('p_caio'), 'atestado', 'Caio', 'a2', t.hj() + 15),
  (t.id('A'), t.id('p_bia'), 'atestado', 'Bia', 'a3', t.hj() + 16), (t.id('A'), t.id('p_bia'), 'identidade', 'RG', 'a4', t.hj());
select t.entrar('recepcao');
select is((select string_agg((x ->> 'nome') || ' ' || (x ->> 'dias'), ', ') from jsonb_array_elements(ver_atestados(t.id('A'))) x), 'Ana Adulta -10, Caio 15', 'vencidos e os que vencem em 15 dias');
select t.entrar('prof');
select is(t.erro(format('select ver_atestados(%L)', t.id('A'))), 'Você não tem permissão para fazer isso.', 'professor sem contato liberado não vê');
select t.sair();
insert into aluno_documentos (academia_id, aluno_id, tipo, nome, arquivo, validade) values (t.id('A'), t.id('p_ana'), 'atestado', 'Novo', 'a5', t.hj() + 300);
update alunos set situacao = 'inativo' where id = t.id('p_caio');
select t.entrar('recepcao');
select is(ver_atestados(t.id('A')), '[]'::jsonb, 'atestado novo ou aluno inativo: sai da lista');

-- ------------------------------------------------------------ exclusão
select t.sair();
insert into contatos_cobranca (academia_id, pagador_id, canal, resultado, ate) values (t.id('A'), t.id('p_ana'), 'email', 'outro', t.hj());
update alunos set removido_em = now() where id = t.id('p_ana');
select is((select count(*)::int from contatos_cobranca where pagador_id = t.id('p_ana')), 0, 'excluir os dados do aluno apaga as conversas');
select * from finish();
