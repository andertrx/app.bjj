-- Fase 4.1: planos, contratos, descontos, cobranças, recebimento manual, comprovantes, estorno, multa, juros e bloqueio.
-- Dinheiro em centavos inteiros. Nenhum dado de cartão passa por aqui. A baixa pelo provedor entra na etapa 4.3.

create extension if not exists pg_cron;

create type public.situacao_cobranca as enum ('aberta', 'paga', 'cancelada', 'estornada_parcial', 'estornada', 'contestada');
create type public.forma_pagamento as enum ('dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'boleto', 'transferencia');
create type public.tipo_desconto as enum ('percentual', 'valor');
create type public.regra_desconto as enum ('manual', 'familia'); -- familia: a partir do segundo aluno do mesmo pagador
create type public.situacao_comprovante as enum ('enviado', 'aprovado', 'recusado');
create type public.tipo_estorno as enum ('devolucao', 'engano'); -- engano: o dinheiro não entrou, e a cobrança volta a ficar aberta

create table public.regras_cobranca (
  academia_id uuid primary key references public.academias (id),
  -- Nascem desligados: só valem se estiverem no contrato da academia com o aluno.
  multa_pct numeric(4, 2) not null default 0 check (multa_pct between 0 and 2),
  juros_mes_pct numeric(4, 2) not null default 0 check (juros_mes_pct between 0 and 1),
  carencia_dias smallint not null default 0 check (carencia_dias between 0 and 30),
  gerar_antes_dias smallint not null default 10 check (gerar_antes_dias between 1 and 28),
  bloqueia boolean not null default false,
  bloqueio_dias smallint not null default 15 check (bloqueio_dias between 1 and 90),
  junta_familia boolean not null default false,
  pix_chave text check (char_length(pix_chave) between 5 and 140),
  pix_nome text check (char_length(pix_nome) between 2 and 120)
);

create table public.planos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  valor integer not null check (valor between 100 and 10000000),
  meses smallint not null default 1 check (meses in (1, 3, 6, 12)),
  limite_semana smallint check (limite_semana between 1 and 14),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (academia_id, id)
);
create unique index plano_nome on public.planos (academia_id, lower(btrim(nome))) where ativo;

create table public.descontos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  tipo public.tipo_desconto not null,
  valor integer not null check (valor between 1 and 10000000), -- percentual em centésimos: 1000 = 10%
  regra public.regra_desconto not null default 'manual',
  ativo boolean not null default true,
  check (tipo = 'valor' or valor <= 10000),
  unique (academia_id, id)
);
create unique index um_desconto_familia on public.descontos (academia_id) where regra = 'familia' and ativo;

create table public.contratos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  aluno_id uuid not null,
  plano_id uuid not null,
  pagador_id uuid not null,
  -- Cópias do plano na contratação: reajustar o plano não muda quem já assinou.
  valor integer not null check (valor between 100 and 10000000),
  meses smallint not null check (meses in (1, 3, 6, 12)),
  dia smallint not null check (dia between 1 and 28),
  inicio date not null,
  proximo date not null,
  fim date,
  fim_motivo text check (char_length(fim_motivo) <= 300),
  criado_em timestamptz not null default now(),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, plano_id) references public.planos (academia_id, id),
  foreign key (academia_id, pagador_id) references public.pessoas (academia_id, id),
  unique (academia_id, id)
);
create unique index um_contrato_ativo on public.contratos (aluno_id) where fim is null;
create index on public.contratos (academia_id, proximo) where fim is null;
create index on public.contratos (pagador_id);

create table public.contrato_descontos (
  academia_id uuid not null,
  contrato_id uuid not null,
  desconto_id uuid not null,
  ate date, -- nulo: enquanto durar o contrato
  primary key (contrato_id, desconto_id),
  foreign key (academia_id, contrato_id) references public.contratos (academia_id, id) on delete cascade,
  foreign key (academia_id, desconto_id) references public.descontos (academia_id, id)
);

create table public.cobrancas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  numero integer not null,
  pagador_id uuid not null,
  vencimento date not null,
  valor integer not null check (valor > 0),
  situacao public.situacao_cobranca not null default 'aberta',
  automatica boolean not null default false,
  motivo text check (char_length(motivo) <= 300), -- do cancelamento
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, pagador_id) references public.pessoas (academia_id, id),
  unique (academia_id, id),
  unique (academia_id, numero)
);
create index on public.cobrancas (academia_id, situacao, vencimento);
create index on public.cobrancas (pagador_id);

create table public.cobranca_itens (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  cobranca_id uuid not null,
  aluno_id uuid not null,
  contrato_id uuid,
  referencia date, -- primeiro dia do mês cobrado
  descricao text not null check (char_length(btrim(descricao)) between 2 and 120),
  valor integer not null check (valor > 0),
  desconto integer not null default 0 check (desconto between 0 and valor),
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, contrato_id) references public.contratos (academia_id, id),
  check ((contrato_id is null) = (referencia is null)),
  unique (contrato_id, referencia) -- a mesma mensalidade nunca sai duas vezes
);
create index on public.cobranca_itens (cobranca_id);
create index on public.cobranca_itens (aluno_id);

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  cobranca_id uuid not null,
  valor integer not null check (valor > 0), -- o que entrou: cobrança + multa + juros
  multa integer not null default 0 check (multa >= 0),
  juros integer not null default 0 check (juros >= 0),
  dispensado integer not null default 0 check (dispensado >= 0), -- multa e juros que a academia abriu mão
  forma public.forma_pagamento not null,
  em date not null,
  observacao text check (char_length(observacao) <= 300),
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id),
  unique (academia_id, id)
);
create index on public.pagamentos (academia_id, em);
create index on public.pagamentos (cobranca_id);

create table public.estornos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  pagamento_id uuid not null,
  tipo public.tipo_estorno not null,
  valor integer not null check (valor > 0),
  em date not null,
  motivo text not null check (char_length(btrim(motivo)) between 5 and 300),
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (academia_id, pagamento_id) references public.pagamentos (academia_id, id)
);
create index on public.estornos (academia_id, em);
create index on public.estornos (pagamento_id);

create table public.comprovantes (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  cobranca_id uuid not null,
  arquivo text not null unique,
  situacao public.situacao_comprovante not null default 'enviado',
  motivo text check (char_length(motivo) <= 300),
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  avaliado_por uuid references public.contas (id) on delete set null,
  avaliado_em timestamptz,
  foreign key (academia_id, cobranca_id) references public.cobrancas (academia_id, id)
);
create unique index um_comprovante_esperando on public.comprovantes (cobranca_id) where situacao = 'enviado';
create index on public.comprovantes (academia_id) where situacao = 'enviado';

