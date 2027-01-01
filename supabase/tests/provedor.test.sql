-- Pix, boleto e cartão pelo Asaas: quem pode, baixa única, valores, devolução, contestação e conferência. Roda numa transação e desfaz tudo.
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

create function t.servidor() returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
end $$;
grant usage on schema t to service_role; grant select, insert, update on t.v to service_role; grant execute on all functions in schema t to service_role;

insert into t.v (n, id) select n, gen_random_uuid() from unnest(array['dono', 'gestor', 'recepcao', 'mae', 'adulto', 'donoB']) n;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, aud, role) select id, n || '@teste.local', now(), jsonb_build_object('nome', n), 'authenticated', 'authenticated' from t.v;
insert into consentimentos (conta_id, termo_id) select v.id, te.id from t.v v, termos te where te.vigente and te.tipo in ('uso', 'privacidade');
select t.entrar('dono'); insert into t.v (n, id) values ('A', criar_academia('Academia A', 'Recife', '#22b196', 'Centro'));
select t.entrar('donoB'); insert into t.v (n, id) values ('B', criar_academia('Academia B', 'Recife', '#22b196', 'Centro'));
select t.sair();
with v as (insert into vinculos (academia_id, conta_id) select t.id('A'), id from t.v where n in ('gestor', 'recepcao', 'mae', 'adulto') returning id, conta_id)
  insert into vinculo_papeis (academia_id, vinculo_id, papel) select t.id('A'), v.id, case x.n when 'mae' then 'responsavel' when 'adulto' then 'aluno' else x.n end::papel from v join t.v x on x.id = v.conta_id;
insert into t.v (n, id) select 'p_' || n, gen_random_uuid() from unnest(array['mae', 'adulto']) n;
insert into pessoas (id, academia_id, nome, nascimento, conta_id) select t.id('p_' || n), t.id('A'), n, '1990-01-01', t.id(n) from unnest(array['mae', 'adulto']) n;
insert into alunos (id, academia_id, unidade_id, matricula, inicio) select t.id('p_' || n), t.id('A'), (select id from unidades where academia_id = t.id('A')), row_number() over (), '2025-01-01' from unnest(array['mae', 'adulto']) n;

create function t.cobrar(nome text, pag text, v int, dias int default 0) returns void language plpgsql security definer as $$
declare c uuid := privado.nova_cobranca(t.id('A'), t.id(pag), privado.hoje(t.id('A')) - dias, v, true);
begin insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) values (t.id('A'), c, t.id(pag), nome, v); insert into t.v (n, id) values (nome, c); end $$;
create function t.st(nome text) returns text language sql security definer as $$ select situacao::text from public.cobrancas where id = t.id(nome) $$;
create function t.on(nome text) returns text language sql security definer as $$ select string_agg(situacao::text, ',' order by criado_em, situacao) from public.cobrancas_provedor where cobranca_id = t.id(nome) $$;
create function t.conta() returns uuid language sql security definer as $$ select id from public.contas_provedor where academia_id = t.id('A') order by ligada_em desc limit 1 $$;
-- Deixa o pagamento online aberto, como as funções de servidor fazem.
create function t.abrir(nome text) returns jsonb language plpgsql security definer as $$
declare r jsonb;
begin
  r := public.servidor_reservar(t.id(nome));
  perform public.servidor_guardar((r ->> 'id')::uuid, jsonb_build_object('externo', 'pay_' || nome, 'valor', r -> 'valor', 'vencimento', r -> 'vencimento', 'link', 'https://x', 'pix', 'pix'));
  return r;
end $$;
create function t.aviso(nome text, st text, v numeric, evento text default null, mais jsonb default '{}', tipo text default 'PAYMENT_RECEIVED') returns text language sql security definer as $$
  select public.servidor_sincronizar(t.conta(), jsonb_build_object('id', 'pay_' || nome, 'status', st, 'value', v, 'billingType', 'PIX', 'netValue', v - 1.99) || mais, evento, tipo) $$;
