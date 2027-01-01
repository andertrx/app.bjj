-- Despesas, caixa, fluxo, relatório e recibo. Roda numa transação e desfaz tudo.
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

create function t.cat() returns uuid language sql security definer as $$ select id from public.categorias_despesa where academia_id = t.id('A') and nome = 'Aluguel' $$;
create function t.cx(x text) returns uuid language sql security definer as $$ select id from public.caixas where operador_id = t.id(x) order by aberto_em desc limit 1 $$;
create function t.saldo(x text) returns int language sql security definer as $$ select privado.saldo_caixa(t.cx(x)) $$;
create function t.und() returns uuid language sql security definer as $$ select id from public.unidades where academia_id = t.id('A') $$;
create function t.desp(d text, v int, venc date) returns jsonb language sql as $$ select jsonb_build_object('categoria', t.cat(), 'descricao', d, 'valor', v, 'vencimento', venc) $$;
create function t.pg(c text) returns uuid language sql security definer as $$ select id from public.pagamentos where cobranca_id = t.id(c) order by criado_em desc limit 1 $$;
grant execute on all functions in schema t to authenticated;
insert into t.v (n, id) values ('c1', t.vencida('p_bia', 'p_mae', 0, 15000)), ('c2', t.vencida('p_ana', 'p_ana', 0, 20000)), ('c3', t.vencida('p_davi', 'p_davi', 0, 30000));
insert into papel_permissoes (academia_id, papel, permissao, permitido) values (t.id('A'), 'recepcao', 'cobrancas.receber', true) on conflict (academia_id, papel, permissao) do update set permitido = true;

-- ------------------------------------------------------------ permissões
select is((select count(*) from categorias_despesa where academia_id = t.id('A')), 7::bigint, 'a academia nasce com categorias');
select t.entrar('recepcao');
select throws_ok($$ select salvar_despesa(t.id('A'), null, t.desp('Luz', 100, t.hj())) $$, '42501', null, 'recepção não lança despesa');
select throws_ok($$ select ver_despesas(t.id('A'), t.hj()) $$, '42501', null, 'nem vê despesas');
select throws_ok($$ select ver_relatorio(t.id('A'), t.hj()) $$, '42501', null, 'nem o relatório');
select throws_ok($$ select ver_fluxo(t.id('A'), t.hj()) $$, '42501', null, 'nem o fluxo');
select throws_ok($$ select ver_lancamentos(t.id('A'), t.hj()) $$, '42501', null, 'nem exporta');
select t.entrar('prof');
select throws_ok($$ select abrir_caixa(t.id('A'), t.und(), 0) $$, '42501', null, 'professor não abre caixa');

