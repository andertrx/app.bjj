-- Academia de demonstração, com pessoas inventadas. Serve para as capturas das lojas e para os revisores da Apple e do Google.
-- As três contas precisam existir e ter aceitado os termos. Antes de rodar, na mesma sessão:
--   select set_config('demo.dona', 'e-mail', false), set_config('demo.professor', 'e-mail', false), set_config('demo.familia', 'e-mail', false);
-- Pode ser o mesmo e-mail nas três: aí a conta é dona, professora e mãe de dois alunos.
-- Fica marcada como demonstração: não manda e-mail nem notificação e só aceita o ambiente de teste do Asaas.
begin;
select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) from public.contas where email = current_setting('demo.dona');
select set_config('demo.ac', public.criar_academia('Academia Demonstração', 'São Paulo', '#22b196', 'Unidade Centro')::text, false);
-- Carga direta: os gatilhos ficam desligados só até o fim desta transação.
set local session_replication_role = replica;
do $$
declare
  ac uuid := current_setting('demo.ac');
  un uuid := (select id from public.unidades where academia_id = ac);
  mo uuid := (select id from public.modalidades where academia_id = ac);
  prof uuid;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  mae uuid := gen_random_uuid();
  ev uuid := gen_random_uuid();
begin
  update public.academias set demonstracao = true where id = ac;
  update public.trilhas set conferida_em = now() where academia_id = ac;
  -- Os gatilhos estão desligados: conta que não existe precisa parar aqui, senão sobram ligações soltas.
  if (select count(*) from unnest(array['demo.professor', 'demo.familia']) c where not exists (select 1 from public.contas where email = current_setting(c))) > 0 then raise exception 'Uma das contas não existe'; end if;
  insert into public.vinculos (academia_id, conta_id) select ac, id from public.contas where email in (current_setting('demo.professor'), current_setting('demo.familia')) on conflict (academia_id, conta_id) do nothing;
  select v.id into strict prof from public.vinculos v join public.contas c on c.id = v.conta_id where v.academia_id = ac and c.email = current_setting('demo.professor');
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) values (ac, prof, 'professor');
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) select ac, v.id, 'responsavel' from public.vinculos v join public.contas c on c.id = v.conta_id where v.academia_id = ac and c.email = current_setting('demo.familia');
  update public.unidades set endereco = 'Rua Exemplo, 100, Centro' where id = un;

  create temp table tu on commit drop as select gen_random_uuid() id, * from (values
    ('Infantil', 20, 4, 12, '{1,3,5}'::int[], time '17:30', 50), ('Iniciantes', 30, 13, null, '{1,3,5}', time '19:00', 60),
    ('Avançado', 30, 16, null, '{2,4,6}', time '19:30', 90), ('Manhã', 25, 13, null, '{1,2,3,4,5,6}', time '07:00', 60)) v(nome, vagas, de, ate, dias, hora, duracao);
  insert into public.turmas (id, academia_id, unidade_id, modalidade_id, nome, vagas, idade_min, idade_max) select id, ac, un, mo, nome, vagas, de, ate from tu;
  insert into public.turma_horarios (academia_id, turma_id, dia, hora, duracao) select ac, id, d, hora, duracao from tu, unnest(dias) d;
  insert into public.turma_professores (academia_id, turma_id, vinculo_id) select ac, id, prof from tu;

  -- nome, idade, turma, faixa, graus, meses de casa
  create temp table al on commit drop as select gen_random_uuid() id, row_number() over () n, * from (values
    ('Lucas Andrade', 9, 'Infantil', 'cinza', 2, 5), ('Sofia Andrade', 7, 'Infantil', 'cinza e branca', 1, 4), ('Theo Barreto', 8, 'Infantil', 'branca', 3, 7), ('Helena Prado', 10, 'Infantil', 'amarela', 1, 4),
    ('Davi Nogueira', 11, 'Infantil', 'amarela e branca', 2, 6), ('Alice Farias', 6, 'Infantil', 'branca', 1, 3), ('Miguel Tavares', 12, 'Infantil', 'laranja', 0, 2),
    ('Bruna Siqueira', 24, 'Iniciantes', 'branca', 2, 7), ('Caio Menezes', 31, 'Iniciantes', 'branca', 3, 10), ('Diego Pacheco', 28, 'Iniciantes', 'branca', 1, 3), ('Elisa Moura', 35, 'Iniciantes', 'branca', 4, 14),
    ('Fábio Queiroz', 42, 'Iniciantes', 'branca', 0, 1), ('Gabriela Lins', 22, 'Iniciantes', 'branca', 2, 6), ('Hugo Amaral', 19, 'Iniciantes', 'branca', 1, 4),
    ('Isabela Rocha', 27, 'Avançado', 'azul', 3, 20), ('João Vidal', 33, 'Avançado', 'roxa', 1, 14), ('Karina Dutra', 29, 'Avançado', 'azul', 4, 26), ('Leandro Pires', 38, 'Avançado', 'marrom', 2, 16),
    ('Marina Couto', 26, 'Avançado', 'azul', 1, 9), ('Nelson Braga', 45, 'Avançado', 'preta', 1, 40), ('Olívia Serra', 30, 'Avançado', 'roxa', 3, 22),
    ('Paulo Vieira', 50, 'Manhã', 'azul', 2, 15), ('Renata Sales', 41, 'Manhã', 'roxa', 0, 5), ('Sérgio Lobo', 36, 'Manhã', 'branca', 3, 9), ('Tainá Freitas', 23, 'Manhã', 'azul', 0, 4)
  ) v(nome, idade, turma, faixa, grau, meses);
  insert into public.pessoas (id, academia_id, nome, nascimento) select id, ac, nome, (hoje - make_interval(years => idade, days => n::int * 9))::date from al;
  insert into public.pessoas (id, academia_id, nome, nascimento, conta_id) select mae, ac, 'Paula Andrade', hoje - interval '38 years', id from public.contas where email = current_setting('demo.familia');
  insert into public.pessoa_privado (pessoa_id, academia_id, telefone) select id, ac, '1190000' || lpad(n::text, 4, '0') from al union all select mae, ac, '11900000099';
  insert into public.alunos (id, academia_id, unidade_id, matricula, inicio) select id, ac, un, n, (hoje - make_interval(months => meses + 2))::date from al;
  insert into public.responsabilidades (academia_id, aluno_id, responsavel_id, parentesco, financeiro) select ac, id, mae, 'Mãe', true from al where nome like '% Andrade';
  insert into public.turma_alunos (academia_id, turma_id, aluno_id, situacao, desde) select ac, tu.id, al.id, 'inscrito', hoje - 200 from al join tu on tu.nome = al.turma;
  insert into public.graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data, codigo)
    select ac, al.id, ni.id, al.grau, 'inicial', hoje - 5 - (al.n * 17 % 75)::int, -- uns perto do próximo grau, outros longe
      'demo-' || al.id
    from al join public.trilhas t on t.academia_id = ac and t.nome = case when al.turma = 'Infantil' then 'Infantil' else 'Adulto' end join public.niveis ni on ni.trilha_id = t.id and ni.nome = al.faixa;

  insert into public.interessados (academia_id, nome, telefone, origem, observacao, experimental_em, experimental_hora, veio, criado_em) values
    (ac, 'Vitor Campos', '11900000201', 'instagram', 'Quer treinar à noite', hoje, '19:00', null, now() - interval '3 days'), (ac, 'Wanda Reis', '11900000202', 'indicacao', null, null, null, null, now() - interval '1 day'),
    (ac, 'Yuri Falcão', '11900000203', 'google', null, hoje - 2, '19:30', true, now() - interval '9 days'), (ac, 'Zilda Porto', '11900000204', 'passou', 'Aula para o filho de 8 anos', hoje + 3, '17:30', null, now() - interval '2 days');

  insert into public.aulas (academia_id, turma_id, data, hora, duracao, chamada_encerrada_em)
    select ac, tu.id, d::date, hora, duracao, case when d < hoje then (d::date + time '22:00') at time zone 'America/Sao_Paulo' end from tu, generate_series(hoje - 180, hoje + 28, interval '1 day') d where extract(dow from d) = any (dias);
  -- Quem tem experimental marcada entra na primeira aula daquele dia, se houver.
  update public.interessados i set turma_id = a.turma_id, experimental_hora = a.hora from (select distinct on (data) data, turma_id, hora from public.aulas where academia_id = ac order by data, hora, turma_id) a
    where i.academia_id = ac and i.veio is null and a.data = i.experimental_em;
  insert into public.presencas (academia_id, aula_id, aluno_id, situacao, origem, checkin_em)
    select ac, a.id, al.id, 'confirmada', 'chamada', (a.data + a.hora) at time zone 'America/Sao_Paulo' from public.aulas a join tu on tu.id = a.turma_id join al on al.turma = tu.nome
    where a.academia_id = ac and a.data < hoje and a.data >= hoje - make_interval(months => al.meses) and abs(hashtext(a.data::text || al.nome)) % 100 < 84
      and not (al.nome in ('Hugo Amaral', 'Sérgio Lobo') and a.data > hoje - 18); -- dois sumidos, para a tela de faltas

  with pl as (insert into public.planos (academia_id, nome, valor) values (ac, 'Livre', 22000), (ac, 'Infantil', 18000) returning id, nome, valor)
    insert into public.contratos (academia_id, aluno_id, plano_id, pagador_id, valor, meses, dia, inicio, proximo)
    select ac, al.id, pl.id, case when al.nome like '% Andrade' then mae else al.id end, pl.valor, 1, 10, hoje - 180, (date_trunc('month', hoje) + interval '1 month 9 days')::date from al join pl on pl.nome = case when al.turma = 'Infantil' then 'Infantil' else 'Livre' end;
  create temp table co on commit drop as select gen_random_uuid() id, c.aluno_id, c.pagador_id, c.valor, c.id contrato, (date_trunc('month', hoje) - make_interval(months => m) + interval '9 days')::date vence, row_number() over (order by m desc, c.aluno_id) num, m, al.n
    from public.contratos c join al on al.id = c.aluno_id, generate_series(0, 5) m where c.academia_id = ac;
  alter table co add paga boolean;
  update co set paga = not (m = 1 and n % 9 = 0) and not (m = 0 and vence > hoje and n % 2 = 1);
  insert into public.cobrancas (id, academia_id, numero, pagador_id, vencimento, valor, situacao, automatica) select id, ac, num, pagador_id, vence, valor, (case when paga then 'paga' else 'aberta' end)::public.situacao_cobranca, true from co;
  insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, contrato_id, referencia, descricao, valor) select ac, id, aluno_id, contrato, vence, 'Mensalidade', valor from co;
  insert into public.pagamentos (academia_id, cobranca_id, valor, forma, em) select ac, id, valor, (case n % 3 when 0 then 'dinheiro' else 'pix' end)::public.forma_pagamento, least(vence - (n % 4)::int, hoje) from co where paga;

  insert into public.despesas (academia_id, categoria_id, descricao, valor, vencimento, pago_em, forma)
    select ac, c.id, d.descricao, d.valor, date_trunc('month', hoje)::date + d.dia, case when date_trunc('month', hoje)::date + d.dia <= hoje then hoje end, case when date_trunc('month', hoje)::date + d.dia <= hoje then 'pix'::public.forma_pagamento end
    from (values ('Aluguel', 'Aluguel do salão', 120000, 0), ('Água, luz e internet', 'Luz', 38000, 11), ('Equipamentos e limpeza', 'Limpeza do tatame', 25000, 4)) d(categoria, descricao, valor, dia) join public.categorias_despesa c on c.academia_id = ac and c.nome = d.categoria;

  create temp table pr on commit drop as select gen_random_uuid() id, * from (values ('Kimono trançado', 'kimono', 38900, '{A1,A2,A3}'::text[]), ('Faixa', 'faixa', 5900, '{A1,A2,A3}'), ('Rash guard', 'roupa', 15900, '{P,M,G}'), ('Protetor bucal', 'protecao', 3900, '{Único}')) v(nome, cat, preco, tamanhos);
  insert into public.produtos (id, academia_id, nome, categoria, preco) select id, ac, nome, cat::public.categoria_produto, preco from pr;
  with v as (insert into public.produto_variacoes (academia_id, produto_id, tamanho, ordem) select ac, pr.id, t, o from pr, unnest(tamanhos) with ordinality u(t, o) returning id)
    insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, motivo) select ac, id, 'entrada', 8, 'Estoque inicial' from v;
  insert into public.lojas (academia_id, aberta) values (ac, true) on conflict (academia_id) do update set aberta = true;
  insert into public.eventos (id, academia_id, tipo, titulo, descricao, local, comeca, termina, vagas, preco, publicado_em) values
    (ev, ac, 'seminario', 'Seminário de passagem de guarda', 'Duas horas de técnica e uma de treino. Traga kimono.', 'Unidade Centro', (hoje + 16 + time '10:00') at time zone 'America/Sao_Paulo', (hoje + 16 + time '13:00') at time zone 'America/Sao_Paulo', 40, 9000, now()),
    (gen_random_uuid(), ac, 'encontro', 'Troca de faixas', 'Cerimônia aberta a alunos e convidados.', 'Unidade Centro', (hoje + 30 + time '18:00') at time zone 'America/Sao_Paulo', null, null, 0, now());
  insert into public.comunicados (academia_id, titulo, texto, publico, publicar_em, publicado_em, alunos) values (ac, 'Treino aberto no sábado', 'Neste sábado o treino das 7h é aberto a todas as faixas. Traga um amigo.', 'todos', now(), now(), 25);
end $$;
commit;
select privado.avaliar_riscos(current_setting('demo.ac')::uuid);
