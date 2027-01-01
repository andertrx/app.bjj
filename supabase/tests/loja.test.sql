-- Loja: produtos, estoque, pedido da família, balcão, troca, cancelamento, devolução e prazo. Roda numa transação e desfaz tudo.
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

create function t.v(tam text, c text default 'Branco') returns uuid language sql stable security definer as $$ select id from public.produto_variacoes where academia_id = t.id('A') and tamanho = tam and cor = c $$;
create function t.livre(tam text, c text default 'Branco') returns int language sql stable security definer as $$ select privado.saldo(t.v(tam, c)) $$;
create function t.item(tam text, q int default 1) returns jsonb language sql stable as $$ select jsonb_build_array(jsonb_build_object('variacao', t.v(tam), 'quantidade', q)) $$;
create function t.ped(n int) returns uuid language sql stable security definer as $$ select id from public.pedidos where academia_id = t.id('A') and numero = n $$;
create function t.sitp(n int) returns text language sql stable security definer as $$ select d.situacao || '/' || c.situacao from public.pedidos d join public.cobrancas c on c.id = d.cobranca_id where d.academia_id = t.id('A') and d.numero = n $$;
create function t.cobp(n int) returns uuid language sql stable security definer as $$ select cobranca_id from public.pedidos where academia_id = t.id('A') and numero = n $$;
create function t.avisos(quem text) returns text language sql stable security definer as $$ select coalesce(string_agg(titulo, ',' order by id), '') from public.avisos where conta_id = t.id(quem) and tipo = 'pedido' $$;
grant execute on all functions in schema t to authenticated, anon;

-- ------------------------------------------------------------ produtos e estoque
select t.entrar('recepcao');
select throws_ok($$ select salvar_produto(t.id('A'), null, '{"nome":"X","categoria":"kimono","preco":1000}') $$, '42501', null, 'recepção não cadastra produto sem o dono liberar');
select t.entrar('prof');
select throws_ok($$ select listar_produtos(t.id('A')) $$, '42501', null, 'professor não vê a loja da equipe');
select t.entrar('gestor');
select is(t.erro($$ select salvar_produto(t.id('A'), null, '{"nome":"Kimono","categoria":"kimono","preco":0}') $$), 'Informe um preço a partir de R$ 1,00.', 'preço zero é recusado');
insert into t.v (n, id) values ('kim', salvar_produto(t.id('A'), null, '{"nome":"Kimono","categoria":"kimono","preco":30000,"avisar_em":1}'));
select is(criar_variacoes(t.id('kim'), '{A1, A2 ,A2,M0}', '{Branco,Azul}'), 6, 'cruza tamanhos e cores sem repetir');
select is(criar_variacoes(t.id('kim'), '{a1,A3}', '{branco}'), 1, 'só cria o que falta, sem ligar para maiúsculas');
select salvar_variacao(t.v('M0'), 'K-M0', 25000, true);
select dar_entrada(t.id('kim'), jsonb_build_array(jsonb_build_object('id', t.v('A1'), 'quantidade', 2), jsonb_build_object('id', t.v('A2'), 'quantidade', 1), jsonb_build_object('id', t.v('M0'), 'quantidade', 5)));
select is(array[t.livre('A1'), t.livre('A2'), t.livre('A3')], '{2,1,0}', 'a entrada soma no estoque');
select is(t.erro($$ select dar_entrada(t.id('kim'), '[]') $$), 'Informe quantas peças chegaram.', 'entrada vazia é recusada');
select is(t.erro($$ select ajustar_estoque(t.v('A1'), 'perda', 3, 'rasgou') $$), 'Só há 2 no estoque, sem contar as separadas.', 'não perde mais do que tem');
select throws_ok($$ select gravar_foto_produto(t.id('kim'), gen_random_uuid() || '/x.png') $$, 'P0001', null, 'foto de outra pasta é recusada');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('produtos', t.id('A') || '/k.png') $$, 'gestor envia foto de produto');
select lives_ok($$ select gravar_foto_produto(t.id('kim'), t.id('A') || '/k.png') $$, 'e a foto vale');
select t.entrar('recepcao');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('produtos', t.id('A') || '/r.png') $$, '42501', null, 'recepção não envia foto de produto');