-- ------------------------------------------------------------ caixa
select t.entrar('recepcao');
select is(t.erro($$ select mover_meu_caixa(t.id('A'), 'reforco', 100, 'troco') $$), 'Abra o caixa antes.', 'sem caixa, não lança');
select lives_ok($$ select abrir_caixa(t.id('A'), t.und(), 5000) $$, 'abre com troco');
select is(t.erro($$ select abrir_caixa(t.id('A'), t.und(), 0) $$), 'Você já tem um caixa aberto.', 'um caixa por pessoa');
select receber_cobranca(t.id('c1'), 'dinheiro', t.hj());
select is(t.saldo('recepcao'), 20000, 'dinheiro recebido entra no caixa');
select receber_cobranca(t.id('c2'), 'pix', t.hj());
select is(t.saldo('recepcao'), 20000, 'Pix não entra na gaveta');
select is(ver_caixa(t.id('A')) #> '{aberto,esperado}', 'null'::jsonb, 'quem opera não vê o esperado antes de contar');
select is(t.erro($$ select mover_meu_caixa(t.id('A'), 'retirada', 20001, 'depósito') $$), 'Não há esse valor em dinheiro no caixa.', 'não retira mais do que há');
select is(t.erro($$ select mover_meu_caixa(t.id('A'), 'recebimento', 100, 'forçado') $$) <> 'passou', true, 'não inventa recebimento');
select mover_meu_caixa(t.id('A'), 'retirada', 10000, 'Depósito no banco');
select is(t.saldo('recepcao'), 10000, 'retirada sai do caixa');
select is(fechar_caixa(t.cx('recepcao'), 9000), '{"fechado": false}'::jsonb, 'diferença pede explicação e não revela o valor');
select is(ver_caixa(t.id('A')) #>> '{aberto,id}', t.cx('recepcao')::text, 'e o caixa segue aberto');
select t.entrar('dono');
select is(jsonb_array_length(ver_caixa(t.id('A')) -> 'outros'), 1, 'o dono vê o caixa dos outros');
select is(t.erro($$ select estornar_cobranca(t.id('c1'), 'devolucao', 1000, 'motivo certo', true) $$), 'Abra o seu caixa antes, ou desmarque a saída pelo caixa.', 'devolver pelo caixa exige caixa');
select is(t.erro($$ select estornar_cobranca(t.id('c1'), 'engano', null, 'não pagou de verdade') $$), 'Não há esse valor em dinheiro no caixa.', 'desfazer a baixa não deixa a gaveta negativa');
select t.entrar('recepcao');
select mover_meu_caixa(t.id('A'), 'reforco', 10000, 'Voltou do banco');
select t.entrar('dono');
select estornar_cobranca(t.id('c1'), 'engano', null, 'não pagou de verdade');
select is(t.saldo('recepcao'), 5000, 'desfazer a baixa tira do caixa aberto');
select t.entrar('recepcao');
select is(fechar_caixa(t.cx('recepcao'), 4900, 'Troco dado a mais') ->> 'esperado', '5000', 'fecha com diferença explicada');
select is(t.erro($$ select fechar_caixa(t.cx('recepcao'), 5000) $$), 'Este caixa já foi fechado.', 'não fecha duas vezes');
select is(ver_caixa(t.id('A')) #>> '{fechados,0,contado}', '4900', 'vê os próprios caixas fechados');
select t.sair();
select throws_ok($$ update caixas set contado = 5000 where id = t.cx('recepcao') $$, '42501', null, 'caixa fechado não muda');
select throws_ok($$ delete from caixa_movimentos $$, '42501', null, 'movimento não se apaga');
select t.entrar('gestor');
select lives_ok($$ select abrir_caixa(t.id('A'), t.und(), 0) $$, 'gestor abre o dele');
select t.entrar('recepcao');
select throws_ok($$ select fechar_caixa(t.cx('gestor'), 0) $$, '42501', null, 'recepção não fecha o caixa de outra pessoa');
select throws_ok($$ select ver_movimentos_caixa(t.cx('gestor')) $$, '42501', null, 'nem vê os movimentos');

-- ------------------------------------------------------------ despesas
select t.entrar('gestor');
insert into t.v (n, id) values ('luz', salvar_despesa(t.id('A'), null, t.desp('Luz', 8000, t.hj())));
select is(t.erro($$ select salvar_despesa(t.id('A'), null, t.desp('Luz', 8000, t.hj()) - 'categoria') $$), 'Escolha a categoria.', 'precisa de categoria');
select is(t.erro($$ select pagar_despesa(t.id('luz'), t.hj(), 'pix', true) $$), 'Do caixa só sai dinheiro pago hoje.', 'Pix não sai do caixa');
select is(t.erro($$ select pagar_despesa(t.id('luz'), t.hj(), 'dinheiro', true) $$), 'Não há esse valor em dinheiro no caixa.', 'caixa vazio não paga');
select mover_meu_caixa(t.id('A'), 'reforco', 10000, 'Troco');
select lives_ok($$ select pagar_despesa(t.id('luz'), t.hj(), 'dinheiro', true) $$, 'paga pelo caixa');
select is(t.saldo('gestor'), 2000, 'saiu da gaveta');
select is(t.erro($$ select pagar_despesa(t.id('luz'), t.hj(), 'pix') $$), 'Esta despesa já foi paga ou excluída.', 'não paga duas vezes');
select is(t.erro($$ select excluir_despesa(t.id('luz')) $$), 'Desfaça o pagamento antes de excluir.', 'paga não se exclui');
select desfazer_despesa(t.id('luz'));
select is(t.saldo('gestor'), 10000, 'desfazer devolve à gaveta');
select pagar_despesa(t.id('luz'), t.hj(), 'dinheiro', true);
select desfazer_despesa(t.id('luz'));
select is(t.saldo('gestor'), 10000, 'pagar e desfazer de novo continua certo');
select pagar_despesa(t.id('luz'), t.hj(), 'pix');
insert into t.v (n, id) values ('fixa', salvar_despesa_fixa(t.id('A'), null, jsonb_build_object('categoria', t.cat(), 'descricao', 'Aluguel', 'valor', 100000, 'dia', extract(day from t.dia(0))::int)));
select t.sair();
select cmp_ok((select count(*) from despesas where fixa_id = t.id('fixa')), '>=', 1::bigint, 'a fixa gera os próximos meses');
select is(privado.gerar_despesas(t.id('A')), 0, 'gerar de novo não repete');
select t.entrar('gestor');
select salvar_despesa_fixa(t.id('A'), t.id('fixa'), jsonb_build_object('categoria', t.cat(), 'descricao', 'Aluguel', 'valor', 120000, 'dia', extract(day from t.dia(0))::int, 'ativa', true));
select t.sair();
select is((select count(*) from despesas where fixa_id = t.id('fixa') and valor <> 120000), 0::bigint, 'o novo valor vale para as que ainda vencem');
select t.entrar('gestor');
select salvar_despesa_fixa(t.id('A'), t.id('fixa'), jsonb_build_object('categoria', t.cat(), 'descricao', 'Aluguel', 'valor', 120000, 'dia', extract(day from t.dia(0))::int, 'ativa', false));
select t.sair();
select is((select count(*) from despesas where fixa_id = t.id('fixa') and cancelada_em is null and vencimento > t.hj()), 0::bigint, 'desligar tira as futuras');
select t.entrar('gestor');
select salvar_despesa_fixa(t.id('A'), t.id('fixa'), jsonb_build_object('categoria', t.cat(), 'descricao', 'Aluguel', 'valor', 120000, 'dia', extract(day from t.dia(0))::int, 'ativa', true));
select t.sair();
select cmp_ok((select count(*) from despesas where fixa_id = t.id('fixa') and cancelada_em is null), '>=', 1::bigint, 'religar traz de volta');

-- ------------------------------------------------------------ números que batem
select t.entrar('dono');
select receber_cobranca(t.id('c3'), 'cartao_debito', t.hj());
select estornar_cobranca(t.id('c3'), 'devolucao', 10000, 'saiu antes do fim');
select t.sair(); create temp table r (m jsonb, f jsonb, l jsonb, s jsonb); grant all on r to authenticated; select t.entrar('dono');
insert into r select ver_relatorio(t.id('A'), t.hj()) -> 'mes' as m, ver_fluxo(t.id('A'), t.hj()) as f, ver_lancamentos(t.id('A'), t.hj()) as l, resumo_financeiro(t.id('A'), t.hj()) as s;
select is((select (m ->> 'recebido')::int from r), 50000, 'recebido: Pix e débito, sem a baixa desfeita');
select is((select (m ->> 'devolvido')::int from r), 10000, 'devolvido');
select is((select (m ->> 'despesas')::int from r), 8000, 'despesas pagas');
select is((select (m ->> 'resultado')::int from r), 32000, 'resultado');
select is((select sum((x ->> 'valor')::int) from r, jsonb_array_elements(l) x), 32000::bigint, 'a exportação soma o mesmo resultado');
select is((select sum((x ->> 'entrou')::int - (x ->> 'saiu')::int) from r, jsonb_array_elements(f -> 'semanas') x), 32000::bigint, 'o fluxo soma o mesmo resultado');
select is((select (s ->> 'recebido')::int - (s ->> 'despesas')::int from r), 32000, 'e o resumo também');

-- ------------------------------------------------------------ recibo
select is((ver_recibo(t.pg('c3')) ->> 'valor')::int, 20000, 'o recibo desconta o que foi devolvido');
select is(t.erro($$ select ver_recibo(t.pg('c1')) $$), 'Este pagamento foi desfeito ou devolvido. Não há recibo.', 'baixa desfeita não tem recibo');
select t.entrar('adulto');
select lives_ok($$ select ver_recibo(t.pg('c2')) $$, 'quem pagou vê o próprio recibo');
select throws_ok($$ select ver_recibo(t.pg('c3')) $$, '42501', null, 'e não o de outra pessoa');
select is(privado.usa_arquivo_despesa(t.id('A') || '/' || t.id('luz') || '/anexo-123.png'), false, 'aluno não mexe em anexo de despesa');
select * from finish();
rollback;
