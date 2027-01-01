-- Fase 6.1: loja. Produtos por tamanho e cor, estoque, pedidos da família, venda no balcão, entrega, troca e devolução.
-- O pedido segura as peças e cria uma cobrança comum: pagamento, recibo, estorno e Asaas são os mesmos das mensalidades.

create type public.categoria_produto as enum ('kimono', 'faixa', 'roupa', 'protecao', 'acessorio', 'outro');
create type public.tipo_estoque as enum ('entrada', 'ajuste', 'perda', 'venda', 'retorno');
create type public.situacao_compra as enum ('novo', 'pronto', 'entregue', 'cancelado', 'devolvido');

create table public.lojas (
  academia_id uuid primary key references public.academias (id),
  aberta boolean not null default false, -- fechada: só venda no balcão
  prazo_dias smallint not null default 3 check (prazo_dias between 1 and 10), -- para pagar o pedido feito pelo app
  aviso text check (char_length(aviso) <= 300)
);
create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  descricao text check (char_length(descricao) <= 1000),
  categoria public.categoria_produto not null,
  preco integer not null check (preco between 100 and 10000000),
  avisar_em smallint not null default 2 check (avisar_em between 0 and 100), -- "acabando" quando restar isto ou menos
  foto text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (academia_id, id)
);
create table public.produto_variacoes (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  produto_id uuid not null,
  tamanho text not null default '' check (char_length(tamanho) <= 20),
  cor text not null default '' check (char_length(cor) <= 30),
  codigo text check (char_length(codigo) <= 40),
  preco integer check (preco between 100 and 10000000), -- vazio: vale o do produto
  ativa boolean not null default true,
  ordem integer not null default 0,
  foreign key (academia_id, produto_id) references public.produtos (academia_id, id),
  unique (academia_id, id)
);
create unique index variacao_unica on public.produto_variacoes (produto_id, lower(tamanho), lower(cor));
create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  numero integer not null,
  aluno_id uuid not null,
  pagador_id uuid not null,
  cobranca_id uuid not null unique,
  situacao public.situacao_compra not null default 'novo',
  pelo_app boolean not null,
  chave uuid not null, -- o mesmo toque enviado duas vezes não vira dois pedidos
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  entregue_em timestamptz,
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, pagador_id) references public.pessoas (academia_id, id),
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id),
  unique (academia_id, id),
  unique (academia_id, numero),
  unique (academia_id, chave)
);
create index on public.pedidos (academia_id, situacao);
create index on public.pedidos (pagador_id);
create table public.pedido_itens (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  pedido_id uuid not null,
  variacao_id uuid not null,
  nome text not null, -- como era no dia da compra
  tamanho text not null,
  cor text not null,
  preco integer not null check (preco > 0),
  quantidade integer not null check (quantidade between 1 and 100),
  foreign key (academia_id, pedido_id) references public.pedidos (academia_id, id),
  foreign key (academia_id, variacao_id) references public.produto_variacoes (academia_id, id),
  unique (pedido_id, variacao_id)
);
create index on public.pedido_itens (variacao_id);
-- O saldo é a soma das movimentações: toda peça tem explicação.
create table public.estoque_movimentos (
  id bigint generated always as identity primary key,
  academia_id uuid not null,
  variacao_id uuid not null,
  tipo public.tipo_estoque not null,
  quantidade integer not null check (quantidade <> 0),
  pedido_id uuid,
  motivo text check (char_length(motivo) <= 200),
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, variacao_id) references public.produto_variacoes (academia_id, id),
  foreign key (academia_id, pedido_id) references public.pedidos (academia_id, id),
  check (case tipo when 'entrada' then quantidade > 0 when 'retorno' then quantidade > 0 when 'ajuste' then true else quantidade < 0 end),
  check ((tipo in ('venda', 'retorno')) = (pedido_id is not null))
);
create index on public.estoque_movimentos (variacao_id);
create trigger so_inclui before update or delete on public.estoque_movimentos for each row execute function privado.so_inclui();

do $$
declare t text;
begin
  foreach t in array array['lojas', 'produtos', 'produto_variacoes', 'pedidos', 'pedido_itens', 'estoque_movimentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.lojas (academia_id) select id from public.academias;
create function privado.nova_academia_loja() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lojas (academia_id) values (new.id);
  return null;
end $$;
create trigger nova_academia_loja after insert on public.academias for each row execute function privado.nova_academia_loja();

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('loja.gerenciar', 'Loja', 'Cadastrar produtos e estoque', 'Preços, fotos, entradas, contagem e abrir a loja para as famílias', 70),
  ('loja.vender', 'Loja', 'Vender e entregar', 'Pedidos, venda no balcão, entrega, troca e devolução', 71);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'loja.gerenciar', 'sempre'), ('gestor', 'loja.gerenciar', 'ligada'), ('recepcao', 'loja.gerenciar', 'desligada'),
  ('dono', 'loja.vender', 'sempre'), ('gestor', 'loja.vender', 'ligada'), ('recepcao', 'loja.vender', 'ligada');

