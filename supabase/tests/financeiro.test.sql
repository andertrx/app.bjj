-- Planos, contratos, cobranças, encargos, baixa, estorno, comprovantes e bloqueio. Roda numa transação e desfaz tudo.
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

-- ------------------------------------------------------------ planos
select t.entrar('recepcao');
select throws_ok($$ select salvar_plano(t.id('A'), null, '{"nome":"X","valor":1000,"meses":1}') $$, '42501', null, 'recepção não cria plano');
select throws_ok($$ select resumo_financeiro(t.id('A'), t.hj()) $$, '42501', null, 'recepção não vê o resumo');
select throws_ok($$ select salvar_contrato(t.id('p_ana'), '{}') $$, '42501', null, 'recepção não aplica plano sem o dono liberar');
select lives_ok($$ select listar_cobrancas(t.id('A')) $$, 'recepção vê cobranças');
select t.entrar('prof');
select throws_ok($$ select listar_cobrancas(t.id('A')) $$, '42501', null, 'professor não vê cobranças');
select throws_ok($$ select ver_financeiro_aluno(t.id('p_ana')) $$, '42501', null, 'professor não vê o financeiro do aluno');
select t.entrar('gestor');
insert into t.v (n, id) values ('mensal', salvar_plano(t.id('A'), null, '{"nome":"Mensal","valor":15000,"meses":1,"limite_semana":2}')), ('tri', salvar_plano(t.id('A'), null, '{"nome":"Trimestral","valor":40000,"meses":3}'));
insert into t.v (n, id) values ('bolsa', salvar_desconto(t.id('A'), null, '{"nome":"Bolsa 50%","tipo":"percentual","valor":5000,"regra":"manual"}')), ('dez', salvar_desconto(t.id('A'), null, '{"nome":"Dez reais","tipo":"valor","valor":1000,"regra":"manual"}')),
  ('cheia', salvar_desconto(t.id('A'), null, '{"nome":"Integral","tipo":"percentual","valor":10000,"regra":"manual"}'));
select is(t.erro($$ select salvar_plano(t.id('A'), null, '{"nome":"Y","valor":-5,"meses":1}') $$) <> 'passou', true, 'valor negativo é recusado');