do $$
declare t text;
begin
  foreach t in array array['regras_cobranca', 'planos', 'descontos', 'contratos', 'contrato_descontos', 'cobrancas', 'cobranca_itens', 'pagamentos', 'estornos', 'comprovantes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Dinheiro que entrou ou saiu não se apaga nem se altera. A única mudança aceita é a conta de quem registrou deixar de existir.
create function privado.so_inclui() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.por is null and to_jsonb(new) - 'por' = to_jsonb(old) - 'por' then return new; end if;
  raise exception 'Registro financeiro não pode ser alterado.' using errcode = '42501';
end $$;
create trigger so_inclui before update or delete on public.pagamentos for each row execute function privado.so_inclui();
create trigger so_inclui before update or delete on public.estornos for each row execute function privado.so_inclui();
create trigger auditar after insert or update or delete on public.planos for each row execute function privado.auditar();
create trigger auditar after insert or update or delete on public.descontos for each row execute function privado.auditar();
create trigger auditar after update on public.regras_cobranca for each row execute function privado.auditar();

insert into public.regras_cobranca (academia_id) select id from public.academias;
create function privado.nova_academia_financeiro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.regras_cobranca (academia_id) values (new.id);
  return null;
end $$;
create trigger nova_academia_financeiro after insert on public.academias for each row execute function privado.nova_academia_financeiro();

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('financeiro.ver', 'Financeiro', 'Ver o resumo financeiro', 'Recebido, previsto e atrasado do mês', 50),
  ('financeiro.planos', 'Financeiro', 'Planos, descontos e regras de cobrança', 'Criar e mudar valores, multa, juros e bloqueio', 51),
  ('financeiro.contratos', 'Financeiro', 'Aplicar plano e desconto a um aluno', 'Define quanto cada aluno paga', 52),
  ('cobrancas.ver', 'Financeiro', 'Ver e criar cobranças', 'Mensalidades e cobranças avulsas', 53),
  ('cobrancas.receber', 'Financeiro', 'Receber e avaliar comprovantes', 'Dá baixa em dinheiro, Pix, cartão e transferência', 54),
  ('cobrancas.cancelar', 'Financeiro', 'Cancelar cobrança', 'Com motivo, que fica guardado', 55),
  ('cobrancas.estornar', 'Financeiro', 'Estornar pagamento', 'Devolver dinheiro ou desfazer uma baixa errada', 56);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'financeiro.ver', 'sempre'), ('gestor', 'financeiro.ver', 'ligada'),
  ('dono', 'financeiro.planos', 'sempre'), ('gestor', 'financeiro.planos', 'ligada'),
  ('dono', 'financeiro.contratos', 'sempre'), ('gestor', 'financeiro.contratos', 'ligada'), ('recepcao', 'financeiro.contratos', 'desligada'),
  ('dono', 'cobrancas.ver', 'sempre'), ('gestor', 'cobrancas.ver', 'ligada'), ('recepcao', 'cobrancas.ver', 'ligada'),
  ('dono', 'cobrancas.receber', 'sempre'), ('gestor', 'cobrancas.receber', 'ligada'), ('recepcao', 'cobrancas.receber', 'desligada'),
  ('dono', 'cobrancas.cancelar', 'sempre'), ('gestor', 'cobrancas.cancelar', 'ligada'), ('recepcao', 'cobrancas.cancelar', 'desligada'),
  ('dono', 'cobrancas.estornar', 'sempre'), ('gestor', 'cobrancas.estornar', 'desligada');

-- ---------------------------------------------------------------- regras internas

create function privado.nome_de(p_pessoa uuid) returns text
language sql stable security definer set search_path = '' as $$ select coalesce(nome_social, nome) from public.pessoas where id = p_pessoa $$;