-- Foto de produto é pública, como a logo: não mostra pessoas nem dados.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('produtos', 'produtos', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']);
create policy "produto: ver" on storage.objects for select to authenticated using (bucket_id = 'produtos' and privado.tem_permissao(privado.academia_do_arquivo(name), 'loja.gerenciar'));
create policy "produto: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'produtos' and privado.tem_permissao(privado.academia_do_arquivo(name), 'loja.gerenciar'));
create policy "produto: apagar" on storage.objects for delete to authenticated using (bucket_id = 'produtos' and privado.tem_permissao(privado.academia_do_arquivo(name), 'loja.gerenciar'));

-- ---------------------------------------------------------------- estoque

create function privado.saldo(p_variacao uuid) returns integer
language sql stable security definer set search_path = '' as $$ select coalesce(sum(quantidade), 0)::int from public.estoque_movimentos where variacao_id = p_variacao $$;
-- Peças que já têm dono, mas ainda estão na prateleira.
create function privado.separadas(p_variacao uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(i.quantidade), 0)::int from public.pedido_itens i join public.pedidos d on d.id = i.pedido_id where i.variacao_id = p_variacao and d.situacao in ('novo', 'pronto');
$$;
create function privado.produto_para(p_produto uuid) returns public.produtos
language plpgsql security definer set search_path = '' as $$
declare p public.produtos;
begin
  select * into p from public.produtos where id = p_produto;
  if p.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(p.academia_id, 'loja.gerenciar');
  return p;
end $$;

create function public.salvar_loja(p_academia uuid, p_aberta boolean, p_prazo integer, p_aviso text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'loja.gerenciar');
  if p_aberta is null or p_prazo is null or p_prazo not between 1 and 10 then raise exception 'O prazo para pagar vai de 1 a 10 dias.' using errcode = 'P0001'; end if;
  if char_length(btrim(p_aviso)) > 300 then raise exception 'O recado pode ter até 300 letras.' using errcode = 'P0001'; end if;
  update public.lojas set aberta = p_aberta, prazo_dias = p_prazo, aviso = nullif(btrim(p_aviso), '') where academia_id = p_academia and (aberta, prazo_dias, aviso) is distinct from (p_aberta, p_prazo::smallint, nullif(btrim(p_aviso), ''));
  if found then perform privado.registrar(p_academia, 'lojas', 'update', null, jsonb_build_object('aberta', p_aberta, 'prazo', p_prazo)); end if;
end $$;

create function public.salvar_produto(p_academia uuid, p_produto uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.produtos; n public.produtos; nm text := btrim(p ->> 'nome'); pr integer := (p ->> 'preco')::int; av integer := coalesce((p ->> 'avisar_em')::int, 2);
begin
  perform privado.exigir_permissao(p_academia, 'loja.gerenciar');
  if nm is null or char_length(nm) not between 2 and 80 then raise exception 'Dê um nome ao produto.' using errcode = 'P0001'; end if;
  if pr is null or pr not between 100 and 10000000 then raise exception 'Informe um preço a partir de R$ 1,00.' using errcode = 'P0001'; end if;
  if av not between 0 and 100 then raise exception 'O aviso de estoque vai de 0 a 100 peças.' using errcode = 'P0001'; end if;
  if char_length(p ->> 'descricao') > 1000 then raise exception 'A descrição pode ter até 1000 letras.' using errcode = 'P0001'; end if;
  if p_produto is null then
    insert into public.produtos (academia_id, nome, descricao, categoria, preco, avisar_em) values (p_academia, nm, nullif(btrim(p ->> 'descricao'), ''), (p ->> 'categoria')::public.categoria_produto, pr, av) returning * into n;
    perform privado.registrar(p_academia, 'produtos', 'insert', n.nome, jsonb_build_object('preco', n.preco));
    return n.id;
  end if;
  select * into a from public.produtos where id = p_produto and academia_id = p_academia for update;
  if a.id is null then perform privado.negar(); end if;
  update public.produtos set nome = nm, descricao = nullif(btrim(p ->> 'descricao'), ''), categoria = (p ->> 'categoria')::public.categoria_produto, preco = pr, avisar_em = av, ativo = coalesce((p ->> 'ativo')::boolean, ativo) where id = a.id returning * into n;
  if n is distinct from a then
    perform privado.registrar(p_academia, 'produtos', 'update', n.nome, jsonb_strip_nulls(jsonb_build_object('preco', case when n.preco <> a.preco then n.preco end, 'preco_antes', case when n.preco <> a.preco then a.preco end, 'ativo', case when n.ativo <> a.ativo then n.ativo end)));
  end if;
  return n.id;
end $$;

-- Cruza os tamanhos com as cores e cria só o que falta. Sem nada, cria uma variação única.
create function public.criar_variacoes(p_produto uuid, p_tamanhos text[], p_cores text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare p public.produtos := privado.produto_para(p_produto); ts text[]; cs text[]; n integer;
begin
  select coalesce(array_agg(coalesce((select min(e.tamanho) from public.produto_variacoes e where e.produto_id = p.id and lower(e.tamanho) = lower(q.x)), q.x) order by q.o), '{""}') into ts
    from (select distinct on (lower(btrim(u.v))) btrim(u.v) as x, u.o from unnest(p_tamanhos) with ordinality u(v, o) where btrim(u.v) <> '' order by lower(btrim(u.v)), u.o) q;
  select coalesce(array_agg(coalesce((select min(e.cor) from public.produto_variacoes e where e.produto_id = p.id and lower(e.cor) = lower(q.x)), q.x) order by q.o), '{""}') into cs
    from (select distinct on (lower(btrim(u.v))) btrim(u.v) as x, u.o from unnest(p_cores) with ordinality u(v, o) where btrim(u.v) <> '' order by lower(btrim(u.v)), u.o) q;
  if exists (select 1 from unnest(ts) x where char_length(x) > 20) or exists (select 1 from unnest(cs) x where char_length(x) > 30) then raise exception 'Use nomes curtos: tamanho com até 20 letras e cor com até 30.' using errcode = 'P0001'; end if;
  perform 1 from public.produtos where id = p.id for update;
  if cardinality(ts) * cardinality(cs) + (select count(*) from public.produto_variacoes where produto_id = p.id) > 100 then raise exception 'Um produto pode ter até 100 combinações.' using errcode = 'P0001'; end if;
  insert into public.produto_variacoes (academia_id, produto_id, tamanho, cor, ordem)
    select p.academia_id, p.id, t.v, c.v, (select coalesce(max(ordem), 0) from public.produto_variacoes where produto_id = p.id) + row_number() over (order by c.o, t.o)
    from unnest(ts) with ordinality t(v, o), unnest(cs) with ordinality c(v, o) on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.salvar_variacao(p_variacao uuid, p_codigo text, p_preco integer, p_ativa boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.produto_variacoes; p public.produtos;
begin
  select * into v from public.produto_variacoes where id = p_variacao;
  p := privado.produto_para(v.produto_id);
  if p_preco is not null and p_preco not between 100 and 10000000 then raise exception 'Informe um preço a partir de R$ 1,00.' using errcode = 'P0001'; end if;
  if char_length(btrim(p_codigo)) > 40 then raise exception 'O código pode ter até 40 letras.' using errcode = 'P0001'; end if;
  update public.produto_variacoes set codigo = nullif(btrim(p_codigo), ''), preco = nullif(p_preco, p.preco), ativa = coalesce(p_ativa, ativa) where id = v.id;
  if nullif(p_preco, p.preco) is distinct from v.preco then
    perform privado.registrar(p.academia_id, 'produtos', 'update', p.nome || coalesce(', ' || nullif(concat_ws(', ', nullif(v.tamanho, ''), nullif(v.cor, '')), ''), ''), jsonb_build_object('preco', coalesce(p_preco, p.preco), 'preco_antes', coalesce(v.preco, p.preco)));
  end if;
end $$;

create function public.dar_entrada(p_produto uuid, p_itens jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.produtos := privado.produto_para(p_produto); n integer;
begin
  if jsonb_typeof(p_itens) is distinct from 'array' or exists (select 1 from jsonb_to_recordset(p_itens) x(id uuid, quantidade int) where x.quantidade is null or x.quantidade not between 1 and 10000) then raise exception 'Informe quantas peças chegaram.' using errcode = 'P0001'; end if;
  insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, por)
    select p.academia_id, v.id, 'entrada', x.quantidade, auth.uid() from jsonb_to_recordset(p_itens) x(id uuid, quantidade int) join public.produto_variacoes v on v.id = x.id and v.produto_id = p.id;
  get diagnostics n = row_count;
  if n = 0 or n <> jsonb_array_length(p_itens) then raise exception 'Informe quantas peças chegaram.' using errcode = 'P0001'; end if;
  perform privado.registrar(p.academia_id, 'estoque_movimentos', 'insert', p.nome, jsonb_build_object('tipo', 'entrada', 'quantidade', (select sum(quantidade) from jsonb_to_recordset(p_itens) x(quantidade int))));
end $$;

-- contagem: o total na prateleira, com as peças já separadas para pedidos. perda: quantas saíram sem venda.
create function public.ajustar_estoque(p_variacao uuid, p_tipo text, p_quantidade integer, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.produto_variacoes; p public.produtos; livre integer; sep integer; d integer;
begin
  select * into v from public.produto_variacoes where id = p_variacao for update;
  p := privado.produto_para(v.produto_id);
  if p_tipo is null or p_tipo not in ('contagem', 'perda') or p_quantidade is null or p_quantidade not between (case when p_tipo = 'perda' then 1 else 0 end) and 10000 then raise exception 'Informe a quantidade.' using errcode = 'P0001'; end if;
  if char_length(btrim(p_motivo)) > 200 then raise exception 'O motivo pode ter até 200 letras.' using errcode = 'P0001'; end if;
  livre := privado.saldo(v.id); sep := privado.separadas(v.id);
  if p_tipo = 'perda' then
    if char_length(coalesce(btrim(p_motivo), '')) < 3 then raise exception 'Escreva o motivo.' using errcode = 'P0001'; end if;
    if p_quantidade > livre then raise exception 'Só há % no estoque, sem contar as separadas.', livre using errcode = 'P0001'; end if;
    d := -p_quantidade;
  else
    if p_quantidade < sep then raise exception 'Peças separadas para pedidos: %. A contagem precisa incluir todas. Se não existem, cancele o pedido antes.', sep using errcode = 'P0001'; end if;
    d := p_quantidade - sep - livre;
    if d = 0 then return; end if;
  end if;
  insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, motivo, por) values (v.academia_id, v.id, case p_tipo when 'perda' then 'perda' else 'ajuste' end::public.tipo_estoque, d, nullif(btrim(p_motivo), ''), auth.uid());
  perform privado.registrar(v.academia_id, 'estoque_movimentos', 'update', p.nome || coalesce(', ' || nullif(concat_ws(', ', nullif(v.tamanho, ''), nullif(v.cor, '')), ''), ''), jsonb_build_object('tipo', p_tipo, 'quantidade', d));
end $$;

-- Devolve a foto antiga, para o app apagar o arquivo.
create function public.gravar_foto_produto(p_produto uuid, p_arquivo text) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.produtos := privado.produto_para(p_produto);
begin
  if p_arquivo is not null and (privado.academia_do_arquivo(p_arquivo) is distinct from p.academia_id or not exists (select 1 from storage.objects where bucket_id = 'produtos' and name = p_arquivo)) then raise exception 'Envie a foto de novo.' using errcode = 'P0001'; end if;
  select foto into p.foto from public.produtos where id = p.id for update;
  update public.produtos set foto = p_arquivo where id = p.id;
  return nullif(p.foto, p_arquivo);
end $$;

-- ---------------------------------------------------------------- pedidos

create function privado.novo_pedido(a public.alunos, p_pagador uuid, p_itens jsonb, p_total integer, p_vencimento date, p_app boolean, p_entregue boolean, p_chave uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x record; total integer := 0; cob uuid; ped uuid; num integer; n integer := 0;
begin
  if p_chave is null then raise exception 'Tente de novo.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pedido:' || p_chave, 0));
  select id into ped from public.pedidos where academia_id = a.academia_id and chave = p_chave and por = auth.uid();
  if ped is not null then return ped; end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 30
    or exists (select 1 from jsonb_to_recordset(p_itens) i(variacao uuid, quantidade int) where i.variacao is null or i.quantidade is null or i.quantidade not between 1 and 100)
    or (select count(distinct i.variacao) from jsonb_to_recordset(p_itens) i(variacao uuid)) <> jsonb_array_length(p_itens) then raise exception 'Escolha ao menos um produto.' using errcode = 'P0001'; end if;
  -- A trava em ordem evita que duas pessoas levem a última peça, e que dois pedidos fiquem esperando um pelo outro.
  perform 1 from public.produto_variacoes where academia_id = a.academia_id and id in (select i.variacao from jsonb_to_recordset(p_itens) i(variacao uuid)) order by id for update;
  for x in select i.quantidade, v.*, coalesce(v.preco, p.preco) as valor, p.nome, p.ativo, privado.saldo(v.id) as livre from jsonb_to_recordset(p_itens) i(variacao uuid, quantidade int) left join public.produto_variacoes v on v.id = i.variacao and v.academia_id = a.academia_id left join public.produtos p on p.id = v.produto_id loop
    if x.id is null or not x.ativo or not x.ativa then raise exception 'Um dos produtos saiu da loja. Atualize e escolha de novo.' using errcode = 'P0001'; end if;
    if x.livre < x.quantidade then raise exception '%', x.nome || coalesce(' (' || nullif(concat_ws(', ', nullif(x.tamanho, ''), nullif(x.cor, '')), '') || ')', '') || case when x.livre < 1 then ' acabou.' when x.livre = 1 then ': só resta 1.' else ': só restam ' || x.livre || '.' end using errcode = 'P0001'; end if;
    total := total + x.valor * x.quantidade; n := n + x.quantidade;
  end loop;
  if total is distinct from p_total then raise exception 'O preço mudou. Confira o novo valor.' using errcode = 'P0001'; end if;
  if total > 10000000 then raise exception 'O pedido passou do valor máximo.' using errcode = 'P0001'; end if;
  cob := privado.nova_cobranca(a.academia_id, p_pagador, p_vencimento, total, false);
  -- A trava da numeração das cobranças continua valendo até o fim: serve também para o número do pedido.
  num := coalesce((select max(numero) from public.pedidos where academia_id = a.academia_id), 0) + 1;
  insert into public.pedidos (academia_id, numero, aluno_id, pagador_id, cobranca_id, situacao, pelo_app, chave, por, entregue_em)
    values (a.academia_id, num, a.id, p_pagador, cob, case when p_entregue then 'entregue' else 'novo' end::public.situacao_compra, p_app, p_chave, auth.uid(), case when p_entregue then now() end) returning id into ped;
  insert into public.pedido_itens (academia_id, pedido_id, variacao_id, nome, tamanho, cor, preco, quantidade)
    select a.academia_id, ped, v.id, p.nome, v.tamanho, v.cor, coalesce(v.preco, p.preco), i.quantidade from jsonb_to_recordset(p_itens) i(variacao uuid, quantidade int) join public.produto_variacoes v on v.id = i.variacao join public.produtos p on p.id = v.produto_id;
  insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) select a.academia_id, cob, a.id, 'Loja: ' || nome || case when sum(quantidade) > 1 then ' (' || sum(quantidade) || ')' else '' end, sum(preco * quantidade) from public.pedido_itens where pedido_id = ped group by nome;
  insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, pedido_id, por) select a.academia_id, variacao_id, 'venda', -quantidade, ped, auth.uid() from public.pedido_itens where pedido_id = ped;
  perform privado.registrar(a.academia_id, 'pedidos', 'insert', num::text, jsonb_build_object('valor', total, 'pecas', n, 'app', p_app));
  return ped;
end $$;

create function public.comprar(p_aluno uuid, p_itens jsonb, p_total integer, p_chave uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.exigir_cuida(p_aluno); l public.lojas; pag uuid;
begin
  select * into l from public.lojas where academia_id = a.academia_id;
  if not l.aberta then raise exception 'A loja está fechada no app. Fale com a recepção.' using errcode = 'P0001'; end if;
  if a.situacao = 'inativo' then raise exception 'Esta matrícula está inativa. Fale com a recepção.' using errcode = 'P0001'; end if;
  select id into pag from public.pessoas where academia_id = a.academia_id and conta_id = auth.uid() for update;
  -- Pedido sem pagamento segura peças que outra pessoa compraria.
  if (select count(*) from public.pedidos d join public.cobrancas c on c.id = d.cobranca_id where d.pagador_id = pag and d.pelo_app and d.situacao in ('novo', 'pronto') and c.situacao = 'aberta' and d.chave is distinct from p_chave) >= 3 then
    raise exception 'Você tem 3 pedidos esperando pagamento. Pague ou cancele um deles antes.' using errcode = 'P0001';
  end if;
  return privado.novo_pedido(a, pag, p_itens, p_total, privado.hoje(a.academia_id) + l.prazo_dias, true, false, p_chave);
end $$;

create function public.pagadores_da_venda(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(a.academia_id, 'loja.vender');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', privado.nome_de(x.id)) order by x.f desc, privado.nome_de(x.id)), '[]') from (
    select a.id, true as f where not privado.menor(a.id) union all select responsavel_id, financeiro from public.responsabilidades where aluno_id = a.id) x);
end $$;
-- Para achar o aluno no balcão sem abrir a lista completa.
create function public.buscar_comprador(p_academia uuid, p_busca text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b text := lower(extensions.unaccent(btrim(coalesce(p_busca, ''))));
begin
  perform privado.exigir_permissao(p_academia, 'loja.vender');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'matricula', x.matricula)), '[]') from (
    select a.id, coalesce(p.nome_social, p.nome) as nome, a.matricula from public.alunos a join public.pessoas p on p.id = a.id
    where a.academia_id = p_academia and a.removido_em is null and a.situacao <> 'inativo' and (b = '' or a.matricula::text = b or position(b in lower(extensions.unaccent(coalesce(p.nome_social, '') || ' ' || p.nome))) > 0) order by 2 limit 8) x);