-- ------------------------------------------------------------ compra pelo app
insert into t.v (n, id) select 'k' || g, gen_random_uuid() from generate_series(1, 30) g;
select t.entrar('mae');
select is(ver_loja(t.id('A')) ->> 'produtos', '[]', 'loja fechada não mostra produtos');
select is(t.erro($$ select comprar(t.id('p_caio'), t.item('M0'), 25000, t.id('k1')) $$), 'A loja está fechada no app. Fale com a recepção.', 'nem vende');
select t.entrar('gestor');
select salvar_loja(t.id('A'), true, 2, 'Retire na recepção.');
select t.entrar('mae');
select is((select count(*)::int from jsonb_array_elements(ver_loja(t.id('A')) -> 'produtos' -> 0 -> 'variacoes')), 7, 'loja aberta mostra as variações');
select is((select string_agg(x ->> 'nome', ',') from jsonb_array_elements(ver_loja(t.id('A')) -> 'para') x), 'bia,caio', 'a mãe compra para os filhos');
select throws_ok($$ select comprar(t.id('p_ana'), t.item('A1'), 30000, t.id('k1')) $$, '42501', null, 'não compra em nome de outra família');
select is(t.erro($$ select comprar(t.id('p_caio'), t.item('M0'), 24000, t.id('k1')) $$), 'O preço mudou. Confira o novo valor.', 'o preço vem do servidor');
select is(t.erro($$ select comprar(t.id('p_caio'), t.item('A3'), 30000, t.id('k1')) $$), 'Kimono (A3, Branco) acabou.', 'sem estoque não vende');
select is(t.erro($$ select comprar(t.id('p_caio'), t.item('A1', 3), 90000, t.id('k1')) $$), 'Kimono (A1, Branco): só restam 2.', 'nem acima do que tem');
select is(t.erro($$ select comprar(t.id('p_caio'), t.item('M0', -1), -25000, t.id('k1')) $$), 'Escolha ao menos um produto.', 'quantidade negativa é recusada');
select lives_ok($$ select comprar(t.id('p_caio'), t.item('M0', 2), 50000, t.id('k1')) $$, 'a mãe compra');
select is(comprar(t.id('p_caio'), t.item('M0', 2), 50000, t.id('k1')), t.ped(1), 'o mesmo envio repetido não vira outro pedido');
select is(t.livre('M0'), 3, 'as peças ficam guardadas');
select is((select vencimento from jsonb_to_record(ver_cobranca(t.cobp(1))) x(vencimento date)), t.hj() + 2, 'vence no prazo da loja');
select is(ver_cobranca(t.cobp(1)) -> 'pedido' ->> 'numero', '1', 'a cobrança leva ao pedido');
select is((meus_pedidos(t.id('A')) -> 0 ->> 'total')::int, 50000, 'aparece nos pedidos dela');
select t.entrar('adulto');
select throws_ok($$ select ver_pedido_loja(t.ped(1)) $$, '42501', null, 'outro aluno não vê o pedido');
select throws_ok($$ select cancelar_pedido(t.ped(1)) $$, '42501', null, 'nem cancela');
select is(meus_pedidos(t.id('A')), '[]', 'nem recebe na lista');
select throws_ok($$ select listar_pedidos_loja(t.id('A')) $$, '42501', null, 'aluno não vê os pedidos da academia');
select throws_ok($$ select vender(t.id('p_ana'), t.id('p_ana'), t.item('A1'), 30000, t.hj(), true, t.id('k9')) $$, '42501', null, 'aluno não registra venda');
select lives_ok($$ select comprar(t.id('p_ana'), t.item('A2'), 30000, t.id('k2')) $$, 'a adulta leva o último A2');
select is(t.erro($$ select comprar(t.id('p_ana'), t.item('A2'), 30000, t.id('k3')) $$), 'Kimono (A2, Branco) acabou.', 'e não há segundo');