-- O limite da ficha vale por cima do limite do plano.
create function privado.limite_de(p_aluno uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(a.limite_semana, (select p.limite_semana from public.contratos c join public.planos p on p.id = c.plano_id where c.aluno_id = a.id and c.fim is null)) from public.alunos a where a.id = p_aluno;
$$;

create function privado.bloqueado(p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cobranca_itens i join public.cobrancas c on c.id = i.cobranca_id and c.situacao = 'aberta' join public.regras_cobranca r on r.academia_id = c.academia_id
    where i.aluno_id = p_aluno and r.bloqueia and c.vencimento + r.bloqueio_dias < privado.hoje(c.academia_id));
$$;

-- Multa uma vez, juros simples por dia. Dentro da carência não há nada; depois dela, conta desde o vencimento.
create function privado.encargos(c public.cobrancas, p_em date, out multa integer, out juros integer)
language plpgsql stable security definer set search_path = '' as $$
declare r public.regras_cobranca; dias integer := p_em - c.vencimento;
begin
  select * into r from public.regras_cobranca where academia_id = c.academia_id;
  multa := 0; juros := 0;
  if c.situacao = 'aberta' and dias > r.carencia_dias then
    multa := round(c.valor * r.multa_pct / 100);
    juros := round(c.valor * r.juros_mes_pct / 100 / 30 * dias);
  end if;
end $$;

-- Desconto de um contrato numa data. Nunca passa do valor.
create function privado.desconto_de(c public.contratos, p_em date) returns integer
language sql stable security definer set search_path = '' as $$
  select least(c.valor, coalesce(sum(case d.tipo when 'percentual' then round(c.valor * d.valor / 10000.0) else d.valor end), 0))::int
  from public.descontos d where d.academia_id = c.academia_id and (
    exists (select 1 from public.contrato_descontos x where x.contrato_id = c.id and x.desconto_id = d.id and (x.ate is null or p_em <= x.ate))
    or (d.regra = 'familia' and d.ativo and exists (
      -- O de maior valor paga inteiro; no empate, o contrato mais antigo. Os demais têm o desconto.
      select 1 from public.contratos o join public.alunos oa on oa.id = o.aluno_id and oa.situacao = 'ativo'
      where o.academia_id = c.academia_id and o.pagador_id = c.pagador_id and o.fim is null and o.id <> c.id and (o.valor, c.criado_em, c.id) > (c.valor, o.criado_em, o.id))));
$$;

create function privado.nova_cobranca(p_academia uuid, p_pagador uuid, p_vencimento date, p_valor integer, p_automatica boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare id_novo uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('cobrancas:' || p_academia, 0));
  insert into public.cobrancas (academia_id, numero, pagador_id, vencimento, valor, automatica, por)
  values (p_academia, coalesce((select max(numero) from public.cobrancas where academia_id = p_academia), 0) + 1, p_pagador, p_vencimento, p_valor, p_automatica, case when not p_automatica then auth.uid() end) returning id into id_novo;
  return id_novo;
end $$;

-- Pode rodar quantas vezes for: cada mensalidade sai uma vez só.
create function privado.gerar_cobrancas(p_academia uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare r public.regras_cobranca; c public.contratos; plano text; hj date := privado.hoje(p_academia); d integer; cob uuid; n integer := 0; sit public.situacao_aluno; ref date;
begin
  perform pg_advisory_xact_lock(hashtextextended('cobrancas:' || p_academia, 0));
  select * into r from public.regras_cobranca where academia_id = p_academia;
  loop
    select * into c from public.contratos where academia_id = p_academia and fim is null and proximo <= hj + r.gerar_antes_dias order by proximo, valor desc, criado_em limit 1 for update;
    exit when c.id is null;
    select situacao into sit from public.alunos where id = c.aluno_id;
    ref := date_trunc('month', c.proximo)::date;
    d := privado.desconto_de(c, c.proximo);
    -- Trancado não paga, e bolsa integral não gera cobrança de zero.
    if sit = 'ativo' and d < c.valor and not exists (select 1 from public.cobranca_itens where contrato_id = c.id and referencia = ref) then
      select nome into plano from public.planos where id = c.plano_id;
      cob := null;
      if r.junta_familia then
        select x.id into cob from public.cobrancas x where x.academia_id = p_academia and x.pagador_id = c.pagador_id and x.vencimento = c.proximo and x.automatica and x.situacao = 'aberta'
          and not exists (select 1 from public.comprovantes where cobranca_id = x.id and situacao = 'enviado') for update;
      end if;
      if cob is null then cob := privado.nova_cobranca(p_academia, c.pagador_id, c.proximo, c.valor - d, true); n := n + 1;
      else update public.cobrancas set valor = valor + c.valor - d where id = cob; end if;
      insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, contrato_id, referencia, descricao, valor, desconto) values (p_academia, cob, c.aluno_id, c.id, ref, plano, c.valor, d);
    end if;
    update public.contratos set proximo = make_date(extract(year from c.proximo + make_interval(months => c.meses))::int, extract(month from c.proximo + make_interval(months => c.meses))::int, c.dia) where id = c.id;
  end loop;
  return n;
end $$;

-- De hora em hora, porque cada academia tem o próprio fuso. Erro em uma não para as outras.
create function privado.gerar_todas() returns void
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  for a in select id from public.academias where situacao = 'ativa' loop
    begin
      perform privado.gerar_cobrancas(a);
    exception when others then raise warning 'cobranças da academia %: %', a, sqlerrm;
    end;
  end loop;
end $$;
select cron.schedule('gerar-cobrancas', '7 * * * *', 'select privado.gerar_todas()');

create function privado.encerrar_ao_inativar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.contratos set fim = privado.hoje(new.academia_id), fim_motivo = 'Matrícula inativada' where aluno_id = new.id and fim is null;
  return null;
end $$;
create trigger encerrar_ao_inativar after update of situacao on public.alunos for each row when (new.situacao = 'inativo' and old.situacao <> 'inativo') execute function privado.encerrar_ao_inativar();

-- Quem pagou fica no registro financeiro só com o nome. Contato, CPF e acesso saem.
create function privado.guarda_pagador() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.contratos where pagador_id = old.id and fim is null) then raise exception 'Esta pessoa paga um plano ativo. Troque o pagador antes.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.contratos where pagador_id = old.id) and not exists (select 1 from public.cobrancas where pagador_id = old.id) then return old; end if;
  delete from public.pessoa_privado where pessoa_id = old.id;
  delete from public.convites_pessoa where pessoa_id = old.id;
  update public.pessoas set conta_id = null, nome_social = null, nascimento = null, foto = null where id = old.id;
  return null;
end $$;
create trigger guarda_pagador before delete on public.pessoas for each row execute function privado.guarda_pagador();
-- Retirar o responsável que paga deixaria o contrato sem dono, mesmo que a pessoa continue existindo.
create function privado.responsavel_que_paga() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.contratos where pagador_id = old.responsavel_id and aluno_id = old.aluno_id and fim is null) then raise exception 'Esta pessoa paga o plano do aluno. Troque o pagador antes.' using errcode = 'P0001'; end if;
  return old;
end $$;
create trigger responsavel_que_paga before delete on public.responsabilidades for each row execute function privado.responsavel_que_paga();

-- ---------------------------------------------------------------- planos, descontos e regras

create function public.ver_planos(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if (privado.tem_permissao(p_academia, 'financeiro.planos') or privado.tem_permissao(p_academia, 'financeiro.contratos') or privado.tem_permissao(p_academia, 'cobrancas.ver')) is not true then perform privado.negar(); end if;
  return jsonb_build_object(
    'planos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'valor', p.valor, 'meses', p.meses, 'limite_semana', p.limite_semana, 'ativo', p.ativo,
      'alunos', (select count(*) from public.contratos c where c.plano_id = p.id and c.fim is null)) order by p.ativo desc, p.valor, p.nome), '[]') from public.planos p where p.academia_id = p_academia),
    'descontos', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'tipo', d.tipo, 'valor', d.valor, 'regra', d.regra, 'ativo', d.ativo) order by d.ativo desc, d.nome), '[]') from public.descontos d where d.academia_id = p_academia));
end $$;