end $$;
create function public.vender(p_aluno uuid, p_pagador uuid, p_itens jsonb, p_total integer, p_vencimento date, p_entregue boolean, p_chave uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(a.academia_id, 'loja.vender');
  if p_pagador is null or not ((p_pagador = a.id and not privado.menor(a.id)) or exists (select 1 from public.responsabilidades where aluno_id = a.id and responsavel_id = p_pagador)) then
    raise exception 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.' using errcode = 'P0001';
  end if;
  if p_vencimento is null or p_vencimento < privado.hoje(a.academia_id) or p_vencimento > privado.hoje(a.academia_id) + 90 then raise exception 'O vencimento vai de hoje até 90 dias.' using errcode = 'P0001'; end if;
  return privado.novo_pedido(a, p_pagador, p_itens, p_total, p_vencimento, false, coalesce(p_entregue, false), p_chave);
end $$;

-- Trava sempre a cobrança antes do pedido, na mesma ordem de quem cancela ou devolve.
create function privado.compra_para(p_pedido uuid) returns public.pedidos
language plpgsql security definer set search_path = '' as $$
declare d public.pedidos;
begin
  select * into d from public.pedidos where id = p_pedido;
  if d.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(d.academia_id, 'loja.vender');
  perform 1 from public.cobrancas where id = d.cobranca_id for update;
  select * into d from public.pedidos where id = p_pedido for update;
  return d;
end $$;

create function public.mudar_pedido(p_pedido uuid, p_para public.situacao_compra) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.pedidos := privado.compra_para(p_pedido); conta uuid;
begin
  if d.situacao = p_para then return; end if;
  if not ((d.situacao = 'novo' and p_para in ('pronto', 'entregue')) or (d.situacao = 'pronto' and p_para in ('novo', 'entregue'))) then raise exception 'Este pedido já mudou. Atualize a tela.' using errcode = 'P0001'; end if;
  update public.pedidos set situacao = p_para, entregue_em = case when p_para = 'entregue' then now() end where id = d.id;
  select conta_id into conta from public.pessoas where id = d.pagador_id;
  if p_para = 'pronto' then
    perform privado.avisar(d.academia_id, array(select v.conta_id from public.vinculos v where v.academia_id = d.academia_id and v.conta_id = conta and v.ativo), 'pedido', 'pronto:' || d.id, 'Pedido pronto para retirar', 'O pedido ' || d.numero || ' está separado na recepção.', 'loja/pedidos/' || d.id);
  else
    delete from public.avisos where academia_id = d.academia_id and chave = 'pronto:' || d.id and lido_em is null;
  end if;
  perform privado.registrar(d.academia_id, 'pedidos', 'update', d.numero::text, jsonb_build_object('situacao', p_para));
end $$;

create function public.cancelar_pedido(p_pedido uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.pedidos; c public.cobrancas; minha boolean;
begin
  select * into d from public.pedidos where id = p_pedido;
  if d.id is null then perform privado.negar(); end if;
  minha := coalesce(privado.paga(d.pagador_id), false);
  if not minha then perform privado.exigir_permissao(d.academia_id, 'loja.vender'); end if;
  select * into c from public.cobrancas where id = d.cobranca_id for update;
  select * into d from public.pedidos where id = p_pedido for update;
  if d.situacao not in ('novo', 'pronto') then raise exception 'Este pedido já mudou. Atualize a tela.' using errcode = 'P0001'; end if;
  if c.situacao <> 'aberta' then raise exception 'Este pedido já foi pago. Devolva o pagamento, e o pedido se cancela junto.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.comprovantes where cobranca_id = c.id and situacao = 'enviado') then raise exception 'Há um comprovante em análise. Espere a resposta antes de cancelar.' using errcode = 'P0001'; end if;
  if not minha and char_length(coalesce(btrim(p_motivo), '')) not between 5 and 300 then raise exception 'Escreva o motivo. Quem comprou vai ler.' using errcode = 'P0001'; end if;
  update public.cobrancas set situacao = 'cancelada', motivo = coalesce(nullif(btrim(p_motivo), ''), 'Cancelado por quem comprou.') where id = c.id;
  perform privado.registrar(d.academia_id, 'pedidos', 'delete', d.numero::text, jsonb_build_object('valor', c.valor, 'app', minha));
end $$;

-- Cobrança cancelada ou devolvida por inteiro: o que não foi entregue volta ao estoque. Vale para qualquer caminho, inclusive o Asaas.
create function privado.pedido_sem_pagamento() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.pedidos; conta uuid;
begin
  update public.pedidos set situacao = 'cancelado' where cobranca_id = new.id and situacao in ('novo', 'pronto') returning * into d;
  if d.id is null then return null; end if;
  insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, pedido_id, por) select academia_id, variacao_id, 'retorno', quantidade, pedido_id, auth.uid() from public.pedido_itens where pedido_id = d.id;
  delete from public.avisos where academia_id = d.academia_id and chave = 'pronto:' || d.id and lido_em is null;
  select v.conta_id into conta from public.pessoas p join public.vinculos v on v.academia_id = p.academia_id and v.conta_id = p.conta_id and v.ativo where p.id = d.pagador_id;
  if conta is distinct from auth.uid() then
    perform privado.avisar(d.academia_id, array[conta], 'pedido', 'cancelado:' || d.id, 'Pedido cancelado', 'O pedido ' || d.numero || ' foi cancelado. ' || case when new.situacao = 'estornada' then 'O pagamento foi devolvido.' else coalesce(new.motivo, '') end, 'loja/pedidos/' || d.id);
  end if;
  return null;
end $$;
create trigger pedido_sem_pagamento after update of situacao on public.cobrancas for each row when (new.situacao in ('cancelada', 'estornada') and old.situacao <> new.situacao) execute function privado.pedido_sem_pagamento();

create function public.devolver_pedido(p_pedido uuid, p_volta boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.pedidos := privado.compra_para(p_pedido);
begin
  if d.situacao <> 'entregue' then raise exception 'Só dá para devolver um pedido entregue.' using errcode = 'P0001'; end if;
  if (select situacao from public.cobrancas where id = d.cobranca_id) not in ('estornada', 'cancelada') then raise exception 'Antes, devolva o pagamento. Se ainda não foi pago, cancele a cobrança.' using errcode = 'P0001'; end if;
  update public.pedidos set situacao = 'devolvido' where id = d.id;
  if p_volta then
    insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, pedido_id, por) select academia_id, variacao_id, 'retorno', quantidade, pedido_id, auth.uid() from public.pedido_itens where pedido_id = d.id;
  end if;
  perform privado.registrar(d.academia_id, 'pedidos', 'update', d.numero::text, jsonb_build_object('situacao', 'devolvido', 'estoque', coalesce(p_volta, false)));
end $$;

-- Outro tamanho ou cor do mesmo produto, pelo mesmo preço. Preço diferente é cancelar e vender de novo.
create function public.trocar_item(p_item uuid, p_variacao uuid, p_quantidade integer) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.pedido_itens; d public.pedidos; de public.produto_variacoes; pa public.produto_variacoes; pr public.produtos; livre integer;
begin
  select * into i from public.pedido_itens where id = p_item;
  d := privado.compra_para(i.pedido_id);
  if d.situacao not in ('novo', 'pronto', 'entregue') then raise exception 'Este pedido já foi encerrado.' using errcode = 'P0001'; end if;
  perform 1 from public.produto_variacoes where id in (i.variacao_id, p_variacao) order by id for update;
  select * into i from public.pedido_itens where id = p_item;
  select * into de from public.produto_variacoes where id = i.variacao_id;
  select * into pa from public.produto_variacoes where id = p_variacao and produto_id = de.produto_id and id <> de.id and ativa;
  select * into pr from public.produtos where id = de.produto_id;
  if i.id is null or pa.id is null or coalesce(pa.preco, pr.preco) <> i.preco then raise exception 'Escolha outro tamanho ou cor do mesmo preço.' using errcode = 'P0001'; end if;
  if p_quantidade is null or p_quantidade not between 1 and i.quantidade then raise exception 'Confira quantas peças vai trocar.' using errcode = 'P0001'; end if;
  livre := privado.saldo(pa.id);
  if livre < p_quantidade then raise exception 'Não há peças suficientes para a troca.' using errcode = 'P0001'; end if;
  if p_quantidade = i.quantidade then delete from public.pedido_itens where id = i.id; else update public.pedido_itens set quantidade = quantidade - p_quantidade where id = i.id; end if;
  insert into public.pedido_itens (academia_id, pedido_id, variacao_id, nome, tamanho, cor, preco, quantidade) values (i.academia_id, i.pedido_id, pa.id, i.nome, pa.tamanho, pa.cor, i.preco, p_quantidade)
    on conflict (pedido_id, variacao_id) do update set quantidade = public.pedido_itens.quantidade + excluded.quantidade;
  insert into public.estoque_movimentos (academia_id, variacao_id, tipo, quantidade, pedido_id, por) values (d.academia_id, de.id, 'retorno', p_quantidade, d.id, auth.uid()), (d.academia_id, pa.id, 'venda', -p_quantidade, d.id, auth.uid());
  perform privado.registrar(d.academia_id, 'pedidos', 'update', d.numero::text, jsonb_build_object('troca', i.nome, 'de', concat_ws(', ', nullif(de.tamanho, ''), nullif(de.cor, '')), 'para', concat_ws(', ', nullif(pa.tamanho, ''), nullif(pa.cor, ''))));
end $$;

-- Três dias de folga depois do prazo: um boleto pago no último dia demora a aparecer.
create function privado.vencer_pedidos() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.cobrancas c set situacao = 'cancelada', motivo = 'O prazo para pagar terminou.' from public.pedidos d
    where d.cobranca_id = c.id and d.pelo_app and d.situacao in ('novo', 'pronto') and c.situacao = 'aberta' and c.vencimento + 3 < privado.hoje(c.academia_id)
      and not exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado');
  get diagnostics n = row_count;
  return n;
end $$;
select cron.schedule('pedidos', '23 * * * *', 'select privado.vencer_pedidos()');

-- ---------------------------------------------------------------- telas

create function public.loja_aberta(p_academia uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((select aberta from public.lojas where academia_id = p_academia and privado.eh_membro(p_academia)), false) $$;

create function public.ver_loja(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.lojas;
begin
  if not coalesce(privado.eh_membro(p_academia), false) then perform privado.negar(); end if;
  select * into l from public.lojas where academia_id = p_academia;
  return jsonb_build_object('aberta', l.aberta, 'prazo_dias', l.prazo_dias, 'aviso', case when l.aberta then l.aviso end,
    'para', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', privado.nome_de(a.id)) order by privado.nome_de(a.id)), '[]') from public.alunos a where a.id in (select privado.minhas_pessoas(p_academia)) and a.situacao <> 'inativo' and privado.cuida(a.id)),
    'produtos', case when l.aberta then (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'descricao', p.descricao, 'categoria', p.categoria, 'foto', p.foto, 'variacoes', v.lista) order by v.tem desc, p.categoria, lower(p.nome)), '[]')
      from public.produtos p cross join lateral (select jsonb_agg(jsonb_build_object('id', q.id, 'tamanho', q.tamanho, 'cor', q.cor, 'preco', coalesce(q.preco, p.preco), 'livre', least(greatest(privado.saldo(q.id), 0), 10)) order by q.ordem) as lista, bool_or(privado.saldo(q.id) > 0) as tem from public.produto_variacoes q where q.produto_id = p.id and q.ativa) v
      where p.academia_id = p_academia and p.ativo and v.lista is not null) else '[]' end);
