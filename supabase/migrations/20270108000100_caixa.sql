-- Fase 4.2: despesas avulsas e fixas, caixa por pessoa, fluxo, relatório do mês, lançamentos para exportar e recibo.

create type public.tipo_movimento_caixa as enum ('recebimento', 'estorno', 'despesa', 'reforco', 'retirada');

create table public.categorias_despesa (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 40),
  ativa boolean not null default true,
  unique (academia_id, id)
);
create unique index categoria_nome on public.categorias_despesa (academia_id, lower(btrim(nome)));

create table public.despesas_fixas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  categoria_id uuid not null,
  descricao text not null check (char_length(btrim(descricao)) between 2 and 120),
  valor integer not null check (valor between 1 and 100000000),
  dia smallint not null check (dia between 1 and 28),
  proximo date not null,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, categoria_id) references public.categorias_despesa (academia_id, id),
  unique (academia_id, id)
);

create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  categoria_id uuid not null,
  fixa_id uuid,
  referencia date,
  descricao text not null check (char_length(btrim(descricao)) between 2 and 120),
  valor integer not null check (valor between 1 and 100000000),
  vencimento date not null,
  pago_em date,
  forma public.forma_pagamento,
  anexo text unique,
  cancelada_em timestamptz,
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, categoria_id) references public.categorias_despesa (academia_id, id),
  foreign key (academia_id, fixa_id) references public.despesas_fixas (academia_id, id),
  check ((fixa_id is null) = (referencia is null)),
  check ((pago_em is null) = (forma is null)),
  check (pago_em is null or cancelada_em is null),
  unique (academia_id, id),
  unique (fixa_id, referencia) -- a despesa fixa do mês nunca sai duas vezes
);
create index on public.despesas (academia_id, vencimento);
create index on public.despesas (academia_id, pago_em);

create table public.caixas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  unidade_id uuid not null,
  operador_id uuid references public.contas (id) on delete set null,
  aberto_em timestamptz not null default now(),
  abertura integer not null check (abertura between 0 and 100000000),
  fechado_em timestamptz,
  fechado_por uuid references public.contas (id) on delete set null,
  esperado integer,
  contado integer check (contado between 0 and 100000000),
  observacao text check (char_length(observacao) <= 300),
  foreign key (academia_id, unidade_id) references public.unidades (academia_id, id),
  check ((fechado_em is null) = (contado is null) and (fechado_em is null) = (esperado is null)),
  unique (academia_id, id)
);
create unique index um_caixa_aberto on public.caixas (academia_id, operador_id) where fechado_em is null;
create index on public.caixas (academia_id, aberto_em desc);

create table public.caixa_movimentos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  caixa_id uuid not null,
  tipo public.tipo_movimento_caixa not null,
  valor integer not null check (valor <> 0), -- negativo quando sai da gaveta
  descricao text not null check (char_length(descricao) between 2 and 300),
  pagamento_id uuid,
  despesa_id uuid,
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default clock_timestamp(),
  foreign key (academia_id, caixa_id) references public.caixas (academia_id, id),
  foreign key (academia_id, pagamento_id) references public.pagamentos (academia_id, id),
  foreign key (academia_id, despesa_id) references public.despesas (academia_id, id)
);
create index on public.caixa_movimentos (caixa_id);
create index on public.caixa_movimentos (pagamento_id);