create function public.salvar_plano(p_academia uuid, p_plano uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.planos');
  if p_plano is null then
    insert into public.planos (academia_id, nome, valor, meses, limite_semana) values (p_academia, btrim(p ->> 'nome'), (p ->> 'valor')::int, (p ->> 'meses')::smallint, (p ->> 'limite_semana')::smallint) returning id into x;
  else
    update public.planos set nome = btrim(p ->> 'nome'), valor = (p ->> 'valor')::int, meses = (p ->> 'meses')::smallint, limite_semana = (p ->> 'limite_semana')::smallint, ativo = (p ->> 'ativo')::boolean
      where id = p_plano and academia_id = p_academia returning id into x;
    if x is null then perform privado.negar(); end if;
  end if;
  return x;
end $$;

create function public.salvar_desconto(p_academia uuid, p_desconto uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.planos');
  if (p ->> 'regra') = 'familia' and (p ->> 'ativo')::boolean and exists (select 1 from public.descontos where academia_id = p_academia and regra = 'familia' and ativo and id is distinct from p_desconto) then
    raise exception 'Já existe um desconto família ativo. Edite ou desative o outro.' using errcode = 'P0001';
  end if;
  if p_desconto is null then
    insert into public.descontos (academia_id, nome, tipo, valor, regra) values (p_academia, btrim(p ->> 'nome'), (p ->> 'tipo')::public.tipo_desconto, (p ->> 'valor')::int, (p ->> 'regra')::public.regra_desconto) returning id into x;
  else
    update public.descontos set nome = btrim(p ->> 'nome'), tipo = (p ->> 'tipo')::public.tipo_desconto, valor = (p ->> 'valor')::int, regra = (p ->> 'regra')::public.regra_desconto, ativo = (p ->> 'ativo')::boolean
      where id = p_desconto and academia_id = p_academia returning id into x;
    if x is null then perform privado.negar(); end if;
  end if;
  return x;
end $$;

create function public.ver_regras_cobranca(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.planos');
  return (select to_jsonb(r) - 'academia_id' from public.regras_cobranca r where academia_id = p_academia);
end $$;
create function public.salvar_regras_cobranca(p_academia uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.planos');
  update public.regras_cobranca set multa_pct = (p ->> 'multa_pct')::numeric, juros_mes_pct = (p ->> 'juros_mes_pct')::numeric, carencia_dias = (p ->> 'carencia_dias')::smallint, gerar_antes_dias = (p ->> 'gerar_antes_dias')::smallint,
    bloqueia = (p ->> 'bloqueia')::boolean, bloqueio_dias = (p ->> 'bloqueio_dias')::smallint, junta_familia = (p ->> 'junta_familia')::boolean, pix_chave = nullif(btrim(p ->> 'pix_chave'), ''), pix_nome = nullif(btrim(p ->> 'pix_nome'), '')
    where academia_id = p_academia;
  perform privado.gerar_cobrancas(p_academia);
end $$;

-- ---------------------------------------------------------------- contrato do aluno

create function privado.resumo_cobranca(c public.cobrancas) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'numero', c.numero, 'pagador', privado.nome_de(c.pagador_id), 'vencimento', c.vencimento, 'valor', c.valor, 'multa', e.multa, 'juros', e.juros,
    'situacao', case when c.situacao = 'aberta' and c.vencimento < privado.hoje(c.academia_id) then 'atrasada' else c.situacao::text end,
    'alunos', (select jsonb_agg(distinct privado.nome_de(i.aluno_id)) from public.cobranca_itens i where i.cobranca_id = c.id),
    'descricao', (select string_agg(distinct i.descricao, ', ') from public.cobranca_itens i where i.cobranca_id = c.id),
    'comprovante', exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado'),
    'pago_em', case when c.situacao in ('paga', 'estornada', 'estornada_parcial', 'contestada') then (select p.em from public.pagamentos p where p.cobranca_id = c.id order by p.criado_em desc limit 1) end)
  from privado.encargos(c, privado.hoje(c.academia_id)) e;
$$;

create function public.ver_financeiro_aluno(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'cobrancas.ver');
begin
  return jsonb_build_object(
    'contrato', (select jsonb_build_object('id', c.id, 'plano', c.plano_id, 'plano_nome', p.nome, 'pagador', c.pagador_id, 'pagador_nome', privado.nome_de(c.pagador_id), 'valor', c.valor, 'meses', c.meses, 'dia', c.dia, 'inicio', c.inicio, 'proximo', c.proximo,
        'desconto', privado.desconto_de(c, c.proximo),
        'descontos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.desconto_id, 'ate', x.ate)), '[]') from public.contrato_descontos x where x.contrato_id = c.id))
      from public.contratos c join public.planos p on p.id = c.plano_id where c.aluno_id = a.id and c.fim is null),
    'pagadores', (select coalesce(jsonb_agg(to_jsonb(q) order by q.financeiro desc, q.nome), '[]') from (
      select a.id, privado.nome_de(a.id) as nome, true as financeiro where not privado.menor(a.id)
      union all select r.responsavel_id, privado.nome_de(r.responsavel_id), r.financeiro from public.responsabilidades r where r.aluno_id = a.id) q),
    'bloqueado', privado.bloqueado(a.id),
    'cobrancas', (select coalesce(jsonb_agg(privado.resumo_cobranca(c) order by c.vencimento desc, c.numero desc), '[]') from (
      select c.* from public.cobrancas c where c.academia_id = a.academia_id and exists (select 1 from public.cobranca_itens i where i.cobranca_id = c.id and i.aluno_id = a.id) order by c.vencimento desc, c.numero desc limit 24) c));
end $$;

-- Sem contrato ativo, cria. Com contrato, muda o que foi combinado; cobranças já geradas não mudam.
create function public.salvar_contrato(p_aluno uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'financeiro.contratos'); c public.contratos; pl public.planos; pag uuid := (p ->> 'pagador')::uuid; prox date := (p ->> 'proximo')::date; hj date := privado.hoje(a.academia_id);
begin
  perform 1 from public.alunos where id = a.id for no key update;
  if a.situacao = 'inativo' then raise exception 'A matrícula está inativa. Reative antes de aplicar um plano.' using errcode = 'P0001'; end if;
  select * into c from public.contratos where aluno_id = a.id and fim is null for update;
  select * into pl from public.planos where id = (p ->> 'plano')::uuid and academia_id = a.academia_id and (ativo or id = c.plano_id);
  if pl.id is null then raise exception 'Escolha um plano ativo.' using errcode = 'P0001'; end if;
  if pag is null or not ((pag = a.id and not privado.menor(a.id)) or exists (select 1 from public.responsabilidades where aluno_id = a.id and responsavel_id = pag)) then
    raise exception 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.' using errcode = 'P0001';
  end if;
  if prox is null or prox < hj - 31 or prox > hj + 400 then raise exception 'Confira a data do próximo vencimento.' using errcode = 'P0001'; end if;
  if extract(day from prox) > 28 then raise exception 'Escolha um vencimento entre os dias 1 e 28.' using errcode = 'P0001'; end if;
  if c.id is null then
    insert into public.contratos (academia_id, aluno_id, plano_id, pagador_id, valor, meses, dia, inicio, proximo)
    values (a.academia_id, a.id, pl.id, pag, (p ->> 'valor')::int, pl.meses, extract(day from prox)::smallint, hj, prox) returning * into c;
    perform privado.registrar(a.academia_id, 'contratos', 'insert', a.id::text, jsonb_build_object('plano', pl.nome, 'valor', c.valor));
  else
    if exists (select 1 from public.cobranca_itens where contrato_id = c.id and referencia = date_trunc('month', prox)::date) then raise exception 'A mensalidade desse mês já foi gerada. Escolha um mês seguinte.' using errcode = 'P0001'; end if;
    update public.contratos set plano_id = pl.id, pagador_id = pag, valor = (p ->> 'valor')::int, meses = pl.meses, dia = extract(day from prox)::smallint, proximo = prox where id = c.id;
    perform privado.registrar(a.academia_id, 'contratos', 'update', a.id::text, jsonb_build_object('plano', pl.nome, 'valor', (p ->> 'valor')::int, 'valor_antes', c.valor));
  end if;
  delete from public.contrato_descontos where contrato_id = c.id;
  insert into public.contrato_descontos (academia_id, contrato_id, desconto_id, ate)
    select a.academia_id, c.id, d.id, x.ate from jsonb_to_recordset(coalesce(p -> 'descontos', '[]')) x(id uuid, ate date) join public.descontos d on d.id = x.id and d.academia_id = a.academia_id and d.regra = 'manual';
  perform privado.gerar_cobrancas(a.academia_id);
  return c.id;
end $$;

create function public.encerrar_contrato(p_aluno uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'financeiro.contratos');
begin
  update public.contratos set fim = privado.hoje(a.academia_id), fim_motivo = nullif(btrim(p_motivo), '') where aluno_id = a.id and fim is null;
  if found then perform privado.registrar(a.academia_id, 'contratos', 'delete', a.id::text, '{}'); end if;
end $$;

-- ---------------------------------------------------------------- cobranças

create function public.criar_cobranca(p_aluno uuid, p_pagador uuid, p_vencimento date, p_descricao text, p_valor integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.alunos := privado.aluno_para(p_aluno, 'cobrancas.ver'); cob uuid;
begin
  if p_pagador is null or not ((p_pagador = a.id and not privado.menor(a.id)) or exists (select 1 from public.responsabilidades where aluno_id = a.id and responsavel_id = p_pagador)) then
    raise exception 'Quem paga precisa ser o próprio aluno adulto ou um responsável dele.' using errcode = 'P0001';
  end if;
  if p_vencimento is null or p_vencimento < privado.hoje(a.academia_id) then raise exception 'O vencimento não pode ser no passado.' using errcode = 'P0001'; end if;
  if p_valor is null or p_valor not between 100 and 10000000 then raise exception 'Informe um valor a partir de R$ 1,00.' using errcode = 'P0001'; end if;
  cob := privado.nova_cobranca(a.academia_id, p_pagador, p_vencimento, p_valor, false);
  insert into public.cobranca_itens (academia_id, cobranca_id, aluno_id, descricao, valor) values (a.academia_id, cob, a.id, btrim(p_descricao), p_valor);
  perform privado.registrar(a.academia_id, 'cobrancas', 'insert', p_pagador::text, jsonb_build_object('valor', p_valor, 'descricao', btrim(p_descricao)));
  return cob;
end $$;

create function public.listar_cobrancas(p_academia uuid, p_grupo text default 'atrasadas', p_busca text default '', p_pular integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b text := lower(extensions.unaccent(btrim(coalesce(p_busca, '')))); hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'cobrancas.ver');
  return (
    with todas as (
      select c, c.vencimento, c.numero, c.valor, exists (select 1 from public.comprovantes x where x.cobranca_id = c.id and x.situacao = 'enviado') as esperando,
        case when c.situacao = 'aberta' then case when c.vencimento < hj then 'atrasadas' else 'abertas' end when c.situacao = 'cancelada' then 'canceladas' else 'pagas' end as grupo
      from public.cobrancas c where c.academia_id = p_academia and (b = '' or c.numero::text = b or position(b in lower(extensions.unaccent(privado.nome_de(c.pagador_id)))) > 0
        or exists (select 1 from public.cobranca_itens i where i.cobranca_id = c.id and position(b in lower(extensions.unaccent(privado.nome_de(i.aluno_id)))) > 0))
    ), pagina as (
      select * from todas where case when p_grupo = 'comprovantes' then esperando else grupo = p_grupo end
      order by case when grupo in ('atrasadas', 'abertas') then vencimento end, vencimento desc, numero desc limit 50 offset greatest(p_pular, 0)
    )
    select jsonb_build_object('contagem', (select jsonb_build_object('atrasadas', count(*) filter (where grupo = 'atrasadas'), 'abertas', count(*) filter (where grupo = 'abertas'), 'pagas', count(*) filter (where grupo = 'pagas'),
        'canceladas', count(*) filter (where grupo = 'canceladas'), 'comprovantes', count(*) filter (where esperando)) from todas),
      'cobrancas', (select coalesce(jsonb_agg(privado.resumo_cobranca(c) order by case when grupo in ('atrasadas', 'abertas') then vencimento end, vencimento desc, numero desc), '[]') from pagina)));
end $$;

create function privado.paga(p_pagador uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pessoas where id = p_pagador and conta_id = (select auth.uid()) and privado.eh_membro(academia_id));
$$;
create function privado.cobranca_para(p_cobranca uuid, p_permissao text) returns public.cobrancas
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas;
begin
  select * into c from public.cobrancas where id = p_cobranca;
  if c.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(c.academia_id, p_permissao);
  select * into c from public.cobrancas where id = p_cobranca for update;
  return c;
end $$;

create function public.ver_cobranca(p_cobranca uuid) returns jsonb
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
    'itens', (select jsonb_agg(jsonb_build_object('aluno', privado.nome_de(i.aluno_id), 'aluno_id', i.aluno_id, 'descricao', i.descricao, 'referencia', i.referencia, 'valor', i.valor, 'desconto', i.desconto) order by privado.nome_de(i.aluno_id)) from public.cobranca_itens i where i.cobranca_id = c.id),
    'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'valor', p.valor, 'multa', p.multa, 'juros', p.juros, 'dispensado', p.dispensado, 'forma', p.forma, 'em', p.em, 'observacao', case when equipe then p.observacao end, 'por', case when equipe then (select nome from public.contas where id = p.por) end,
        'estornos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', e.tipo, 'valor', e.valor, 'em', e.em, 'motivo', case when equipe then e.motivo end) order by e.criado_em), '[]') from public.estornos e where e.pagamento_id = p.id)) order by p.criado_em desc), '[]')
      from public.pagamentos p where p.cobranca_id = c.id and (equipe or not exists (select 1 from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'))),
    'comprovantes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'arquivo', x.arquivo, 'situacao', x.situacao, 'motivo', x.motivo, 'em', x.criado_em) order by x.criado_em desc), '[]') from public.comprovantes x where x.cobranca_id = c.id));
end $$;

create function public.minhas_cobrancas(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  return (select coalesce(jsonb_agg(privado.resumo_cobranca(c) order by (c.situacao = 'aberta') desc, case when c.situacao = 'aberta' then c.vencimento end, c.vencimento desc), '[]') from (
    select c.* from public.cobrancas c join public.pessoas p on p.id = c.pagador_id where c.academia_id = p_academia and p.conta_id = auth.uid() and c.situacao <> 'cancelada'
    order by (c.situacao = 'aberta') desc, c.vencimento desc limit 60) c);
end $$;

create function privado.baixar(c public.cobrancas, p_forma public.forma_pagamento, p_em date, p_dispensar boolean, p_observacao text) returns void
language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if c.situacao <> 'aberta' then raise exception 'Esta cobrança já foi %.', case when c.situacao = 'cancelada' then 'cancelada' else 'paga' end using errcode = 'P0001'; end if;
  if p_em is null or p_em > privado.hoje(c.academia_id) then raise exception 'A data do pagamento não pode ser no futuro.' using errcode = 'P0001'; end if;
  if p_em < (c.criado_em at time zone (select fuso from public.academias where id = c.academia_id))::date - 60 then raise exception 'Confira a data do pagamento.' using errcode = 'P0001'; end if;
  select * into e from privado.encargos(c, p_em);
  insert into public.pagamentos (academia_id, cobranca_id, valor, multa, juros, dispensado, forma, em, observacao, por)
  values (c.academia_id, c.id, c.valor + case when p_dispensar then 0 else e.multa + e.juros end, case when p_dispensar then 0 else e.multa end, case when p_dispensar then 0 else e.juros end, case when p_dispensar then e.multa + e.juros else 0 end, p_forma, p_em, nullif(btrim(p_observacao), ''), auth.uid());
  update public.cobrancas set situacao = 'paga' where id = c.id;
  perform privado.registrar(c.academia_id, 'pagamentos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', c.valor + case when p_dispensar then 0 else e.multa + e.juros end, 'forma', p_forma, 'dispensado', case when p_dispensar then e.multa + e.juros else 0 end));
end $$;

create function public.receber_cobranca(p_cobranca uuid, p_forma public.forma_pagamento, p_em date, p_dispensar boolean default false, p_observacao text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.receber');
begin
  if exists (select 1 from public.comprovantes where cobranca_id = c.id and situacao = 'enviado') then raise exception 'Há um comprovante esperando. Aprove ou recuse antes.' using errcode = 'P0001'; end if;
  perform privado.baixar(c, p_forma, p_em, coalesce(p_dispensar, false), p_observacao);
end $$;

create function public.cancelar_cobranca(p_cobranca uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.cancelar');
begin
  if c.situacao <> 'aberta' then raise exception 'Só dá para cancelar uma cobrança em aberto.' using errcode = 'P0001'; end if;
  if char_length(coalesce(btrim(p_motivo), '')) < 5 then raise exception 'Escreva o motivo do cancelamento.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.comprovantes where cobranca_id = c.id and situacao = 'enviado') then raise exception 'Há um comprovante esperando. Aprove ou recuse antes.' using errcode = 'P0001'; end if;
  update public.cobrancas set situacao = 'cancelada', motivo = btrim(p_motivo) where id = c.id;
  perform privado.registrar(c.academia_id, 'cobrancas', 'delete', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', c.valor));
end $$;

create function public.estornar_cobranca(p_cobranca uuid, p_tipo public.tipo_estorno, p_valor integer, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.estornar'); p public.pagamentos; ja integer; v integer;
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
  update public.cobrancas set situacao = (case when p_tipo = 'engano' then 'aberta' when ja + v = p.valor then 'estornada' else 'estornada_parcial' end)::public.situacao_cobranca where id = c.id;
  perform privado.registrar(c.academia_id, 'estornos', 'insert', c.pagador_id::text, jsonb_build_object('numero', c.numero, 'valor', v, 'tipo', p_tipo));
end $$;

-- ---------------------------------------------------------------- comprovantes
-- Arquivos em <academia>/<cobrança>/<nome>, num balde separado do dos alunos.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

create function privado.cobranca_do_arquivo(p_nome text) returns public.cobrancas
language sql stable security definer set search_path = '' as $$
  select c from public.cobrancas c where p_nome ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-z-]{8,60}\.(png|jpg|webp|pdf)$' and c.academia_id::text = split_part(p_nome, '/', 1) and c.id::text = split_part(p_nome, '/', 2);
$$;
create function privado.envia_comprovante(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.situacao = 'aberta' and (privado.paga(c.pagador_id) or privado.tem_permissao(c.academia_id, 'cobrancas.receber')) from privado.cobranca_do_arquivo(p_nome) c), false);
$$;
create function privado.le_comprovante(p_nome text, p_dono text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_dono = (select auth.uid())::text or (select privado.paga(c.pagador_id) or privado.tem_permissao(c.academia_id, 'cobrancas.ver') from privado.cobranca_do_arquivo(p_nome) c), false);
$$;
-- Só o envio que não chegou a ser registrado pode ser apagado: o resto é documento financeiro.
create function privado.apaga_comprovante(p_nome text, p_dono text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_dono = (select auth.uid())::text and not exists (select 1 from public.comprovantes where arquivo = p_nome), false);
$$;
create policy "comprovante: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'comprovantes' and privado.envia_comprovante(name));
create policy "comprovante: ver" on storage.objects for select to authenticated using (bucket_id = 'comprovantes' and privado.le_comprovante(name, owner_id));
create policy "comprovante: apagar" on storage.objects for delete to authenticated using (bucket_id = 'comprovantes' and privado.apaga_comprovante(name, owner_id));

create function public.enviar_comprovante(p_cobranca uuid, p_arquivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas;
begin
  select * into c from public.cobrancas where id = p_cobranca for update;
  if c.id is null or not coalesce(privado.paga(c.pagador_id) or privado.tem_permissao(c.academia_id, 'cobrancas.receber'), false) then perform privado.negar(); end if;
  if c.situacao <> 'aberta' then raise exception 'Esta cobrança não está mais em aberto.' using errcode = 'P0001'; end if;
  if (privado.cobranca_do_arquivo(p_arquivo)).id is distinct from c.id or not exists (select 1 from storage.objects where bucket_id = 'comprovantes' and name = p_arquivo and owner_id = auth.uid()::text) then
    raise exception 'O arquivo não chegou. Envie de novo.' using errcode = 'P0001';
  end if;
  update public.comprovantes set situacao = 'recusado', motivo = 'Trocado por outro envio', avaliado_em = now() where cobranca_id = c.id and situacao = 'enviado';
  insert into public.comprovantes (academia_id, cobranca_id, arquivo, por) values (c.academia_id, c.id, p_arquivo, auth.uid());
end $$;

create function public.avaliar_comprovante(p_cobranca uuid, p_aprovar boolean, p_em date default null, p_dispensar boolean default false, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cobrancas := privado.cobranca_para(p_cobranca, 'cobrancas.receber'); x public.comprovantes;
begin
  select * into x from public.comprovantes where cobranca_id = c.id and situacao = 'enviado' for update;
  if x.id is null then raise exception 'Este comprovante já foi avaliado.' using errcode = 'P0001'; end if;
  if not p_aprovar and char_length(coalesce(btrim(p_motivo), '')) < 5 then raise exception 'Escreva o motivo da recusa. Quem enviou vai ler.' using errcode = 'P0001'; end if;
  update public.comprovantes set situacao = (case when p_aprovar then 'aprovado' else 'recusado' end)::public.situacao_comprovante, motivo = case when p_aprovar then null else btrim(p_motivo) end, avaliado_por = auth.uid(), avaliado_em = now() where id = x.id;
  if p_aprovar then perform privado.baixar(c, 'pix', p_em, coalesce(p_dispensar, false), 'Comprovante aprovado');
  else perform privado.registrar(c.academia_id, 'comprovantes', 'delete', c.pagador_id::text, jsonb_build_object('numero', c.numero)); end if;
end $$;

-- ---------------------------------------------------------------- resumo

create function public.resumo_financeiro(p_academia uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i date := date_trunc('month', p_mes)::date; f date := (date_trunc('month', p_mes) + interval '1 month')::date; hj date := privado.hoje(p_academia);
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.ver');
  return jsonb_build_object(
    'recebido', (select coalesce(sum(valor), 0) from public.pagamentos where academia_id = p_academia and em >= i and em < f) - (select coalesce(sum(valor), 0) from public.estornos where academia_id = p_academia and em >= i and em < f),
    'devolvido', (select coalesce(sum(valor), 0) from public.estornos where academia_id = p_academia and tipo = 'devolucao' and em >= i and em < f),
    'previsto', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao <> 'cancelada' and vencimento >= i and vencimento < f),
    'a_receber', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento >= greatest(i, hj) and vencimento < f),
    'atrasado', (select coalesce(sum(valor), 0) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'devedores', (select count(distinct pagador_id) from public.cobrancas where academia_id = p_academia and situacao = 'aberta' and vencimento < hj),
    'sem_plano', (select count(*) from public.alunos a where a.academia_id = p_academia and a.situacao = 'ativo' and a.removido_em is null and not exists (select 1 from public.contratos c where c.aluno_id = a.id and c.fim is null)),
    'formas', (select coalesce(jsonb_agg(jsonb_build_object('forma', q.forma, 'valor', q.v) order by q.v desc), '[]') from (select p.forma, sum(p.valor - coalesce((select sum(e.valor) from public.estornos e where e.pagamento_id = p.id and e.tipo = 'engano'), 0)) as v from public.pagamentos p where p.academia_id = p_academia and p.em >= i and p.em < f group by p.forma) q where q.v > 0));
end $$;
create function public.alunos_sem_plano(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'financeiro.contratos');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', privado.nome_de(a.id)) order by lower(extensions.unaccent(privado.nome_de(a.id)))), '[]') from public.alunos a
    where a.academia_id = p_academia and a.situacao = 'ativo' and a.removido_em is null and not exists (select 1 from public.contratos c where c.aluno_id = a.id and c.fim is null));
end $$;

-- ---------------------------------------------------------------- check-in, reserva, histórico e exportação

create or replace function privado.estado_checkin(a public.aulas, p_aluno uuid, p_qr boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  rg public.regras_presenca;
  p public.presencas;
  al public.alunos;
  lugar text := privado.lugar_na_aula(a, p_aluno);
  limite integer := privado.limite_de(p_aluno);
  m text;
begin
  select * into rg from public.regras_presenca where academia_id = a.academia_id;
  select * into al from public.alunos where id = p_aluno;
  select * into p from public.presencas where aula_id = a.id and aluno_id = p_aluno;
  if p.situacao in ('pendente', 'confirmada') then return jsonb_build_object('estado', p.situacao, 'motivo', null, 'atrasado', p.atrasado, 'veio_do_aluno', p.checkin_em is not null); end if;
  m := case
    when a.situacao = 'cancelada' then 'Esta aula foi cancelada.'
    when p.situacao = 'recusada' then 'O professor não confirmou esta presença. Fale com ele.'
    when al.situacao <> 'ativo' then 'A matrícula não está ativa. Fale com a recepção.'
    when privado.bloqueado(p_aluno) then 'Check-in indisponível. Fale com a recepção.'
    when lugar is null then 'Esta aula não é de uma turma sua. Fale com a recepção.'
    when a.chamada_encerrada_em is not null then 'A chamada desta aula já foi encerrada.'
    when now() < privado.checkin_abre(a) then 'Abre às ' || privado.hora_local(a.academia_id, privado.checkin_abre(a)) || '.'
    when now() >= privado.acaba(a) then 'Esta aula já terminou.'
    when rg.atraso_bloqueia and now() > privado.comeca(a) + make_interval(mins => rg.atraso_min) then 'Passou do horário de check-in. Fale com o professor.'
    when lugar = 'espera' then 'Você está na espera desta aula.'
    when lugar = 'inscrito' and (privado.ocupacao(a.id) >= (select vagas from public.turmas where id = a.turma_id) or exists (select 1 from public.reservas where aula_id = a.id and situacao = 'espera')) then 'A aula está cheia.'
    when privado.treinos_na_semana(p_aluno, a.data, a.id) >= limite then 'Limite de ' || limite || case when limite = 1 then ' treino' else ' treinos' end || ' por semana já usado.'
  end;
  if m is not null then return jsonb_build_object('estado', 'bloqueado', 'motivo', m); end if;
  if rg.exige_qr and not p_qr then return jsonb_build_object('estado', 'qr', 'motivo', 'Aponte para o QR da aula.'); end if;
  return jsonb_build_object('estado', 'pode', 'motivo', null);
end $$;

create or replace function public.reservar_aula(p_aula uuid, p_aluno uuid, p_fora_da_idade boolean default false) returns public.situacao_reserva
language plpgsql security definer set search_path = '' as $$
declare
  familia boolean := privado.reserva_de_familia(p_aula, p_aluno);
  a public.aulas;
  t public.turmas;
  s public.situacao_reserva;
begin
  select * into a from public.aulas where id = p_aula;
  select * into t from public.turmas where id = a.turma_id for no key update;
  select * into a from public.aulas where id = p_aula;
  if a.id is null or a.situacao = 'cancelada' then raise exception 'Esta aula foi cancelada.' using errcode = 'P0001'; end if;
  if privado.instante(a.academia_id, a.data, a.hora) + make_interval(mins => a.duracao) < now() then
    raise exception 'Esta aula já terminou.' using errcode = 'P0001';
  end if;
  if familia then
    if privado.bloqueado(p_aluno) then raise exception 'Reserva indisponível. Fale com a recepção.' using errcode = 'P0001'; end if;
    if privado.instante(a.academia_id, a.data, a.hora) <= now() then raise exception 'Esta aula já começou.' using errcode = 'P0001'; end if;
    if not t.exige_reserva or not exists (select 1 from public.turma_alunos where turma_id = t.id and aluno_id = p_aluno and situacao = 'inscrito' and ate is null) then
      raise exception 'Fale com a academia para entrar nesta turma.' using errcode = 'P0001';
    end if;
  end if;
  perform privado.conferir_aluno_turma(t, p_aluno, p_fora_da_idade or familia);
  if not t.exige_reserva and exists (select 1 from public.turma_alunos where turma_id = t.id and aluno_id = p_aluno and situacao = 'inscrito' and desde <= a.data and (ate is null or a.data < ate)) then
    raise exception 'O aluno já tem lugar fixo nesta turma.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reservas where aula_id = a.id and aluno_id = p_aluno and situacao <> 'cancelada') then
    raise exception 'O aluno já está nesta aula.' using errcode = 'P0001';
  end if;
  s := case when privado.ocupacao(a.id) < t.vagas and not exists (select 1 from public.reservas where aula_id = a.id and situacao = 'espera') then 'confirmada' else 'espera' end;
  insert into public.reservas (academia_id, aula_id, aluno_id, situacao) values (a.academia_id, a.id, p_aluno, s)
  on conflict (aula_id, aluno_id) do update set situacao = excluded.situacao, pedido_em = clock_timestamp();
  return s;
end $$;

create or replace function public.ver_presencas(p_aluno uuid, p_mes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.alunos;
  hj date;
  ini date := date_trunc('month', p_mes)::date;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.acompanha(a.id) then a := privado.aluno_para(p_aluno, 'alunos.ver'); end if;
  hj := privado.hoje(a.academia_id);
  return jsonb_build_object(
    'treinos', (select coalesce(jsonb_agg(jsonb_build_object('aula', b.id, 'data', b.data, 'hora', to_char(b.hora, 'HH24:MI'), 'turma', t.nome, 'situacao', p.situacao, 'atrasado', p.atrasado) order by b.data, b.hora), '[]')
      from public.presencas p join public.aulas b on b.id = p.aula_id join public.turmas t on t.id = b.turma_id
      where p.aluno_id = a.id and p.situacao in ('pendente', 'confirmada') and b.data >= ini and b.data < ini + interval '1 month'),
    'total', (select count(*) from public.presencas where aluno_id = a.id and situacao = 'confirmada'),
    'semana', privado.treinos_na_semana(a.id, hj), 'limite', privado.limite_de(a.id), 'limite_proprio', a.limite_semana,
    -- Semanas seguidas com treino. A semana atual só conta depois do primeiro.
    'sequencia', (select count(*) from (
      select s, row_number() over (order by s desc) as n, max(s) over () as ultima from (select distinct date_trunc('week', b.data)::date as s from public.presencas p join public.aulas b on b.id = p.aula_id where p.aluno_id = a.id and p.situacao = 'confirmada' and b.data <= hj) w
    ) z where z.ultima >= date_trunc('week', hj)::date - 7 and z.s = z.ultima - 7 * (z.n - 1)::int));
end $$;

create or replace function public.ver_auditoria(p_academia uuid, p_antes_de bigint default null)
returns table (id bigint, quem text, tabela text, acao text, alvo text, antes jsonb, depois jsonb, criado_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare ve_alunos boolean := privado.tem_permissao(p_academia, 'alunos.ver');
begin
  perform privado.exigir_permissao(p_academia, 'auditoria.ver');
  return query
  select a.id,
    case when a.conta_id is null then 'Sistema'
      when a.tabela = 'academias' and a.depois ? 'situacao' and exists (select 1 from public.administradores_plataforma ap where ap.conta_id = a.conta_id)
        and not exists (select 1 from public.vinculos v where v.conta_id = a.conta_id and v.academia_id = a.academia_id) then 'Administração da plataforma'
      else coalesce(c.nome, 'Conta excluída') end,
    a.tabela, a.acao,
    case
      when a.tabela in ('vinculos', 'vinculo_papeis', 'vinculo_permissoes')
        then coalesce((select x.nome from public.contas x where x.id::text = a.alvo), 'Conta excluída')
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos', 'matriculas', 'aluno_saude', 'aluno_documentos', 'acessos_pessoa', 'exclusoes', 'graduacoes', 'contratos', 'cobrancas', 'pagamentos', 'estornos', 'comprovantes')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_com_graduacoes;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_graduacoes() || jsonb_build_object('cobrancas', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'numero', c.numero, 'vencimento', c.vencimento, 'valor_centavos', c.valor, 'situacao', c.situacao, 'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('em', g.em, 'valor_centavos', g.valor, 'forma', g.forma)), '[]') from public.pagamentos g where g.cobranca_id = c.id)) order by c.vencimento), '[]')
    from public.cobrancas c join public.pessoas p on p.id = c.pagador_id join public.academias ac on ac.id = c.academia_id where p.conta_id = (select auth.uid())));
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text),
  privado.envia_comprovante(text), privado.le_comprovante(text, text), privado.apaga_comprovante(text, text) to authenticated;