end $$;

create function privado.pagamento_do_pedido(c public.cobrancas) returns text
language sql stable security definer set search_path = '' as $$
  select case when c.situacao <> 'aberta' then c.situacao::text when exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado') then 'em_analise' when c.vencimento < privado.hoje(c.academia_id) then 'atrasada' else 'aberta' end;
$$;
create function privado.resumo_pedido(d public.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', d.id, 'numero', d.numero, 'situacao', d.situacao, 'aluno', privado.nome_de(d.aluno_id), 'pagador', privado.nome_de(d.pagador_id), 'criado_em', d.criado_em, 'total', c.valor, 'pagamento', privado.pagamento_do_pedido(c), 'vencimento', c.vencimento,
    'itens', (select jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome, 'tamanho', i.tamanho, 'cor', i.cor, 'preco', i.preco, 'quantidade', i.quantidade) order by i.nome, i.tamanho, i.cor) from public.pedido_itens i where i.pedido_id = d.id))
  from public.cobrancas c where c.id = d.cobranca_id;
$$;

create function public.meus_pedidos(p_academia uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(privado.resumo_pedido(d) order by d.numero desc), '[]') from (select d.* from public.pedidos d where d.academia_id = p_academia and privado.paga(d.pagador_id) order by d.numero desc limit 50) d;
$$;