do $$
declare t text;
begin
  foreach t in array array['categorias_despesa', 'despesas_fixas', 'despesas', 'caixas', 'caixa_movimentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create trigger so_inclui before update or delete on public.caixa_movimentos for each row execute function privado.so_inclui();
-- Caixa fechado não muda nem some. A única mudança aceita é a conta de alguém deixar de existir.
create function privado.caixa_fechado() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Caixa não pode ser apagado.' using errcode = '42501'; end if;
  if old.fechado_em is not null and (to_jsonb(new) - 'operador_id' - 'fechado_por' <> to_jsonb(old) - 'operador_id' - 'fechado_por'
    or (new.operador_id is not null and new.operador_id is distinct from old.operador_id) or (new.fechado_por is not null and new.fechado_por is distinct from old.fechado_por)) then
    raise exception 'Caixa fechado não pode ser alterado.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger caixa_fechado before update or delete on public.caixas for each row execute function privado.caixa_fechado();

-- Categorias comuns para começar; a academia muda como quiser.
create function privado.categorias_iniciais(p_academia uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.categorias_despesa (academia_id, nome) select p_academia, n from unnest(array['Aluguel', 'Água, luz e internet', 'Professores e equipe', 'Impostos e taxas', 'Equipamentos e limpeza', 'Divulgação', 'Outras']) n;
$$;
select privado.categorias_iniciais(id) from public.academias;
create function privado.nova_academia_despesas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.categorias_iniciais(new.id);
  return null;
end $$;
create trigger nova_academia_despesas after insert on public.academias for each row execute function privado.nova_academia_despesas();

update public.permissoes set titulo = 'Ver resumo, fluxo e relatórios', descricao = 'Recebido, despesas, resultado e todos os caixas' where codigo = 'financeiro.ver';
insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('despesas.gerenciar', 'Financeiro', 'Lançar e pagar despesas', 'Despesas avulsas, fixas e categorias', 57),
  ('caixa.operar', 'Financeiro', 'Abrir e fechar o próprio caixa', 'Dinheiro da gaveta, com conferência no fim', 58);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'despesas.gerenciar', 'sempre'), ('gestor', 'despesas.gerenciar', 'ligada'),
  ('dono', 'caixa.operar', 'sempre'), ('gestor', 'caixa.operar', 'ligada'), ('recepcao', 'caixa.operar', 'ligada');

-- ---------------------------------------------------------------- caixa

create function privado.meu_caixa(p_academia uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select id from public.caixas where academia_id = p_academia and operador_id = (select auth.uid()) and fechado_em is null $$;
create function privado.saldo_caixa(p_caixa uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (abertura + coalesce((select sum(valor) from public.caixa_movimentos where caixa_id = p_caixa), 0))::int from public.caixas where id = p_caixa;
$$;
-- Sem caixa, não faz nada. A trava impede lançar enquanto outra tela fecha.
create function privado.mover_caixa(p_caixa uuid, p_tipo public.tipo_movimento_caixa, p_valor integer, p_descricao text, p_pagamento uuid, p_despesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.caixas;
begin
  if p_caixa is null then return; end if;
  select * into x from public.caixas where id = p_caixa for update;
  if x.fechado_em is not null then raise exception 'Este caixa acabou de ser fechado. Atualize a tela.' using errcode = 'P0001'; end if;
  if privado.saldo_caixa(x.id) + p_valor < 0 then raise exception 'Não há esse valor em dinheiro no caixa.' using errcode = 'P0001'; end if;
  insert into public.caixa_movimentos (academia_id, caixa_id, tipo, valor, descricao, pagamento_id, despesa_id, por) values (x.academia_id, x.id, p_tipo, p_valor, p_descricao, p_pagamento, p_despesa, auth.uid());
end $$;

create function public.abrir_caixa(p_academia uuid, p_unidade uuid, p_valor integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  perform privado.exigir_permissao(p_academia, 'caixa.operar');
  if not exists (select 1 from public.unidades where id = p_unidade and academia_id = p_academia and ativa) then raise exception 'Escolha uma unidade ativa.' using errcode = 'P0001'; end if;
  if privado.meu_caixa(p_academia) is not null then raise exception 'Você já tem um caixa aberto.' using errcode = 'P0001'; end if;
  insert into public.caixas (academia_id, unidade_id, operador_id, abertura) values (p_academia, p_unidade, auth.uid(), coalesce(p_valor, 0)) returning id into x;
  perform privado.registrar(p_academia, 'caixas', 'insert', (select nome from public.contas where id = auth.uid()), jsonb_build_object('valor', coalesce(p_valor, 0)));
  return x;
end $$;

create function public.mover_meu_caixa(p_academia uuid, p_tipo public.tipo_movimento_caixa, p_valor integer, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  perform privado.exigir_permissao(p_academia, 'caixa.operar');
  x := privado.meu_caixa(p_academia);
  if x is null then raise exception 'Abra o caixa antes.' using errcode = 'P0001'; end if;
  if p_tipo not in ('reforco', 'retirada') then perform privado.negar(); end if;
  if p_valor is null or p_valor < 1 then raise exception 'Informe o valor.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_motivo), '')) < 3 then raise exception 'Escreva o motivo.' using errcode = 'P0001'; end if;
  perform privado.mover_caixa(x, p_tipo, case when p_tipo = 'retirada' then -p_valor else p_valor end, btrim(p_motivo), null, null);
  perform privado.registrar(p_academia, 'caixa_movimentos', 'insert', (select nome from public.contas where id = auth.uid()), jsonb_build_object('tipo', p_tipo, 'valor', p_valor));
end $$;

create function privado.ve_caixa(x public.caixas) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((x.operador_id = (select auth.uid()) and privado.tem_permissao(x.academia_id, 'caixa.operar')) or privado.tem_permissao(x.academia_id, 'financeiro.ver'), false);
$$;
-- A pessoa conta antes de saber o esperado. Se não bater, precisa conferir ou explicar.
-- Quem vê o financeiro também fecha o caixa que alguém esqueceu aberto.
create function public.fechar_caixa(p_caixa uuid, p_contado integer, p_observacao text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.caixas; e integer;
begin
  select * into x from public.caixas where id = p_caixa for update;
  if x.id is null or not privado.ve_caixa(x) then perform privado.negar(); end if;
  if x.fechado_em is not null then raise exception 'Este caixa já foi fechado.' using errcode = 'P0001'; end if;
  if p_contado is null or p_contado < 0 then raise exception 'Informe quanto há em dinheiro.' using errcode = 'P0001'; end if;
  e := privado.saldo_caixa(x.id);
  if e <> p_contado and char_length(coalesce(btrim(p_observacao), '')) < 5 then
    return jsonb_build_object('fechado', false); -- não diz quanto falta nem para que lado
  end if;
  update public.caixas set fechado_em = now(), fechado_por = auth.uid(), esperado = e, contado = p_contado, observacao = nullif(btrim(p_observacao), '') where id = x.id;
  perform privado.registrar(x.academia_id, 'caixas', 'update', coalesce((select nome from public.contas where id = x.operador_id), 'Conta excluída'), jsonb_build_object('valor', p_contado, 'diferenca', p_contado - e));
  return jsonb_build_object('fechado', true, 'esperado', e, 'contado', p_contado);
end $$;

-- Com o caixa aberto, o próprio operador não vê o total esperado: a contagem é às cegas.
create function privado.resumo_caixa(x public.caixas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'operador', coalesce((select nome from public.contas where id = x.operador_id), 'Conta excluída'), 'meu', x.operador_id is not distinct from (select auth.uid()), 'unidade', (select nome from public.unidades where id = x.unidade_id),
    'aberto_em', x.aberto_em, 'abertura', x.abertura, 'fechado_em', x.fechado_em, 'esperado', x.esperado, 'contado', x.contado, 'observacao', x.observacao,
    'fechado_por', case when x.fechado_por is distinct from x.operador_id then (select nome from public.contas where id = x.fechado_por) end);
$$;
create function public.ver_caixa(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare tudo boolean := coalesce(privado.tem_permissao(p_academia, 'financeiro.ver'), false);
begin
  if not tudo then perform privado.exigir_permissao(p_academia, 'caixa.operar'); end if;
  return jsonb_build_object(
    'aberto', (select privado.resumo_caixa(x) || jsonb_build_object('movimentos', privado.movimentos(x.id)) from public.caixas x where x.id = privado.meu_caixa(p_academia)),
    'outros', (select coalesce(jsonb_agg(privado.resumo_caixa(x) order by x.aberto_em), '[]') from public.caixas x where tudo and x.academia_id = p_academia and x.fechado_em is null and x.operador_id is distinct from auth.uid()),
    'fechados', (select coalesce(jsonb_agg(privado.resumo_caixa(x) order by x.fechado_em desc), '[]') from (
      select * from public.caixas where academia_id = p_academia and fechado_em is not null and (tudo or operador_id = auth.uid()) order by fechado_em desc limit 30) x));
end $$;
create function privado.movimentos(p_caixa uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'valor', m.valor, 'descricao', m.descricao, 'em', m.criado_em) order by m.criado_em desc), '[]') from public.caixa_movimentos m where m.caixa_id = p_caixa;
$$;
create function public.ver_movimentos_caixa(p_caixa uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.caixas;
begin
  select * into x from public.caixas where id = p_caixa;
  if x.id is null or not privado.ve_caixa(x) then perform privado.negar(); end if;
  return privado.movimentos(x.id);
end $$;

-- ---------------------------------------------------------------- despesas

-- As fixas aparecem até o fim do mês que vem, para o fluxo previsto fazer sentido.
create function privado.gerar_despesas(p_academia uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare x public.despesas_fixas; ate date := (date_trunc('month', privado.hoje(p_academia)) + interval '2 months')::date; n integer := 0; d date;
begin
  for x in select * from public.despesas_fixas where academia_id = p_academia and ativa and proximo < ate for update loop
    d := x.proximo;
    while d < ate loop
      insert into public.despesas (academia_id, categoria_id, fixa_id, referencia, descricao, valor, vencimento) values (x.academia_id, x.categoria_id, x.id, date_trunc('month', d)::date, x.descricao, x.valor, d) on conflict (fixa_id, referencia) do nothing;
      if found then n := n + 1; end if;
      d := (d + interval '1 month')::date;
    end loop;
    update public.despesas_fixas set proximo = d where id = x.id;
  end loop;
  return n;
end $$;

create function public.ver_despesas(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date; f date := (date_trunc('month', p_mes) + interval '1 month')::date; hj date := privado.hoje(p_academia);
begin
  if (privado.tem_permissao(p_academia, 'despesas.gerenciar') or privado.tem_permissao(p_academia, 'financeiro.ver')) is not true then perform privado.negar(); end if;
  return jsonb_build_object(
    -- Na tela do mês atual entram também as que venceram antes e continuam sem pagar.
    'despesas', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'categoria', d.categoria_id, 'categoria_nome', (select nome from public.categorias_despesa where id = d.categoria_id), 'fixa', d.fixa_id, 'descricao', d.descricao, 'valor', d.valor, 'vencimento', d.vencimento, 'pago_em', d.pago_em, 'forma', d.forma, 'anexo', d.anexo) order by d.vencimento, d.descricao), '[]')
      from public.despesas d where d.academia_id = p_academia and d.cancelada_em is null and (coalesce(d.pago_em, d.vencimento) >= i and coalesce(d.pago_em, d.vencimento) < f or (d.pago_em is null and d.vencimento < i and hj >= i and hj < f))),
    'fixas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'categoria', x.categoria_id, 'descricao', x.descricao, 'valor', x.valor, 'dia', x.dia, 'ativa', x.ativa) order by x.ativa desc, x.dia, x.descricao), '[]') from public.despesas_fixas x where x.academia_id = p_academia),
    'categorias', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'ativa', c.ativa) order by c.ativa desc, lower(extensions.unaccent(c.nome))), '[]') from public.categorias_despesa c where c.academia_id = p_academia));
end $$;

create function privado.despesa_para(p_despesa uuid) returns public.despesas
language plpgsql security definer set search_path = '' as $$
declare d public.despesas;
begin
  select * into d from public.despesas where id = p_despesa for update;
  if d.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(d.academia_id, 'despesas.gerenciar');
  return d;
end $$;
create function privado.conferir_categoria(p_academia uuid, p_categoria uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_categoria is null or not exists (select 1 from public.categorias_despesa where id = p_categoria and academia_id = p_academia) then raise exception 'Escolha a categoria.' using errcode = 'P0001'; end if;
end $$;

create function public.salvar_despesa(p_academia uuid, p_despesa uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.despesas; x uuid;
begin
  perform privado.exigir_permissao(p_academia, 'despesas.gerenciar');
  perform privado.conferir_categoria(p_academia, (p ->> 'categoria')::uuid);
  if p_despesa is null then
    insert into public.despesas (academia_id, categoria_id, descricao, valor, vencimento, por) values (p_academia, (p ->> 'categoria')::uuid, btrim(p ->> 'descricao'), (p ->> 'valor')::int, (p ->> 'vencimento')::date, auth.uid()) returning id into x;
    perform privado.registrar(p_academia, 'despesas', 'insert', btrim(p ->> 'descricao'), jsonb_build_object('valor', (p ->> 'valor')::int));
    return x;
  end if;
  d := privado.despesa_para(p_despesa);
  if d.academia_id <> p_academia then perform privado.negar(); end if;
  if d.pago_em is not null or d.cancelada_em is not null then raise exception 'Despesa paga não muda. Desfaça o pagamento antes.' using errcode = 'P0001'; end if;
  update public.despesas set categoria_id = (p ->> 'categoria')::uuid, descricao = btrim(p ->> 'descricao'), valor = (p ->> 'valor')::int, vencimento = (p ->> 'vencimento')::date where id = d.id;
  perform privado.registrar(p_academia, 'despesas', 'update', btrim(p ->> 'descricao'), jsonb_build_object('valor', (p ->> 'valor')::int, 'valor_antes', d.valor));
  return d.id;
end $$;

create function public.pagar_despesa(p_despesa uuid, p_em date, p_forma public.forma_pagamento, p_do_caixa boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.despesas := privado.despesa_para(p_despesa); cx uuid;
begin
  if d.pago_em is not null or d.cancelada_em is not null then raise exception 'Esta despesa já foi paga ou excluída.' using errcode = 'P0001'; end if;
  if p_em is null or p_em > privado.hoje(d.academia_id) then raise exception 'A data do pagamento não pode ser no futuro.' using errcode = 'P0001'; end if;
  if p_do_caixa then
    cx := privado.meu_caixa(d.academia_id);
    if p_forma <> 'dinheiro' or p_em <> privado.hoje(d.academia_id) then raise exception 'Do caixa só sai dinheiro pago hoje.' using errcode = 'P0001'; end if;
    if cx is null then raise exception 'Abra o seu caixa antes, ou desmarque a saída pelo caixa.' using errcode = 'P0001'; end if;
  end if;
  update public.despesas set pago_em = p_em, forma = p_forma where id = d.id;
  perform privado.mover_caixa(cx, 'despesa', -d.valor, d.descricao, null, d.id);
  perform privado.registrar(d.academia_id, 'despesas', 'update', d.descricao, jsonb_build_object('pago', true, 'valor', d.valor, 'forma', p_forma));
end $$;

create function public.desfazer_despesa(p_despesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.despesas := privado.despesa_para(p_despesa); cx uuid;
begin
  if d.pago_em is null then raise exception 'Esta despesa não está paga.' using errcode = 'P0001'; end if;
  -- Volta para a gaveta só se saiu de um caixa que continua aberto.
  select m.caixa_id into cx from public.caixa_movimentos m join public.caixas x on x.id = m.caixa_id and x.fechado_em is null where m.despesa_id = d.id group by m.caixa_id having sum(m.valor) < 0;
  perform privado.mover_caixa(cx, 'despesa', d.valor, d.descricao, null, d.id);
  update public.despesas set pago_em = null, forma = null where id = d.id;
  perform privado.registrar(d.academia_id, 'despesas', 'update', d.descricao, jsonb_build_object('pago', false, 'valor', d.valor));
end $$;

create function public.excluir_despesa(p_despesa uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.despesas := privado.despesa_para(p_despesa);
begin
  if d.pago_em is not null then raise exception 'Desfaça o pagamento antes de excluir.' using errcode = 'P0001'; end if;
  update public.despesas set cancelada_em = now() where id = d.id and cancelada_em is null;
  if found then perform privado.registrar(d.academia_id, 'despesas', 'delete', d.descricao, jsonb_build_object('valor', d.valor)); end if;
end $$;

-- Mudar a fixa vale para os meses que ainda não foram pagos nem venceram.
create function public.salvar_despesa_fixa(p_academia uuid, p_fixa uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare hj date := privado.hoje(p_academia); di smallint := (p ->> 'dia')::smallint; x uuid; prox date; ligada boolean := coalesce((p ->> 'ativa')::boolean, true); era boolean;
begin
  perform privado.exigir_permissao(p_academia, 'despesas.gerenciar');
  perform privado.conferir_categoria(p_academia, (p ->> 'categoria')::uuid);
  if di is null or di not between 1 and 28 then raise exception 'Escolha um dia de 1 a 28.' using errcode = 'P0001'; end if;
  prox := date_trunc('month', hj)::date + di - 1;
  if prox < hj then prox := (prox + interval '1 month')::date; end if;
  if p_fixa is null then
    insert into public.despesas_fixas (academia_id, categoria_id, descricao, valor, dia, proximo) values (p_academia, (p ->> 'categoria')::uuid, btrim(p ->> 'descricao'), (p ->> 'valor')::int, di, prox) returning id into x;
  else
    select id, ativa into x, era from public.despesas_fixas where id = p_fixa and academia_id = p_academia for update;
    if x is null then perform privado.negar(); end if;
    update public.despesas_fixas set categoria_id = (p ->> 'categoria')::uuid, descricao = btrim(p ->> 'descricao'), valor = (p ->> 'valor')::int, dia = di, ativa = ligada,
      proximo = case when ligada and not era then prox else date_trunc('month', proximo)::date + di - 1 end where id = x;
    if not ligada then
      update public.despesas set cancelada_em = now() where fixa_id = x and pago_em is null and cancelada_em is null and vencimento > hj;
    else
      update public.despesas set categoria_id = (p ->> 'categoria')::uuid, descricao = btrim(p ->> 'descricao'), valor = (p ->> 'valor')::int, vencimento = referencia + di - 1, cancelada_em = case when era then cancelada_em end
        where fixa_id = x and pago_em is null and vencimento >= hj and (cancelada_em is null or not era);
    end if;
  end if;
  perform privado.registrar(p_academia, 'despesas_fixas', case when p_fixa is null then 'insert' when ligada then 'update' else 'delete' end, btrim(p ->> 'descricao'), jsonb_build_object('valor', (p ->> 'valor')::int));
  perform privado.gerar_despesas(p_academia);
  return x;
end $$;

create function public.salvar_categoria_despesa(p_academia uuid, p_categoria uuid, p_nome text, p_ativa boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  perform privado.exigir_permissao(p_academia, 'despesas.gerenciar');
  if p_categoria is null then insert into public.categorias_despesa (academia_id, nome) values (p_academia, btrim(p_nome)) returning id into x;
  else
    update public.categorias_despesa set nome = btrim(p_nome), ativa = p_ativa where id = p_categoria and academia_id = p_academia returning id into x;
    if x is null then perform privado.negar(); end if;
  end if;
  return x;
end $$;

-- Anexo em <academia>/<despesa>/<nome>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('despesas', 'despesas', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
create function privado.usa_arquivo_despesa(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.despesas d where p_nome ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-z-]{8,60}\.(png|jpg|webp|pdf)$' and d.academia_id::text = split_part(p_nome, '/', 1) and d.id::text = split_part(p_nome, '/', 2) and privado.tem_permissao(d.academia_id, 'despesas.gerenciar'));
$$;
create function privado.apaga_arquivo_despesa(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$ select privado.usa_arquivo_despesa(p_nome) and not exists (select 1 from public.despesas where anexo = p_nome) $$;
create policy "despesa: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'despesas' and privado.usa_arquivo_despesa(name));
create policy "despesa: ver" on storage.objects for select to authenticated using (bucket_id = 'despesas' and privado.usa_arquivo_despesa(name));
create policy "despesa: apagar" on storage.objects for delete to authenticated using (bucket_id = 'despesas' and privado.apaga_arquivo_despesa(name));
-- Devolve o anexo antigo, para a tela apagar o arquivo.
create function public.anexar_despesa(p_despesa uuid, p_arquivo text) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.despesas := privado.despesa_para(p_despesa);
begin
  if p_arquivo is not null and (split_part(p_arquivo, '/', 2) <> d.id::text or not exists (select 1 from storage.objects where bucket_id = 'despesas' and name = p_arquivo and owner_id = auth.uid()::text)) then
    raise exception 'O arquivo não chegou. Envie de novo.' using errcode = 'P0001';
  end if;
  update public.despesas set anexo = p_arquivo where id = d.id;
  return d.anexo;
end $$;

-- ---------------------------------------------------------------- fluxo, relatório e exportação

-- Uma linha por entrada ou saída de dinheiro. Baixa desfeita some junto com o recebimento que ela corrige.
create function privado.lancamentos(p_academia uuid, p_de date, p_ate date) returns table (em date, tipo text, descricao text, pessoa text, forma text, valor integer)
language sql stable security definer set search_path = '' as $$
  select p.em, 'recebimento', 'Cobrança ' || c.numero || ': ' || (select string_agg(distinct i.descricao, ', ') from public.cobranca_itens i where i.cobranca_id = c.id), privado.nome_de(c.pagador_id), p.forma::text, p.valor
    from public.pagamentos p join public.cobrancas c on c.id = p.cobranca_id where p.academia_id = p_academia and p.em >= p_de and p.em < p_ate and not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano')
  union all
  select e.em, 'devolucao', 'Cobrança ' || c.numero || ': ' || e.motivo, privado.nome_de(c.pagador_id), p.forma::text, -e.valor
    from public.estornos e join public.pagamentos p on p.id = e.pagamento_id join public.cobrancas c on c.id = p.cobranca_id where e.academia_id = p_academia and e.tipo = 'devolucao' and e.em >= p_de and e.em < p_ate
  union all
  select d.pago_em, 'despesa', k.nome || ': ' || d.descricao, null, d.forma::text, -d.valor
    from public.despesas d join public.categorias_despesa k on k.id = d.categoria_id where d.academia_id = p_academia and d.pago_em >= p_de and d.pago_em < p_ate;
$$;

create function public.ver_lancamentos(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date;
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.ver');
  return (select coalesce(jsonb_agg(to_jsonb(l) order by l.em, l.tipo desc, l.descricao), '[]') from privado.lancamentos(p_academia, i, (i + interval '1 month')::date) l);
end $$;

-- Por semana do mês: o que já entrou e saiu, e o que ainda vence. Atrasados ficam à parte, porque não têm data certa.
create function public.ver_fluxo(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date; f date := (date_trunc('month', p_mes) + interval '1 month')::date; hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.ver');
  return jsonb_build_object(
    'semanas', (select jsonb_agg(jsonb_build_object('de', s.de, 'ate', s.ate - 1,
        'entrou', (select coalesce(sum(valor), 0) from privado.lancamentos(p_academia, s.de, s.ate) where valor > 0),
        'saiu', (select coalesce(-sum(valor), 0) from privado.lancamentos(p_academia, s.de, s.ate) where valor < 0),
        'a_entrar', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento >= greatest(s.de, hj) and vencimento < s.ate),
        'a_sair', (select coalesce(sum(valor), 0) from public.despesas where academia_id = p_academia and pago_em is null and cancelada_em is null and vencimento >= greatest(s.de, hj) and vencimento < s.ate)) order by s.de)
      from (select i + n * 7 as de, case when n = 3 then f else i + n * 7 + 7 end as ate from generate_series(0, 3) n) s),
    'atrasado_entrar', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'atrasado_sair', (select coalesce(sum(valor), 0) from public.despesas where academia_id = p_academia and pago_em is null and cancelada_em is null and vencimento < hj));
end $$;

create function privado.mes_financeiro(p_academia uuid, i date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with l as (select * from privado.lancamentos(p_academia, i, (i + interval '1 month')::date)),
    pg as (select p.* from public.pagamentos p where p.academia_id = p_academia and p.em >= i and p.em < i + interval '1 month' and not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano')),
    co as (select * from public.cobrancas where academia_id = p_academia and situacao <> 'cancelada' and vencimento >= i and vencimento < i + interval '1 month')
  select jsonb_build_object(
    'recebido', (select coalesce(sum(valor), 0) from pg), 'encargos', (select coalesce(sum(multa + juros), 0) from pg), 'dispensado', (select coalesce(sum(dispensado), 0) from pg), 'pagamentos', (select count(*) from pg),
    'devolvido', (select coalesce(-sum(valor), 0) from l where tipo = 'devolucao'), 'despesas', (select coalesce(-sum(valor), 0) from l where tipo = 'despesa'), 'resultado', (select coalesce(sum(valor), 0) from l),
    'cobrado', (select coalesce(sum(valor), 0) from co), 'nao_pago', (select coalesce(sum(valor), 0) from co where situacao = 'aberta' and vencimento < privado.hoje(p_academia)),
    'formas', (select coalesce(jsonb_agg(jsonb_build_object('nome', q.forma, 'valor', q.v) order by q.v desc), '[]') from (select forma, sum(valor) as v from pg group by forma) q),
    'categorias', (select coalesce(jsonb_agg(jsonb_build_object('nome', q.nome, 'valor', q.v) order by q.v desc), '[]') from (select k.nome, sum(d.valor) as v from public.despesas d join public.categorias_despesa k on k.id = d.categoria_id where d.academia_id = p_academia and d.pago_em >= i and d.pago_em < i + interval '1 month' group by k.nome) q));
$$;
create function public.ver_relatorio(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date;
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.ver');
  return jsonb_build_object('mes', privado.mes_financeiro(p_academia, i), 'anterior', privado.mes_financeiro(p_academia, (i - interval '1 month')::date), 'cnpj', (select cnpj from public.academias where id = p_academia));
end $$;

-- Recibo do que ficou com a academia. Some se a baixa foi desfeita ou tudo foi devolvido.
create function public.ver_recibo(p_pagamento uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.pagamentos; c public.cobrancas; volta integer;
begin
  select * into p from public.pagamentos where id = p_pagamento;
  select * into c from public.cobrancas where id = p.cobranca_id;
  if c.id is null or not (coalesce(privado.tem_permissao(c.academia_id, 'cobrancas.ver'), false) or coalesce(privado.paga(c.pagador_id), false)) then perform privado.negar(); end if;
  volta := (select coalesce(sum(valor), 0) from public.estornos where pagamento_id = p.id);
  if volta >= p.valor then raise exception 'Este pagamento foi desfeito ou devolvido. Não há recibo.' using errcode = 'P0001'; end if;
  return (select jsonb_build_object('academia', a.nome, 'cidade', a.cidade, 'cnpj', a.cnpj, 'demonstracao', a.demonstracao, 'numero', c.numero, 'pagador', privado.nome_de(c.pagador_id), 'valor', p.valor - volta, 'devolvido', volta, 'forma', p.forma, 'em', p.em,
    'itens', (select jsonb_agg(jsonb_build_object('aluno', privado.nome_de(i.aluno_id), 'descricao', i.descricao, 'referencia', i.referencia) order by privado.nome_de(i.aluno_id)) from public.cobranca_itens i where i.cobranca_id = c.id)) from public.academias a where a.id = c.academia_id);
end $$;

-- ---------------------------------------------------------------- baixa, estorno, resumo e geração, agora com caixa e despesas

create or replace function privado.baixar(c public.cobrancas, p_forma public.forma_pagamento, p_em date, p_dispensar boolean, p_observacao text) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; pg uuid;
begin
  if c.situacao <> 'aberta' then raise exception 'Esta cobrança já foi %.', case when c.situacao = 'cancelada' then 'cancelada' else 'paga' end using errcode = 'P0001'; end if;
  if p_em is null or p_em > privado.hoje(c.academia_id) then raise exception 'A data do pagamento não pode ser no futuro.' using errcode = 'P0001'; end if;
  if p_em < (c.criado_em at time zone (select fuso from public.academias where id = c.academia_id))::date - 60 then raise exception 'Confira a data do pagamento.' using errcode = 'P0001'; end if;
  select * into e from privado.encargos(c, p_em);
  insert into public.pagamentos (academia_id, cobranca_id, valor, multa, juros, dispensado, forma, em, observacao, por)
  values (c.academia_id, c.id, c.valor + case when p_dispensar then 0 else e.multa + e.juros end, case when p_dispensar then 0 else e.multa end, case when p_dispensar then 0 else e.juros end, case when p_dispensar then e.multa + e.juros else 0 end, p_forma, p_em, nullif(btrim(p_observacao), ''), auth.uid()) returning id into pg;
  -- Dinheiro recebido hoje entra no caixa aberto de quem recebeu. Sem caixa aberto, vale a baixa, mas não entra na conferência.
  if p_forma = 'dinheiro' and p_em = privado.hoje(c.academia_id) then
    perform privado.mover_caixa(privado.meu_caixa(c.academia_id), 'recebimento', c.valor + case when p_dispensar then 0 else e.multa + e.juros end, 'Cobrança ' || c.numero || ', ' || privado.nome_de(c.pagador_id), pg, null);
  end if;
  update public.cobrancas set situacao = 'paga' where id = c.id;
  perform privado.registrar(c.academia_id, 'pagamentos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', c.valor + case when p_dispensar then 0 else e.multa + e.juros end, 'forma', p_forma, 'dispensado', case when p_dispensar then e.multa + e.juros else 0 end));
end $$;

drop function public.estornar_cobranca(uuid, public.tipo_estorno, integer, text);
create function public.estornar_cobranca(p_cobranca uuid, p_tipo public.tipo_estorno, p_valor integer, p_motivo text, p_do_caixa boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.estornar'); p public.pagamentos; ja integer; v integer; cx uuid;
begin
  if c.situacao not in ('paga', 'estornada_parcial') then raise exception 'Esta cobrança não tem pagamento para estornar.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_motivo), '')) < 5 then raise exception 'Escreva o motivo.' using errcode = 'P0001'; end if;
  select * into p from public.pagamentos where cobranca_id = c.id order by criado_em desc limit 1;
  ja := (select coalesce(sum(valor), 0) from public.estornos where pagamento_id = p.id);
  if p_tipo = 'engano' and ja > 0 then raise exception 'Parte do valor já foi devolvida. Devolva o restante.' using errcode = 'P0001'; end if;
  v := case when p_tipo = 'engano' then p.valor else p_valor end;
  if v is null or v < 1 or v > p.valor - ja then raise exception 'O valor precisa ser menor ou igual ao que foi pago.' using errcode = 'P0001'; end if;
  -- O engano corrige o mês em que a baixa foi lançada; a devolução sai no dia em que acontece.
  insert into public.estornos (academia_id, pagamento_id, tipo, valor, em, motivo, por) values (c.academia_id, p.id, p_tipo, v, case when p_tipo = 'engano' then p.em else privado.hoje(c.academia_id) end, btrim(p_motivo), auth.uid());
  if p_tipo = 'engano' then
    -- Só desfaz no caixa que ainda está aberto: o que já foi contado e fechado não muda.
    select m.caixa_id into cx from public.caixa_movimentos m join public.caixas x on x.id = m.caixa_id and x.fechado_em is null where m.pagamento_id = p.id and m.tipo = 'recebimento';
  elsif p_do_caixa then
    cx := privado.meu_caixa(c.academia_id);
    if cx is null then raise exception 'Abra o seu caixa antes, ou desmarque a saída pelo caixa.' using errcode = 'P0001'; end if;
  end if;
  perform privado.mover_caixa(cx, 'estorno', -v, 'Cobrança ' || c.numero || ', ' || privado.nome_de(c.pagador_id), p.id, null);
  update public.cobrancas set situacao = (case when p_tipo = 'engano' then 'aberta' when ja + v = p.valor then 'estornada' else 'estornada_parcial' end)::public.situacao_cobranca where id = c.id;
  perform privado.registrar(c.academia_id, 'estornos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', v, 'tipo', p_tipo));
end $$;

create or replace function public.resumo_financeiro(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date; f date := (date_trunc('month', p_mes) + interval '1 month')::date; hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.ver');
  return jsonb_build_object(
    'despesas', (select coalesce(sum(valor), 0) from public.despesas where academia_id = p_academia and pago_em >= i and pago_em < f),
    'despesas_abertas', (select coalesce(sum(valor), 0) from public.despesas where academia_id = p_academia and pago_em is null and cancelada_em is null and vencimento >= i and vencimento < f),
    'despesas_vencidas', (select count(*) from public.despesas where academia_id = p_academia and pago_em is null and cancelada_em is null and vencimento < hj),
    'recebido', (select coalesce(sum(valor), 0) from public.pagamentos where academia_id = p_academia and em >= i and em < f) - (select coalesce(sum(valor), 0) from public.estornos where academia_id = p_academia and em >= i and em < f),
    'devolvido', (select coalesce(sum(valor), 0) from public.estornos where academia_id = p_academia and tipo = 'devolucao' and em >= i and em < f),
    'previsto', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao <> 'cancelada' and vencimento >= i and vencimento < f),
    'a_receber', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento >= greatest(i, hj) and vencimento < f),
    'atrasado', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'devedores', (select count(distinct pagador_id) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'sem_plano', (select count(*) from public.alunos a where a.academia_id = p_academia and a.situacao = 'ativo' and a.removido_em is null and not exists (select 1 from public.contratos c where c.aluno_id = a.id and c.fim is null)),
    'formas', (select coalesce(jsonb_agg(jsonb_build_object('forma', q.forma, 'valor', q.v) order by q.v desc), '[]') from (select p.forma, sum(p.valor - coalesce((select sum(e.valor) from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'), 0)) as v from public.pagamentos p where p.academia_id = p_academia and p.em >= i and p.em < f group by p.forma) q where q.v > 0));
end $$;

create or replace function privado.gerar_todas() returns void
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  for a in select id from public.academias where situacao = 'ativa' loop
    begin
      perform privado.gerar_cobrancas(a);
      perform privado.gerar_despesas(a);
    exception when others then raise warning 'cobranças da academia %: %', a, sqlerrm;
    end;
  end loop;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text),
  privado.envia_comprovante(text), privado.le_comprovante(text, text), privado.apaga_comprovante(text, text),
  privado.usa_arquivo_despesa(text), privado.apaga_arquivo_despesa(text) to authenticated;