-- ------------------------------------------------------------ separar, trocar e entregar
select t.entrar('recepcao');
select is(listar_pedidos_loja(t.id('A')) -> 'contagem' ->> 'novo', '2', 'a recepção vê os pedidos novos');
select t.entrar('dono');
select receber_cobranca(t.cobp(1), 'pix', t.hj());
select t.entrar('recepcao');
select is((listar_pedidos_loja(t.id('A')) ->> 'separar')::int, 1, 'o pago entra na fila de separar');
select is(listar_pedidos_loja(t.id('A')) -> 'pedidos' -> 0 ->> 'numero', '1', 'e vem primeiro');
select mudar_pedido(t.ped(1), 'pronto');
select is(t.avisos('mae'), 'Pedido pronto para retirar', 'a mãe é avisada');
select is(t.erro($$ select cancelar_pedido(t.ped(1), 'desistiu da compra') $$), 'Este pedido já foi pago. Devolva o pagamento, e o pedido se cancela junto.', 'pago não se cancela sem devolver');
select is(t.erro($$ select trocar_item((ver_pedido_loja(t.ped(1)) -> 'itens' -> 0 ->> 'id')::uuid, t.v('A1'), 1) $$), 'Escolha outro tamanho ou cor do mesmo preço.', 'troca com preço diferente é recusada');
select mudar_pedido(t.ped(2), 'entregue');
select is(t.sitp(2), 'entregue/aberta', 'dá para entregar antes de receber');
select trocar_item((ver_pedido_loja(t.ped(2)) -> 'itens' -> 0 ->> 'id')::uuid, t.v('A1'), 1);
select is(array[t.livre('A1'), t.livre('A2')], '{1,1}', 'a troca devolve um tamanho e baixa o outro');
select is(ver_pedido_loja(t.ped(2)) -> 'itens' -> 0 ->> 'tamanho', 'A1', 'o pedido mostra o novo tamanho');
select is(t.erro($$ select mudar_pedido(t.ped(2), 'pronto') $$), 'Este pedido já mudou. Atualize a tela.', 'entregue não volta');
select is(t.erro($$ select devolver_pedido(t.ped(2), true) $$), 'Antes, devolva o pagamento. Se ainda não foi pago, cancele a cobrança.', 'devolução espera o dinheiro');
select t.entrar('gestor');
select cancelar_cobranca(t.cobp(2), 'devolveu a peça');
select is(t.sitp(2), 'entregue/cancelada', 'cancelar a cobrança não mexe no que já foi entregue');
select devolver_pedido(t.ped(2), true);
select is(array[t.livre('A1'), (t.sitp(2) = 'devolvido/cancelada')::int], '{2,1}', 'a peça devolvida volta ao estoque');
select is(t.erro($$ select devolver_pedido(t.ped(2), true) $$), 'Só dá para devolver um pedido entregue.', 'uma vez só');

-- ------------------------------------------------------------ estorno, cancelamento e prazo
select t.entrar('dono');
select estornar_cobranca(t.cobp(1), 'devolucao', 10000, 'desconto depois');
select is(t.sitp(1), 'pronto/estornada_parcial', 'devolução de parte mantém o pedido');
select estornar_cobranca(t.cobp(1), 'devolucao', 40000, 'desistiu da compra');
select is(t.sitp(1) || t.livre('M0'), 'cancelado/estornada5', 'devolver tudo cancela o pedido e devolve as peças');
select ok(t.avisos('mae') like '%Pedido cancelado', 'e a mãe é avisada');
select t.entrar('mae');
select comprar(t.id('p_bia'), t.item('M0'), 25000, t.id('k4')), comprar(t.id('p_bia'), t.item('M0'), 25000, t.id('k5')), comprar(t.id('p_caio'), t.item('M0'), 25000, t.id('k6'));
select is(t.erro($$ select comprar(t.id('p_bia'), t.item('M0'), 25000, t.id('k7')) $$), 'Você tem 3 pedidos esperando pagamento. Pague ou cancele um deles antes.', 'não segura o estoque sem pagar');
select cancelar_pedido(t.ped(3));
select is(t.sitp(3) || t.livre('M0'), 'cancelado/cancelada3', 'quem comprou cancela antes de pagar');
select is((select count(*)::int from jsonb_array_elements(ver_avisos(t.id('A')) -> 'avisos') a where a ->> 'tipo' = 'pedido'), 1, 'sem receber aviso do que a própria pessoa fez');
select t.sair();
update cobrancas set vencimento = t.hj() - 3 where id = t.cobp(4);
update cobrancas set vencimento = t.hj() - 4 where id = t.cobp(5);
select is(privado.vencer_pedidos(), 1, 'só vence depois dos três dias de folga');
select is(t.sitp(4) || ' ' || t.sitp(5) || ' ' || t.livre('M0'), 'novo/aberta cancelado/cancelada 4', 'e as peças voltam');
select is(privado.vencer_pedidos(), 0, 'rodar de novo não muda nada');