create function public.listar_pedidos_loja(p_academia uuid, p_grupo public.situacao_compra default 'novo', p_pular integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'loja.vender');
  return jsonb_build_object(
    'contagem', (select jsonb_object_agg(s, (select count(*) from public.pedidos d where d.academia_id = p_academia and d.situacao = s)) from unnest(enum_range(null::public.situacao_compra)) s),
    'separar', (select count(*) from public.pedidos d join public.cobrancas c on c.id = d.cobranca_id where d.academia_id = p_academia and d.situacao = 'novo' and c.situacao in ('paga', 'estornada_parcial')),
    -- Para separar, o pago há mais tempo vem primeiro. Nos encerrados, o mais novo.
    'pedidos', (select coalesce(jsonb_agg(privado.resumo_pedido(q.d) order by q.o), '[]') from (
      select d, row_number() over (order by case when p_grupo = 'novo' then c.situacao = 'aberta' end, case when p_grupo in ('novo', 'pronto') then d.numero end, d.numero desc) as o
      from public.pedidos d join public.cobrancas c on c.id = d.cobranca_id where d.academia_id = p_academia and d.situacao = p_grupo order by o limit 50 offset greatest(p_pular, 0)) q));
end $$;

create function public.ver_pedido_loja(p_pedido uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.pedidos; c public.cobrancas; equipe boolean; minha boolean;
begin
  select * into d from public.pedidos where id = p_pedido;
  equipe := coalesce(privado.tem_permissao(d.academia_id, 'loja.vender'), false);
  minha := coalesce(privado.paga(d.pagador_id), false);
  if not equipe and not minha then perform privado.negar(); end if;
  select * into c from public.cobrancas where id = d.cobranca_id;
  return privado.resumo_pedido(d) || jsonb_build_object('equipe', equipe, 'minha', minha, 'cobranca', c.id, 'motivo', case when d.situacao = 'cancelado' and c.situacao = 'cancelada' then c.motivo end, 'entregue_em', d.entregue_em, 'pelo_app', d.pelo_app, 'por', case when equipe then (select nome from public.contas where id = d.por) end,
    'trocas', case when equipe and d.situacao in ('novo', 'pronto', 'entregue') then (select coalesce(jsonb_object_agg(x.id, x.lista), '{}') from (
      select i.id, (select jsonb_agg(jsonb_build_object('id', v.id, 'tamanho', v.tamanho, 'cor', v.cor, 'livre', privado.saldo(v.id)) order by v.ordem) from public.produto_variacoes v where v.produto_id = o.produto_id and v.id <> o.id and v.ativa and coalesce(v.preco, p.preco) = i.preco and privado.saldo(v.id) > 0) as lista
      from public.pedido_itens i join public.produto_variacoes o on o.id = i.variacao_id join public.produtos p on p.id = o.produto_id where i.pedido_id = d.id) x where x.lista is not null) else '{}' end);
end $$;

-- Quem só vende vê preço e quantidade; código e movimentações são de quem cuida do estoque.
create function public.listar_produtos(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cuida boolean := privado.tem_permissao(p_academia, 'loja.gerenciar'); l public.lojas;
begin
  if not coalesce(cuida, false) then perform privado.exigir_permissao(p_academia, 'loja.vender'); end if;
  select * into l from public.lojas where academia_id = p_academia;
  return jsonb_build_object('aberta', l.aberta, 'prazo_dias', l.prazo_dias, 'aviso', l.aviso,
    'produtos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'descricao', p.descricao, 'categoria', p.categoria, 'preco', p.preco, 'avisar_em', p.avisar_em, 'foto', p.foto, 'ativo', p.ativo,
      'variacoes', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'tamanho', v.tamanho, 'cor', v.cor, 'codigo', v.codigo, 'preco', v.preco, 'ativa', v.ativa, 'livre', privado.saldo(v.id), 'separadas', privado.separadas(v.id)) order by v.ordem), '[]') from public.produto_variacoes v where v.produto_id = p.id)) order by p.ativo desc, lower(p.nome)), '[]')
      from public.produtos p where p.academia_id = p_academia and (cuida or p.ativo)));