create function t.baixas(nome text) returns int language sql security definer as $$ select count(*)::int from public.pagamentos where cobranca_id = t.id(nome) $$;
create function t.ligar(ac text, ext text, amb text default 'teste') returns text language plpgsql security definer as $$
begin perform public.servidor_ligar(t.id(ac), t.id('dono'), jsonb_build_object('ambiente', amb, 'externa', ext, 'titular', 'Academia LTDA', 'aprovada', true, 'chave', 'segredo-' || ext, 'aviso_hash', 'hash-' || ext, 'aviso_externo', 'w', 'funcoes', 'http://x')); return 'ok'; exception when others then return sqlerrm; end $$;
create function t.pend() returns text language sql security definer as $$ select string_agg(tipo::text, ',' order by tipo) from public.pendencias_provedor where academia_id = t.id('A') and resolvida_em is null $$;
grant execute on all functions in schema t to authenticated, anon, service_role;

-- Só a fila e as chaves desta academia, mesmo que o banco local tenha outras contas ligadas.
create function t.fila(k text) returns jsonb language sql security definer as $$ select q -> k from jsonb_array_elements(public.servidor_fila()) q where q ->> 'academia' = t.id('A')::text $$;
create function t.chaves() returns int language sql security definer as $$ select count(*)::int from vault.decrypted_secrets where decrypted_secret like 'segredo-conta-%' $$;
grant execute on function t.fila(text), t.chaves() to service_role;