-- ------------------------------------------------------------ balcão, contagem e bloqueio
select t.entrar('recepcao');
select is((select string_agg(x ->> 'nome', ',') from jsonb_array_elements(buscar_comprador(t.id('A'), 'AN')) x), 'ana', 'acha quem vai comprar');
select is((select string_agg(x ->> 'nome', ',' order by x ->> 'nome') from jsonb_array_elements(pagadores_da_venda(t.id('p_caio'))) x), 'mae,pai', 'criança não aparece como quem paga');
select is(t.erro($$ select vender(t.id('p_caio'), t.id('p_caio'), t.item('M0'), 25000, t.hj(), true, t.id('k10')) $$), 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.', 'nem pode pagar');
select vender(t.id('p_davi'), t.id('p_davi'), t.item('A1'), 30000, t.hj(), true, t.id('k11'));
select is(t.sitp(6) || t.livre('A1'), 'entregue/aberta1', 'venda no balcão já sai entregue');
select t.entrar('gestor');
select is(t.erro($$ select ajustar_estoque(t.v('M0'), 'contagem', 0, '') $$), 'Peças separadas para pedidos: 1. A contagem precisa incluir todas. Se não existem, cancele o pedido antes.', 'contagem considera o que já tem dono');
select ajustar_estoque(t.v('M0'), 'contagem', 4, 'contagem do mês');
select is(t.livre('M0'), 3, 'quatro na prateleira, uma separada: três livres');
select ajustar_estoque(t.v('M0'), 'perda', 1, 'manchou');
select is(t.livre('M0'), 2, 'a perda sai do estoque');
select is(ver_movimentos(t.id('kim')) -> 0 ->> 'motivo', 'manchou', 'e fica explicada');
select salvar_regras_cobranca(t.id('A'), t.regra('{"bloqueia":true,"bloqueio_dias":5}'));
select t.sair();
update cobrancas set vencimento = t.hj() - 30 where id = t.cobp(6);
select is(privado.bloqueado(t.id('p_davi')), false, 'dívida da loja não impede de treinar');
select t.vencida('p_davi', 'p_davi', 30, 1000);
select is(privado.bloqueado(t.id('p_davi')), true, 'a mensalidade continua valendo');
select throws_ok($$ update estoque_movimentos set quantidade = 99 $$, '42501', null, 'movimentação não se altera');
select is((select count(*)::int from produto_variacoes v where privado.saldo(v.id) < 0), 0, 'nenhum estoque fica negativo');
select is((select sum(m.quantidade)::int from estoque_movimentos m join pedidos d on d.id = m.pedido_id where d.situacao in ('cancelado', 'devolvido')), 0, 'pedido encerrado devolve exatamente o que tirou');
select t.entrar('mae');
select is(jsonb_array_length(exportar_meus_dados() -> 'pedidos_da_loja'), 4, 'os pedidos entram na cópia dos dados');
select t.entrar('gestor');
select salvar_produto(t.id('A'), t.id('kim'), '{"nome":"Kimono","categoria":"kimono","preco":31000,"ativo":false}');
select t.entrar('mae');
select is(t.erro($$ select comprar(t.id('p_caio'), t.item('M0'), 25000, t.id('k12')) $$), 'Um dos produtos saiu da loja. Atualize e escolha de novo.', 'produto desligado não vende');
select t.sair();
select * from finish();
rollback;