end $$;
create function public.ver_movimentos(p_produto uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.produtos := privado.produto_para(p_produto);
begin
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (
    select m.id, m.tipo, m.quantidade, m.motivo, m.criado_em as em, v.tamanho, v.cor, d.numero as pedido, (select nome from public.contas where id = m.por) as por
    from public.estoque_movimentos m join public.produto_variacoes v on v.id = m.variacao_id left join public.pedidos d on d.id = m.pedido_id where v.produto_id = p.id order by m.id desc limit 50) x);
end $$;

-- ---------------------------------------------------------------- o que já existia e agora conhece a loja

-- Dívida da loja não impede ninguém de treinar.
create or replace function privado.bloqueado(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cobranca_itens i join public.cobrancas c on c.id = i.cobranca_id and c.situacao = 'aberta' join public.regras_cobranca r on r.academia_id = c.academia_id
    where i.aluno_id = p_aluno and r.bloqueia and c.vencimento + r.bloqueio_dias < privado.hoje(c.academia_id) and not exists (select 1 from public.pedidos d where d.cobranca_id = c.id));
$$;
create or replace function privado.grupo_de(p_tipo public.tipo_aviso) returns public.grupo_aviso
language sql immutable set search_path = '' as $$
  select (case p_tipo::text when 'comunicado' then 'comunicados' when 'graduacao' then 'graduacao' when 'pagamento' then 'pagamentos' when 'vencimento' then 'pagamentos' when 'pedido' then 'pagamentos' else 'aulas' end)::public.grupo_aviso;