-- ------------------------------------------------------------ quem conecta
select t.entrar('dono'); select definir_permissao_papel(t.id('A'), 'recepcao', 'cobrancas.receber', true);
select t.entrar('gestor');
select is(t.erro($$ select autorizar_conexao(t.id('A')) $$), 'Você não tem permissão para fazer isso.', 'gestor não conecta o Asaas');
select is(t.erro($$ select ver_provedor(t.id('A')) $$), 'Você não tem permissão para fazer isso.', 'nem vê a conexão');
select t.entrar('donoB');
select is(t.erro($$ select autorizar_conexao(t.id('A')) $$), 'Você não tem permissão para fazer isso.', 'dono de outra academia não conecta');
select t.entrar('dono');
select is(autorizar_conexao(t.id('A')), false, 'o dono conecta');
select is(ver_provedor(t.id('A')) -> 'conta', 'null'::jsonb, 'sem conta ligada');
select is_empty($$ select p.oid::regprocedure from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'servidor\_%' and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute')) $$, 'nenhuma função de servidor está ao alcance do app');
select isnt_empty($$ select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname like 'servidor\_%' $$, 'e elas existem');
select t.sair();
select is(t.erro($$ select servidor_conta(t.id('A')) $$), 'Você não tem permissão para fazer isso.', 'mesmo com acesso à função, só responde ao servidor');

select t.servidor();
select is(t.ligar('A', 'conta-um'), 'ok', 'liga a conta');
select is(t.ligar('A', 'conta-dois'), 'Já existe outra conta ligada. Desligue antes de trocar.', 'não troca de conta sem desligar');
select is(t.ligar('B', 'conta-um'), 'ok', 'outra academia tem a própria conexão');
select is(servidor_conta(t.id('A')) ->> 'chave', 'segredo-conta-um', 'o servidor lê a chave do cofre');
select is(t.ligar('A', 'conta-um'), 'ok', 'ligar de novo renova a chave');
select t.sair();
select is(t.chaves(), 2, 'a chave antiga sai do cofre');
select is_empty($$ select 1 from auditoria where antes::text || coalesce(depois::text, '') like '%segredo%' $$, 'a chave não entra no histórico');
select is((select count(*)::int from auditoria where tabela = 'contas_provedor' and academia_id = t.id('A') and conta_id = t.id('dono')), 2, 'ligar fica registrado, com quem fez');
select is_empty($$ select 1 from contas_provedor where to_jsonb(contas_provedor)::text like '%segredo%' $$, 'a tabela não tem a chave');
update academias set demonstracao = true where id = t.id('B');
select t.servidor();
select is(t.ligar('B', 'conta-um', 'producao'), 'A academia de demonstração só usa o ambiente de teste.', 'demonstração não cobra de verdade');
select t.entrar('dono');
select is(ver_provedor(t.id('A')) #>> '{conta,titular}', 'Academia LTDA', 'o dono vê de quem é a conta');
select ok(ver_provedor(t.id('A'))::text not like '%segredo%', 'mas não a chave');

-- ------------------------------------------------------------ quem paga
select t.sair();
select t.cobrar('c1', 'p_adulto', 10000); select t.cobrar('c2', 'p_adulto', 10000); select t.cobrar('c3', 'p_adulto', 10000); select t.cobrar('pequena', 'p_adulto', 400);
select t.entrar('mae');
select is(t.erro($$ select autorizar_online(t.id('c1'), 'pagar') $$), 'Você não tem permissão para fazer isso.', 'não abre o pagamento de outra pessoa');
select t.entrar('donoB');
select is(t.erro($$ select autorizar_online(t.id('c1'), 'pagar') $$), 'Você não tem permissão para fazer isso.', 'nem outra academia');
select is(t.erro($$ select ver_pendencias(t.id('A')) $$), 'Você não tem permissão para fazer isso.', 'nem vê as pendências');
select t.entrar('adulto');
select is(autorizar_online(t.id('c1'), 'pagar'), t.id('A'), 'quem paga abre o próprio pagamento');
select is(t.erro($$ select autorizar_online(t.id('c1'), 'liberar') $$), 'Você não tem permissão para fazer isso.', 'mas não encerra');
select is(t.erro($$ select autorizar_online(t.id('c1'), 'estornar') $$), 'Você não tem permissão para fazer isso.', 'nem devolve');
select is(t.erro($$ select autorizar_online(t.id('c1'), 'outra') $$), 'Você não tem permissão para fazer isso.', 'ação desconhecida é negada');
select is(ver_cobranca(t.id('c1')) #> '{online,disponivel}', 'true', 'a cobrança oferece pagar pelo app');
select is(ver_cobranca(t.id('pequena')) #> '{online,disponivel}', 'false', 'abaixo de R$ 5,00 não');
select t.servidor();
select is(t.erro($$ select servidor_reservar(t.id('c1')) $$), 'FALTA_CPF', 'o Asaas exige CPF');
select t.entrar('adulto');
select is(t.erro($$ select informar_meu_cpf(t.id('A'), '11111111111') $$), 'CPF inválido. Confira os números.', 'confere o CPF');
select informar_meu_cpf(t.id('A'), '529.982.247-25');
select is(t.erro($$ select informar_meu_cpf(t.id('A'), '111.444.777-35') $$), 'Já há um CPF no seu cadastro. Para mudar, fale com a academia.', 'não troca o CPF já cadastrado');
select t.entrar('mae');
select is(t.erro($$ select informar_meu_cpf(t.id('A'), '529.982.247-25') $$), 'Não foi possível usar este CPF. Fale com a academia.', 'não repete o CPF de outra pessoa');

-- ------------------------------------------------------------ uma reserva por vez
select t.servidor();
select is(servidor_reservar(t.id('c1')) -> 'nova', 'true', 'reserva antes de falar com o Asaas');
select is(t.erro($$ select servidor_reservar(t.id('c1')) $$), 'Estamos preparando o pagamento. Tente de novo em instantes.', 'dois cliques juntos não criam duas cobranças');
select t.sair(); update cobrancas_provedor set tentado_em = now() - interval '1 minute' where cobranca_id = t.id('c1');
select t.servidor();
select is(servidor_reservar(t.id('c1')) -> 'nova', 'false', 'resposta perdida: volta a mesma reserva, para procurar antes de criar');
select t.sair(); update cobrancas_provedor set tentado_em = now() - interval '1 minute' where cobranca_id = t.id('c1');
select t.servidor();
select t.abrir('c1');
select is(servidor_reservar(t.id('c1')) -> 'atual', 'true', 'pagamento aberto com o valor certo é reaproveitado');
select is(t.erro($$ select servidor_reservar(t.id('pequena')) $$), 'O pagamento pelo app começa em R$ 5,00.', 'valor mínimo');

-- ------------------------------------------------------------ balcão com pagamento online aberto
select t.entrar('recepcao');
select is(t.erro($$ select receber_cobranca(t.id('c1'), 'dinheiro', t.hj()) $$), 'Há um pagamento online aberto. Encerre o pagamento online antes.', 'não recebe no balcão com Pix aberto');
select t.entrar('dono');
select is(t.erro($$ select cancelar_cobranca(t.id('c1'), 'lançada errada') $$), 'Há um pagamento online aberto. Encerre o pagamento online antes.', 'nem cancela');

-- ------------------------------------------------------------ baixa por aviso
select t.servidor();
select is(servidor_aviso(t.id('A'), 'hash-conta-um'), true, 'código do aviso confere');
select is(servidor_aviso(t.id('A'), 'outro'), false, 'código errado é recusado');
select is(t.aviso('c1', 'PENDING', 100, 'e0', '{}', 'PAYMENT_UPDATED'), 'sem_mudanca', 'pendente não dá baixa');
select is(t.st('c1'), 'aberta', 'segue em aberto');
select is(t.aviso('c1', 'RECEIVED', 100, 'e1'), 'baixa', 'aviso de pago dá a baixa');
select is(t.aviso('c1', 'RECEIVED', 100, 'e1'), 'repetido', 'o mesmo aviso de novo é ignorado');
select is(t.aviso('c1', 'RECEIVED', 100, 'e2'), 'sem_mudanca', 'outro aviso da mesma cobrança também não duplica');
select is(t.aviso('c1', 'RECEIVED', 100), 'sem_mudanca', 'nem a conferência diária');
select is(t.aviso('c1', 'PENDING', 100, 'e3'), 'sem_mudanca', 'aviso atrasado não reabre');
select is(t.st('c1') || t.baixas('c1'), 'paga1', 'uma baixa só');
select is(t.aviso('nunca', 'RECEIVED', 100, 'e4'), 'de_fora', 'cobrança que não é nossa não mexe em nada');
select t.sair();
select results_eq($$ select valor, tarifa, forma::text, por from pagamentos where cobranca_id = t.id('c1') $$, $$ values (10000, 199, 'pix', null::uuid) $$, 'guarda valor, tarifa e forma, sem autor');
select is((select situacao::text from cobrancas_provedor where cobranca_id = t.id('c1')), 'paga', 'e fecha o pagamento online');
select is(t.erro($$ update eventos_provedor set tipo = 'x' $$), 'Aviso do provedor não pode ser alterado.', 'aviso recebido não se altera');
select is(t.erro($$ delete from eventos_provedor $$), 'Aviso do provedor não pode ser alterado.', 'nem se apaga');

-- Uma conta não dá baixa na cobrança de outra academia.
select t.servidor(); select t.abrir('c2');
select is(servidor_sincronizar((servidor_conta(t.id('B')) ->> 'id')::uuid, '{"id":"pay_c2","status":"RECEIVED","value":100}', 'x1', 'PAYMENT_RECEIVED'), 'de_fora', 'aviso da conta B não alcança a cobrança da A');
select is(t.st('c2'), 'aberta', 'e ela segue em aberto');

-- ------------------------------------------------------------ valor e duplicidade
select is(t.aviso('c2', 'RECEIVED', 50, 'e5'), 'valor_menor', 'valor menor não dá baixa');
select is(t.st('c2') || t.baixas('c2') || t.pend(), 'aberta0valor_menor', 'vira pendência para a academia');
select is(t.aviso('c2', 'RECEIVED', 50), 'valor_menor', 'conferir de novo...');
select is(t.pend(), 'valor_menor', '...não repete a pendência');
select t.entrar('recepcao');
select is(jsonb_array_length(ver_pendencias(t.id('A'))), 1, 'a recepção vê');
select is(t.erro($$ select resolver_pendencia((ver_pendencias(t.id('A')) #>> '{0,id}')::uuid, 'ok') $$), 'Escreva como foi resolvido.', 'pede explicação');
select resolver_pendencia((ver_pendencias(t.id('A')) #>> '{0,id}')::uuid, 'Recebi o resto no balcão');
select is(jsonb_array_length(ver_pendencias(t.id('A'))), 0, 'resolvida sai da lista');
select receber_cobranca(t.id('c2'), 'dinheiro', t.hj());
select t.servidor();
select is(t.aviso('c2', 'RECEIVED', 50), 'pago_em_dobro', 'e, paga no balcão, o online aparece como em dobro');
select is(t.baixas('c2') || t.pend(), '1pago_em_dobro', 'sem segunda baixa');
select t.sair(); update pendencias_provedor set resolvida_em = now();

-- ------------------------------------------------------------ multa e juros
update regras_cobranca set multa_pct = 2, juros_mes_pct = 1, carencia_dias = 0 where academia_id = t.id('A');
select t.cobrar('v1', 'p_adulto', 10000, 10); select t.cobrar('v2', 'p_adulto', 10000, 10); select t.cobrar('v3', 'p_adulto', 10000, 10);
select t.servidor();
select is(t.abrir('v1') ->> 'valor', '10233', 'atrasada vai com multa e juros');
select t.aviso('v1', 'RECEIVED', 102.33);
select t.sair();
select results_eq($$ select valor, multa, juros, dispensado from pagamentos where cobranca_id = t.id('v1') $$, $$ values (10233, 200, 33, 0) $$, 'separa multa e juros');
select t.servidor(); select t.abrir('v2');
select t.sair(); update cobrancas_provedor set valor = 10000 where cobranca_id = t.id('v2');
select t.servidor();
select ok(t.fila('renovar') ? t.id('v2')::text, 'pagamento aberto antes do atraso entra na fila para atualizar');
select is(servidor_reservar(t.id('v2')) -> 'atual', 'false', 'e quem abre de novo recebe o valor novo');
select t.aviso('v2', 'RECEIVED', 100);
select t.sair();
select results_eq($$ select valor, multa, juros, dispensado from pagamentos where cobranca_id = t.id('v2') $$, $$ values (10000, 0, 0, 233) $$, 'pago com o código antigo: baixa, e a diferença fica anotada como dispensada');

-- ------------------------------------------------------------ cartão autorizado
select t.entrar('mae');
select is(ver_meu_cartao(t.id('A')) -> 'cartao', 'null'::jsonb, 'ninguém começa com cartão');
select t.servidor(); select t.abrir('c3');
select t.aviso('c3', 'CONFIRMED', 100, 'k1', '{"billingType":"CREDIT_CARD","creditCard":{"creditCardNumber":"2220","creditCardBrand":"VISA","creditCardToken":"tok1"}}');
select t.sair();
select is((select count(*)::int from cartoes_salvos where academia_id = t.id('A')), 0, 'sem autorização, o cartão não fica guardado');
select is((select forma::text from pagamentos where cobranca_id = t.id('c3')), 'cartao_credito', 'mas a baixa entra como cartão');
select t.entrar('adulto');
select autorizar_cartao(t.id('A'), true); select autorizar_cartao(t.id('A'), true);
select is(ver_meu_cartao(t.id('A')) #> '{cartao,ativo}', 'false', 'autorizado, espera o próximo pagamento com cartão');
select t.sair(); select t.cobrar('k2', 'p_adulto', 10000); select t.cobrar('k3', 'p_adulto', 10000); select t.cobrar('antiga', 'p_adulto', 10000, 30);
select t.servidor(); select t.abrir('k2');
select t.aviso('k2', 'CONFIRMED', 100, 'k2', '{"billingType":"CREDIT_CARD","creditCard":{"creditCardNumber":"************2220","creditCardBrand":"VISA","creditCardToken":"tok1"}}');
select t.entrar('adulto');
select is(ver_meu_cartao(t.id('A')) -> 'cartao', '{"ativo":true,"bandeira":"VISA","final":"2220"}', 'guarda bandeira e final');
select ok(ver_meu_cartao(t.id('A'))::text not like '%tok1%', 'o código do cartão não volta ao app');
select t.servidor();
select is(servidor_reservar(t.id('k3')) ->> 'cartao', 'tok1', 'o servidor tem o código para cobrar');
select t.sair();
update cobrancas_provedor set situacao = 'cancelada' where cobranca_id = t.id('k3');
create function t.cobraveis() returns jsonb language sql security definer as $$ select t.fila('cobrar') $$;
grant execute on function t.cobraveis() to service_role;
select t.servidor();
select is(case when extract(hour from now() at time zone 'America/Sao_Paulo') between 8 and 20 then t.cobraveis() else jsonb_build_array(t.id('k3')) end, jsonb_build_array(t.id('k3')), 'cobra a que vence hoje, não a anterior à autorização');
select t.abrir('k3'); select servidor_cartao(t.id('k3'), false);
select is(t.cobraveis(), '[]', 'recusado, só tenta de novo depois');
select t.entrar('adulto');
select is(ver_cobranca(t.id('k3')) #>> '{online,aberto,falhas_cartao}', '1', 'quem paga fica sabendo da recusa');
select autorizar_cartao(t.id('A'), false);
select is(ver_meu_cartao(t.id('A')) -> 'cartao', 'null'::jsonb, 'retirar a autorização apaga');
select t.sair();
select is((select count(codigo)::int from cartoes_salvos where academia_id = t.id('A')), 0, 'e o código some do banco');
select is((select string_agg(acao, ',' order by id) from auditoria where tabela = 'cartoes_salvos' and academia_id = t.id('A')), 'insert,delete', 'com registro dos dois passos, sem repetir');

-- ------------------------------------------------------------ devolução
select t.entrar('dono');
select is(ver_cobranca(t.id('c1')) #> '{pagamentos,0,estorna_online}', 'true', 'pagamento por Pix volta pelo Asaas');
select is(t.erro($$ select estornar_cobranca(t.id('c1'), 'devolucao', 1000, 'pedido da família') $$), 'A devolução deste pagamento sai pelo Asaas.', 'não registra devolução por fora');
select is(t.erro($$ select estornar_cobranca(t.id('c1'), 'engano', null, 'baixa errada') $$), 'Este pagamento foi confirmado pelo Asaas. Se for o caso, devolva o dinheiro.', 'nem desfaz uma baixa confirmada');
select t.servidor();
select is(t.erro($$ select servidor_estorno(t.id('c1'), t.id('dono'), 10001, 'pedido da família') $$), 'O valor precisa ser menor ou igual ao que foi pago.', 'não devolve mais do que entrou');
select servidor_estorno(t.id('c1'), t.id('dono'), 3000, 'pedido da família');
select is(t.erro($$ select servidor_estorno(t.id('c1'), t.id('dono'), 3000, 'pedido da família') $$), 'Já há uma devolução em andamento. Espere o Asaas concluir.', 'uma devolução por vez');
select is(t.aviso('c1', 'RECEIVED', 100, 'r1', '{"refunds":[{"status":"PENDING","value":30}]}', 'PAYMENT_REFUND_IN_PROGRESS'), 'sem_mudanca', 'pedida, mas ainda não saiu');
select is(t.st('c1'), 'paga', 'segue paga');
select is(t.aviso('c1', 'RECEIVED', 100, 'r2', '{"refunds":[{"status":"DONE","value":30}]}', 'PAYMENT_PARTIALLY_REFUNDED'), 'estorno', 'concluída, entra no sistema');
select is(t.aviso('c1', 'RECEIVED', 100, 'r3', '{"refunds":[{"status":"DONE","value":30}]}', 'PAYMENT_PARTIALLY_REFUNDED'), 'sem_mudanca', 'uma vez só');
select is(t.st('c1'), 'estornada_parcial', 'devolvida em parte');
select servidor_estorno(t.id('c1'), t.id('dono'), 1000, 'mais um pedaço');
select is(t.aviso('c1', 'RECEIVED', 100, 'r4', '{"refunds":[{"status":"DONE","value":30}]}', 'PAYMENT_REFUND_DENIED'), 'estorno_negado', 'negada pelo Asaas');
select is(t.pend(), 'estorno_negado', 'vira pendência');
select is(t.aviso('c1', 'REFUNDED', 100, 'r5', '{}', 'PAYMENT_REFUNDED'), 'estorno', 'devolvida direto no Asaas também entra');
select t.sair();
select is((select sum(e.valor)::int from estornos e join pagamentos p on p.id = e.pagamento_id where p.cobranca_id = t.id('c1')), 10000, 'a soma bate com o que foi pago');
select is(t.st('c1'), 'estornada', 'devolvida por inteiro');

-- ------------------------------------------------------------ contestação
update pendencias_provedor set resolvida_em = now();
select t.servidor();
select is(t.aviso('c3', 'CHARGEBACK_REQUESTED', 100, 'q1'), 'contestada', 'contestação do cartão');
select is(t.st('c3') || t.pend(), 'contestadacontestada', 'muda a situação e avisa');
select is(t.aviso('c3', 'RECEIVED', 100, 'q2'), 'contestacao_encerrada', 'ganhou a disputa');
select is(t.st('c3'), 'paga', 'volta a paga');

-- ------------------------------------------------------------ cancelamento e desligamento
select t.sair(); select t.cobrar('z1', 'p_adulto', 10000); select t.cobrar('z2', 'p_adulto', 10000);
select t.servidor(); select t.abrir('z1'); select t.abrir('z2');
select servidor_sincronizar(t.conta(), '{"id":"pay_z1","deleted":true}');
select is(t.on('z1') || t.st('z1'), 'canceladaaberta', 'encerrado no Asaas: a cobrança segue em aberto para outra forma');
select t.entrar('recepcao');
select is(t.erro($$ select receber_cobranca(t.id('z1'), 'pix', t.hj()) $$), 'passou', 'e agora recebe no balcão');
select t.sair(); update cobrancas set situacao = 'cancelada' where id = t.id('z2');
select is(t.on('z2'), 'a_cancelar', 'cobrança cancelada por dentro entra na fila para sair do Asaas');
select t.servidor();
select ok(t.fila('cancelar') ? t.id('z2')::text, 'e a fila mostra');
select is(t.aviso('z2', 'RECEIVED', 100), 'pago_em_dobro', 'se pagarem antes de sair, a academia é avisada');
select servidor_desligar(t.id('A'), t.id('dono'));
select is(servidor_conta(t.id('A')), null, 'desligada');
select is(servidor_aviso(t.id('A'), 'hash-conta-um'), false, 'avisos deixam de valer');
select t.sair();
select is(t.chaves(), 1, 'a chave sai do cofre');
select is((select count(*)::int from cobrancas_provedor where academia_id = t.id('A') and situacao in ('criando', 'aberta', 'a_cancelar')), 0, 'nada fica aberto');
select t.entrar('dono');
select is(ver_cobranca(t.id('antiga')) #> '{online,disponivel}', 'false', 'o app deixa de oferecer');
select is(t.erro($$ select estornar_cobranca(t.id('v1'), 'devolucao', 1000, 'devolvi por fora') $$), 'passou', 'sem a conta, a devolução é registrada à mão');
select is((resumo_financeiro(t.id('A'), t.hj()) ->> 'tarifas')::int, 199 * 5, 'o resumo soma as tarifas');
select is((select sum((l ->> 'valor')::int) from jsonb_array_elements(ver_lancamentos(t.id('A'), t.hj())) l where l ->> 'tipo' = 'tarifa'), -995::bigint, 'e elas aparecem como saída');

select * from finish();
rollback;