-- ------------------------------------------------------------ contrato e geração
select is(t.erro($$ select salvar_contrato(t.id('p_caio'), t.ct('mensal', 'p_caio', 15000, t.dia(3))) $$), 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.', 'criança não paga');
select is(t.erro($$ select salvar_contrato(t.id('p_ana'), t.ct('mensal', 'p_mae', 15000, t.dia(3))) $$), 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.', 'estranho não paga');
select lives_ok($$ select salvar_contrato(t.id('p_ana'), t.ct('mensal', 'p_ana', 15000, t.dia(3), jsonb_build_array(jsonb_build_object('id', t.id('dez'), 'ate', null)))) $$, 'aplica o plano');
select is((ver_cobranca(t.cob('p_ana')) ->> 'valor')::int, 14000, 'a primeira cobrança sai com o desconto');
select t.sair();
select is(privado.gerar_cobrancas(t.id('A')), 0, 'gerar de novo não repete a mensalidade');
select is((select count(*) from cobranca_itens where aluno_id = t.id('p_ana')), 1::bigint, 'uma mensalidade só');
select throws_ok($$ insert into cobranca_itens (academia_id, cobranca_id, aluno_id, contrato_id, referencia, descricao, valor) select academia_id, cobranca_id, aluno_id, contrato_id, referencia, 'Repetida', 1 from cobranca_itens where aluno_id = t.id('p_ana') $$, '23505', null, 'o banco recusa a mensalidade repetida');
select is((select proximo from contratos where aluno_id = t.id('p_ana')), (t.dia(3) + interval '1 month')::date, 'o próximo vencimento anda um mês');
select is(privado.limite_de(t.id('p_ana')), 2, 'o limite do plano vale no check-in');
update alunos set limite_semana = 5 where id = t.id('p_ana');
select is(privado.limite_de(t.id('p_ana')), 5, 'o limite da ficha vale por cima do plano');
select t.entrar('gestor');
select is(t.erro($$ select salvar_contrato(t.id('p_ana'), t.ct('mensal', 'p_ana', 15000, t.dia(3))) $$), 'A mensalidade desse mês já foi gerada. Escolha um mês seguinte.', 'não volta para um mês já cobrado');
select lives_ok($$ select salvar_plano(t.id('A'), t.id('mensal'), '{"nome":"Mensal","valor":20000,"meses":1,"limite_semana":2,"ativo":true}') $$, 'reajusta o plano');
select is((ver_financeiro_aluno(t.id('p_ana')) #>> '{contrato,valor}')::int, 15000, 'reajuste do plano não muda o contrato');
select lives_ok($$ select salvar_contrato(t.id('p_davi'), t.ct('tri', 'p_davi', 40000, t.dia(3), jsonb_build_array(jsonb_build_object('id', t.id('cheia'), 'ate', null)))) $$, 'bolsa integral');
select is(t.cob('p_davi'), null, 'bolsa integral não gera cobrança de zero');
select is((ver_financeiro_aluno(t.id('p_davi')) #>> '{contrato,proximo}')::date, (t.dia(3) + interval '3 months')::date, 'o trimestral anda três meses');

-- ------------------------------------------------------------ desconto família e cobrança única
select lives_ok($$ select salvar_desconto(t.id('A'), null, '{"nome":"Família","tipo":"percentual","valor":2000,"regra":"familia"}') $$, 'cria o desconto família');
select is(t.erro($$ select salvar_desconto(t.id('A'), null, '{"nome":"Outro","tipo":"percentual","valor":2000,"regra":"familia","ativo":true}') $$), 'Já existe um desconto família ativo. Edite ou desative o outro.', 'só um desconto família');
select lives_ok($$ select salvar_regras_cobranca(t.id('A'), t.regra('{"junta_familia":true}')) $$, 'junta a família');
select salvar_contrato(t.id('p_caio'), t.ct('mensal', 'p_mae', 15000, t.dia(5)));
select salvar_contrato(t.id('p_bia'), t.ct('mensal', 'p_mae', 10000, t.dia(5)));
select is(t.cob('p_caio'), t.cob('p_bia'), 'os dois irmãos ficam na mesma cobrança');
select is((ver_cobranca(t.cob('p_bia')) ->> 'valor')::int, 23000, 'só o segundo tem o desconto família');

select t.sair();
update contratos set valor = 15000, criado_em = now() + interval '1 minute' where aluno_id = t.id('p_bia');
select is((select array_agg(privado.desconto_de(c, t.hj()) order by c.criado_em) from contratos c where aluno_id in (t.id('p_caio'), t.id('p_bia'))), array[0, 3000], 'com valores iguais, o contrato mais antigo paga inteiro');

-- ------------------------------------------------------------ quem vê
select t.entrar('mae');
select is(jsonb_array_length(minhas_cobrancas(t.id('A'))), 1, 'a mãe vê a cobrança dela');
select lives_ok($$ select ver_cobranca(t.cob('p_bia')) $$, 'e abre');
select throws_ok($$ select ver_cobranca(t.cob('p_ana')) $$, '42501', null, 'mas não a de outra pessoa');
select throws_ok($$ select receber_cobranca(t.cob('p_bia'), 'pix', t.hj()) $$, '42501', null, 'quem paga não dá baixa');
select throws_ok($$ select listar_cobrancas(t.id('A')) $$, '42501', null, 'nem lista as cobranças da academia');
select throws_ok($$ select * from cobrancas $$, '42501', null, 'nem lê a tabela');

-- ------------------------------------------------------------ multa, juros, carência e bloqueio
select t.entrar('gestor');
select salvar_regras_cobranca(t.id('A'), t.regra('{"multa_pct":2,"juros_mes_pct":1,"carencia_dias":5,"bloqueia":true,"bloqueio_dias":15}'));
select t.sair();
insert into t.v (n, id) values ('c5', t.vencida('p_davi', 'p_davi', 5, 10000)), ('c10', t.vencida('p_davi', 'p_davi', 10, 10000));
select is((select multa + juros from cobrancas c, privado.encargos(c, t.hj()) where c.id = t.id('c5')), 0, 'na carência não há multa nem juros');
select is((select array[multa, juros] from cobrancas c, privado.encargos(c, t.hj()) where c.id = t.id('c10')), array[200, 33], 'depois dela, 2% e 1% ao mês desde o vencimento');
select is(privado.bloqueado(t.id('p_davi')), false, '10 dias ainda não bloqueia');
insert into t.v (n, id) values ('c16', t.vencida('p_davi', 'p_davi', 16, 10000));
select is(privado.bloqueado(t.id('p_davi')), true, '16 dias bloqueia');
select is(privado.bloqueado(t.id('p_ana')), false, 'e só o aluno da cobrança');

-- ------------------------------------------------------------ baixa, cancelamento e estorno
select t.entrar('recepcao');
select throws_ok($$ select receber_cobranca(t.id('c16'), 'dinheiro', t.hj()) $$, '42501', null, 'recepção não recebe sem o dono liberar');
select throws_ok($$ select cancelar_cobranca(t.id('c16'), 'motivo certo') $$, '42501', null, 'nem cancela');
select t.entrar('gestor');
select is(t.erro($$ select receber_cobranca(t.id('c16'), 'dinheiro', t.hj() + 1) $$), 'A data do pagamento não pode ser no futuro.', 'data futura não');
select lives_ok($$ select receber_cobranca(t.id('c16'), 'dinheiro', t.hj()) $$, 'recebe em dinheiro');
select is((ver_cobranca(t.id('c16')) #>> '{pagamentos,0,valor}')::int, 10253, 'com multa e juros');
select is(t.erro($$ select receber_cobranca(t.id('c16'), 'pix', t.hj()) $$), 'Esta cobrança já foi paga.', 'não dá baixa duas vezes');
select is(t.erro($$ select cancelar_cobranca(t.id('c16'), 'motivo certo') $$), 'Só dá para cancelar uma cobrança em aberto.', 'nem cancela o que foi pago');
select lives_ok($$ select receber_cobranca(t.id('c10'), 'pix', t.hj(), true) $$, 'dispensa os encargos');
select is((ver_cobranca(t.id('c10')) #>> '{pagamentos,0,valor}')::int, 10000, 'entra só o valor');
select is((ver_cobranca(t.id('c10')) #>> '{pagamentos,0,dispensado}')::int, 233, 'e o que foi dispensado fica guardado');
select throws_ok($$ select estornar_cobranca(t.id('c10'), 'devolucao', 1, 'motivo certo') $$, '42501', null, 'gestor não estorna sem o dono liberar');
select is((resumo_financeiro(t.id('A'), t.hj()) ->> 'recebido')::int, 20253, 'o recebido do mês soma as duas baixas');
select t.sair();
select is(privado.bloqueado(t.id('p_davi')), false, 'pagou, desbloqueou');
select t.entrar('dono');
select is(t.erro($$ select estornar_cobranca(t.id('c10'), 'devolucao', 10001, 'motivo certo') $$), 'O valor precisa ser menor ou igual ao que foi pago.', 'não devolve mais do que entrou');
select lives_ok($$ select estornar_cobranca(t.id('c10'), 'devolucao', 4000, 'motivo certo') $$, 'devolve uma parte');
select is(ver_cobranca(t.id('c10')) ->> 'situacao', 'estornada_parcial', 'situação parcial');
select is(t.erro($$ select estornar_cobranca(t.id('c10'), 'devolucao', 6001, 'motivo certo') $$), 'O valor precisa ser menor ou igual ao que foi pago.', 'a soma das devoluções também tem teto');
select estornar_cobranca(t.id('c10'), 'devolucao', 6000, 'motivo certo');
select is(ver_cobranca(t.id('c10')) ->> 'situacao', 'estornada', 'devolveu tudo');
select lives_ok($$ select estornar_cobranca(t.id('c16'), 'engano', null, 'baixa no aluno errado') $$, 'desfaz uma baixa errada');
select is(ver_cobranca(t.id('c16')) ->> 'situacao', 'atrasada', 'a cobrança volta a ficar em aberto');
select is((resumo_financeiro(t.id('A'), t.hj()) ->> 'recebido')::int, 0, 'e o recebido do mês volta a zero');
select is((resumo_financeiro(t.id('A'), t.hj()) ->> 'devolvido')::int, 10000, 'engano não conta como devolução');
select lives_ok($$ select cancelar_cobranca(t.id('c16'), 'acordo com o aluno') $$, 'cancela com motivo');
select t.sair();
select throws_ok($$ update pagamentos set valor = 1 $$, '42501', null, 'pagamento não se altera, nem por dentro');
select throws_ok($$ delete from estornos $$, '42501', null, 'estorno não se apaga');
select is((select count(*) from auditoria where academia_id = t.id('A') and tabela in ('pagamentos', 'estornos')), 5::bigint, 'baixas e estornos ficam no histórico');

-- ------------------------------------------------------------ comprovante
insert into storage.objects (bucket_id, name, owner_id) select 'comprovantes', t.id('A') || '/' || t.cob('p_bia') || '/comprovante-' || i || '.png', t.id('mae')::text from generate_series(1, 2) i;
insert into t.v (n, txt) select 'arq' || i, t.id('A') || '/' || t.cob('p_bia') || '/comprovante-' || i || '.png' from generate_series(1, 2) i;
select t.entrar('adulto');
select throws_ok($$ select enviar_comprovante(t.cob('p_bia'), t.txt('arq1')) $$, '42501', null, 'outro aluno não envia comprovante por ela');
select is(privado.le_comprovante(t.txt('arq1'), t.id('mae')::text), false, 'nem abre o arquivo');
select is(privado.envia_comprovante(t.txt('arq1')), false, 'nem sobe arquivo na pasta');
select t.entrar('mae');
select is(privado.envia_comprovante(t.txt('arq1')), true, 'a mãe pode subir');
select lives_ok($$ select enviar_comprovante(t.cob('p_bia'), t.txt('arq1')) $$, 'e enviar');
select is(privado.apaga_comprovante(t.txt('arq1'), t.id('mae')::text), false, 'depois de enviado, não apaga');
select is(ver_cobranca(t.cob('p_bia')) ->> 'situacao', 'aberta', 'enviar comprovante não dá baixa');
select t.entrar('gestor');
select is((listar_cobrancas(t.id('A'), 'comprovantes') #>> '{contagem,comprovantes}')::int, 1, 'aparece na fila');
select is(t.erro($$ select receber_cobranca(t.cob('p_bia'), 'pix', t.hj()) $$), 'Há um comprovante esperando. Aprove ou recuse antes.', 'não recebe por fora da fila');
select is(t.erro($$ select avaliar_comprovante(t.cob('p_bia'), false) $$), 'Escreva o motivo da recusa. Quem enviou vai ler.', 'recusa pede motivo');
select lives_ok($$ select avaliar_comprovante(t.cob('p_bia'), false, null, false, 'Valor diferente') $$, 'recusa');
select is(t.erro($$ select avaliar_comprovante(t.cob('p_bia'), true, t.hj()) $$), 'Este comprovante já foi avaliado.', 'não avalia duas vezes');
select t.entrar('mae');
select enviar_comprovante(t.cob('p_bia'), t.txt('arq2'));
select t.entrar('gestor');
select lives_ok($$ select avaliar_comprovante(t.cob('p_bia'), true, t.hj()) $$, 'aprova o segundo');
select is(ver_cobranca(t.cob('p_bia')) ->> 'situacao', 'paga', 'e a cobrança fica paga');

-- ------------------------------------------------------------ pessoas e encerramento
select is(t.erro($$ select remover_responsavel(t.id('p_bia'), t.id('p_mae')) $$) <> 'passou', true, 'quem paga não sai sem trocar o pagador');
select salvar_contrato(t.id('p_caio'), t.ct('mensal', 'p_pai', 15000, (t.dia(5) + interval '1 month')::date));
select salvar_contrato(t.id('p_caio'), t.ct('mensal', 'p_mae', 15000, (t.dia(5) + interval '1 month')::date));
select lives_ok($$ select criar_cobranca(t.id('p_caio'), t.id('p_pai'), t.hj(), 'Kimono', 25000) $$, 'cobrança avulsa para o pai');
select lives_ok($$ select remover_responsavel(t.id('p_caio'), t.id('p_pai')) $$, 'o pai sai, com cobrança no nome dele');
select t.sair();
select is((select nome from pessoas where id = t.id('p_pai')), 'pai', 'o nome fica no registro financeiro');
select is((select count(*) from pessoa_privado where pessoa_id = t.id('p_pai')), 0::bigint, 'o contato sai');
select t.entrar('gestor');
select mudar_situacao_aluno(t.id('p_ana'), 'trancado');
select t.sair();
update contratos set proximo = t.dia(4) where aluno_id = t.id('p_ana');
delete from cobranca_itens where aluno_id = t.id('p_ana');
select is(privado.gerar_cobrancas(t.id('A')), 0, 'trancado não é cobrado');
select t.entrar('gestor');
select mudar_situacao_aluno(t.id('p_ana'), 'inativo');
select is(ver_financeiro_aluno(t.id('p_ana')) -> 'contrato', 'null'::jsonb, 'inativar encerra o contrato');
select t.entrar('mae');
select is(jsonb_array_length(exportar_meus_dados() -> 'cobrancas'), 1, 'as cobranças saem na exportação dos dados');
select t.sair();
select is((select count(*) from cron.job where jobname = 'gerar-cobrancas' and active), 1::bigint, 'a geração automática está agendada');
select * from finish();
rollback;