$$;

create or replace function public.ver_cobranca(p_cobranca uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.cobrancas; equipe boolean; r public.regras_cobranca;
begin
  select * into c from public.cobrancas where id = p_cobranca;
  equipe := coalesce(privado.tem_permissao(c.academia_id, 'cobrancas.ver'), false);
  if not equipe and not coalesce(privado.paga(c.pagador_id), false) then perform privado.negar(); end if;
  select * into r from public.regras_cobranca where academia_id = c.academia_id;
  return privado.resumo_cobranca(c) || jsonb_build_object('minha', coalesce(privado.paga(c.pagador_id), false), 'equipe', equipe, 'motivo', c.motivo,
    'carencia_ate', case when r.multa_pct + r.juros_mes_pct > 0 then c.vencimento + r.carencia_dias end,
    'pix', case when c.situacao = 'aberta' and r.pix_chave is not null then jsonb_build_object('chave', r.pix_chave, 'nome', r.pix_nome) end,
    'online', privado.online_de(c),
    'pedido', (select jsonb_build_object('id', d.id, 'numero', d.numero) from public.pedidos d where d.cobranca_id = c.id),
    'itens', (select jsonb_agg(jsonb_build_object('aluno', privado.nome_de(i.aluno_id), 'aluno_id', i.aluno_id, 'descricao', i.descricao, 'referencia', i.referencia, 'valor', i.valor, 'desconto', i.desconto) order by privado.nome_de(i.aluno_id)) from public.cobranca_itens i where i.cobranca_id = c.id),
    'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'valor', p.valor, 'multa', p.multa, 'juros', p.juros, 'dispensado', p.dispensado, 'forma', p.forma, 'em', p.em, 'asaas', p.provedor_id is not null, 'estorna_online', equipe and privado.estorna_online(p), 'tarifa', case when equipe then p.tarifa end, 'observacao', case when equipe then p.observacao end, 'por', case when equipe then (select nome from public.contas where id = p.por) end,
        'estornos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', e.tipo, 'valor', e.valor, 'em', e.em, 'motivo', case when equipe then e.motivo end) order by e.criado_em), '[]') from public.estornos e where e.pagamento_id = p.id)) order by p.criado_em desc), '[]')
      from public.pagamentos p where p.cobranca_id = c.id and (equipe or not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'))),
    'comprovantes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'arquivo', x.arquivo, 'situacao', x.situacao, 'motivo', x.motivo, 'em', x.criado_em) order by x.criado_em desc), '[]') from public.comprovantes x where x.cobranca_id = c.id));
end $$;

create or replace function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_graduacoes() || jsonb_build_object('cobrancas', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', c.numero, 'vencimento', c.vencimento, 'valor_centavos', c.valor, 'situacao', c.situacao, 'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('em', g.em, 'valor_centavos', g.valor, 'forma', g.forma)), '[]') from public.pagamentos g where g.cobranca_id = c.id)) order by c.vencimento), '[]')
    from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.academias ac on ac.id = c.academia_id where p.conta_id = (select auth.uid())),
    'cartoes_autorizados', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'bandeira', r.bandeira, 'final', r.final, 'autorizado_em', r.autorizado_em, 'removido_em', r.removido_em) order by r.autorizado_em), '[]')
    from public.cartoes_salvos r join public.pessoas p on p.id = r.pessoa_id join public.academias ac on ac.id = r.academia_id where p.conta_id = (select auth.uid())),
    'avisos_recebidos', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'titulo', a.titulo, 'texto', a.texto, 'em', a.criado_em, 'lido_em', a.lido_em) order by a.id), '[]')
    from public.avisos a join public.academias ac on ac.id = a.academia_id where a.conta_id = (select auth.uid())),
    -- De cada um e das crianças de quem cuida: a conversa foi com o responsável.
    'contatos_da_academia', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'aluno', privado.nome_de(p.id), 'em', k.em, 'canal', k.canal, 'resultado', k.resultado, 'observacao', k.observacao) order by k.em), '[]')
    from public.contatos_retencao k join public.pessoas p on p.id = k.aluno_id join public.academias ac on ac.id = k.academia_id where (p.conta_id = (select auth.uid()) and not privado.menor(p.id)) or privado.cuida(p.id)),
    'escolhas_de_aviso', (select coalesce(jsonb_agg(jsonb_build_object('assunto', grupo, 'canal', canal, 'ligado', ligado)), '[]') from public.preferencias_contato where conta_id = (select auth.uid())),
    'celulares_com_notificacao', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'sistema', plataforma, 'visto_em', visto_em)), '[]') from public.aparelhos_push where conta_id = (select auth.uid())),
    'mensagens_enviadas', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'canal', m.canal, 'em', m.enviada_em) order by m.id), '[]') from public.mensagens m join public.academias ac on ac.id = m.academia_id where m.conta_id = (select auth.uid()) and m.situacao = 'enviada'),
    'pedidos_da_loja', (select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', d.numero, 'para', privado.nome_de(d.aluno_id), 'em', d.criado_em, 'situacao', d.situacao, 'itens', (select jsonb_agg(jsonb_build_object('produto', i.nome, 'tamanho', i.tamanho, 'cor', i.cor, 'quantidade', i.quantidade, 'preco_centavos', i.preco)) from public.pedido_itens i where i.pedido_id = d.id)) order by d.criado_em), '[]')
    from public.pedidos d join public.pessoas p on p.id = d.pagador_id join public.academias ac on ac.id = d.academia_id where p.conta_id = (select auth.uid())));
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text),
  privado.envia_comprovante(text), privado.le_comprovante(text, text), privado.apaga_comprovante(text, text),
  privado.usa_arquivo_despesa(text), privado.apaga_arquivo_despesa(text) to authenticated;
-- Além da conferência dentro de cada uma, as funções de servidor nem ficam ao alcance do app.
do $$
declare f record;
begin
  for f in select oid::regprocedure as n from pg_proc where pronamespace = 'public'::regnamespace and proname like 'servidor\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.n);
    execute format('grant execute on function %s to service_role', f.n);
  end loop;
end $$;
