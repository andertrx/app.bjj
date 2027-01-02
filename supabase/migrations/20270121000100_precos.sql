-- Quanto cada academia paga pelo sistema: todas as funções liberadas, preço pela quantidade de alunos ativos.
-- O pagamento acontece fora daqui. Nenhum valor desta parte se mistura com o financeiro da academia.

create table public.faixas_preco (
  de integer primary key check (de between 0 and 100000), -- a faixa vai daqui até a próxima
  valor integer not null check (valor between 0 and 10000000)
);
insert into public.faixas_preco values (0, 7900), (50, 11900), (100, 17900), (200, 27900), (400, 39700);

create table public.ajustes_preco (
  unica boolean primary key default true check (unica),
  dias_teste smallint not null default 30 check (dias_teste between 0 and 365)
);
insert into public.ajustes_preco default values;

create table public.assinaturas (
  academia_id uuid primary key references public.academias (id) on delete cascade,
  teste_ate date not null,
  base integer not null default 0 check (base >= 0), -- alunos que definem a faixa cobrada
  combinado integer check (combinado between 0 and 10000000), -- zero: não paga
  combinado_ate date, -- nulo: sem prazo
  combinado_motivo text check (char_length(combinado_motivo) <= 120),
  conferido integer check (conferido >= 0), -- valor que a administração confirmou já estar cobrando
  fechado_em date not null, -- primeiro dia do último mês avaliado
  check (combinado is not null or (combinado_ate is null and combinado_motivo is null))
);

-- Alunos ativos no fim de cada mês. No mês corrente, o número de hoje.
create table public.academia_meses (
  academia_id uuid not null references public.academias (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  alunos integer not null check (alunos >= 0),
  primary key (academia_id, mes)
);

do $$
declare t text;
begin
  foreach t in array array['faixas_preco', 'ajustes_preco', 'assinaturas', 'academia_meses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- contas

create function privado.hoje_central() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create function privado.exigir_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if privado.eh_admin() is not true then perform privado.negar(); end if;
end $$;

create function privado.ativos_de(p_academia uuid) returns integer
language sql stable security definer set search_path = '' as $$ select count(*)::integer from public.alunos where academia_id = p_academia and situacao = 'ativo' $$;

create function privado.preco_de(p_alunos integer) returns integer
language sql stable security definer set search_path = '' as $$ select valor from public.faixas_preco where de <= p_alunos order by de desc limit 1 $$;

create function privado.valor_assinatura(s public.assinaturas, p_alunos integer) returns integer
language sql stable security definer set search_path = '' as $$
  select case when s.combinado is not null and (s.combinado_ate is null or s.combinado_ate >= privado.hoje_central()) then s.combinado else privado.preco_de(p_alunos) end;
$$;

create function privado.iniciar_assinatura() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.assinaturas (academia_id, teste_ate, fechado_em)
    select new.id, privado.hoje_central() + dias_teste, date_trunc('month', privado.hoje_central())::date from public.ajustes_preco;
  return null;
end $$;
create trigger iniciar_assinatura after insert on public.academias for each row execute function privado.iniciar_assinatura();

-- Quem já usa o sistema também começa pelo período grátis.
insert into public.assinaturas (academia_id, teste_ate, base, fechado_em)
  select id, privado.hoje_central() + 30, privado.ativos_de(id), date_trunc('month', privado.hoje_central())::date from public.academias;

-- Roda todo dia. Sobe de faixa só com dois meses fechados acima; desce já no primeiro.
create function privado.avaliar_assinaturas() returns void
language plpgsql security definer set search_path = '' as $$
declare hj date := privado.hoje_central(); m date := date_trunc('month', hj)::date;
begin
  insert into public.academia_meses (academia_id, mes, alunos)
    select a.id, m, privado.ativos_de(a.id) from public.academias a where a.situacao = 'ativa' and not a.demonstracao
  on conflict (academia_id, mes) do update set alunos = excluded.alunos;
  -- No período grátis, a faixa acompanha a academia.
  update public.assinaturas s set base = x.alunos, fechado_em = m from public.academia_meses x
  where x.academia_id = s.academia_id and x.mes = m and s.teste_ate >= hj;
  update public.assinaturas s set fechado_em = m,
    base = case when u.alunos <= s.base then u.alunos else least(u.alunos, greatest(s.base, coalesce((select p.alunos from public.academia_meses p where p.academia_id = s.academia_id and p.mes = (m - interval '2 months')::date), 0))) end
  from public.academia_meses u join public.academias a on a.id = u.academia_id and a.situacao = 'ativa' and not a.demonstracao
  where u.academia_id = s.academia_id and u.mes = (m - interval '1 month')::date and s.teste_ate < hj and s.fechado_em < m;
end $$;
select privado.avaliar_assinaturas();
select cron.schedule('assinaturas', '41 * * * *', 'select privado.avaliar_assinaturas()');

-- ---------------------------------------------------------------- central

create function public.central_precos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare hj date := privado.hoje_central();
begin
  perform privado.exigir_admin();
  return (
    with x as (
      select s.*, a.nome, privado.ativos_de(a.id) as alunos, s.teste_ate >= hj as em_teste
      from public.assinaturas s join public.academias a on a.id = s.academia_id where a.situacao = 'ativa' and not a.demonstracao),
    y as (select x.*, privado.valor_assinatura(s, case when x.em_teste then x.alunos else x.base end) as valor, privado.preco_de(x.alunos) as de_hoje,
        x.combinado is not null and (x.combinado_ate is null or x.combinado_ate >= hj) as combina
      from x join public.assinaturas s using (academia_id))
    select jsonb_build_object(
      'dias_teste', (select dias_teste from public.ajustes_preco),
      'faixas', (select jsonb_agg(jsonb_build_object('de', de, 'valor', valor) order by de) from public.faixas_preco),
      'por_mes', (select coalesce(sum(valor), 0) from y where not em_teste),
      'pagando', (select count(*) from y where not em_teste and valor > 0),
      'em_teste', (select count(*) from y where em_teste),
      'depois_do_teste', (select coalesce(sum(valor), 0) from y where em_teste),
      'academias', (select coalesce(jsonb_agg(jsonb_build_object('id', academia_id, 'nome', nome, 'alunos', alunos, 'base', base, 'em_teste', em_teste, 'teste_ate', teste_ate, 'valor', valor, 'conferido', conferido,
        'combinado', case when combina then jsonb_build_object('valor', combinado, 'ate', combinado_ate, 'motivo', combinado_motivo) end,
        'subindo', case when not em_teste and not combina and de_hoje > valor then de_hoje end) order by nome), '[]') from y)));
end $$;

create function public.central_salvar_precos(p_faixas jsonb, p_dias_teste integer) returns void
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform privado.exigir_admin();
  if p_dias_teste is null or p_dias_teste not between 0 and 365 then raise exception 'O período grátis vai de 0 a 365 dias.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_faixas) is distinct from 'array' then raise exception 'Informe as faixas.' using errcode = 'P0001'; end if;
  select count(*) into n from jsonb_to_recordset(p_faixas) x(de integer, valor integer);
  if n not between 1 and 12 then raise exception 'Use de 1 a 12 faixas.' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_to_recordset(p_faixas) x(de integer, valor integer) where de is null or valor is null or de not between 0 and 100000 or valor not between 0 and 10000000) then
    raise exception 'Confira os números de cada faixa.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from jsonb_to_recordset(p_faixas) x(de integer, valor integer) where de = 0) then raise exception 'A primeira faixa começa em zero aluno.' using errcode = 'P0001'; end if;
  if (select count(distinct de) from jsonb_to_recordset(p_faixas) x(de integer, valor integer)) <> n then raise exception 'Duas faixas começam no mesmo número de alunos.' using errcode = 'P0001'; end if;
  if exists (select 1 from (select valor, lag(valor) over (order by de) as antes from jsonb_to_recordset(p_faixas) x(de integer, valor integer)) q where valor < antes) then
    raise exception 'Uma faixa com mais alunos não pode custar menos que a anterior.' using errcode = 'P0001';
  end if;
  lock table public.faixas_preco in exclusive mode;
  delete from public.faixas_preco where true;
  insert into public.faixas_preco select de, valor from jsonb_to_recordset(p_faixas) x(de integer, valor integer);
  update public.ajustes_preco set dias_teste = p_dias_teste where unica;
end $$;

create function public.central_salvar_assinatura(p_academia uuid, p_teste_ate date, p_combinado integer default null, p_ate date default null, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare hj date := privado.hoje_central(); s public.assinaturas;
begin
  perform privado.exigir_admin();
  select * into s from public.assinaturas where academia_id = p_academia for update;
  if not found then raise exception 'Academia não encontrada.' using errcode = 'P0001'; end if;
  if p_teste_ate is null or (p_teste_ate <> s.teste_ate and p_teste_ate not between hj - 1 and hj + 365) then raise exception 'O período grátis pode ir até um ano a partir de hoje.' using errcode = 'P0001'; end if;
  if p_combinado is not null and p_combinado not between 0 and 10000000 then raise exception 'Confira o valor combinado.' using errcode = 'P0001'; end if;
  if p_combinado is not null and p_ate < hj then raise exception 'O prazo do valor combinado já passou.' using errcode = 'P0001'; end if;
  if char_length(btrim(p_motivo)) > 120 then raise exception 'O motivo pode ter até 120 letras.' using errcode = 'P0001'; end if;
  update public.assinaturas set base = case when teste_ate >= hj then privado.ativos_de(academia_id) else base end, teste_ate = p_teste_ate,
    combinado = p_combinado, combinado_ate = case when p_combinado is not null then p_ate end, combinado_motivo = case when p_combinado is not null then nullif(btrim(p_motivo), '') end
  where academia_id = p_academia;
  if (p_teste_ate, p_combinado, case when p_combinado is not null then p_ate end) is distinct from (s.teste_ate, s.combinado, s.combinado_ate) then
    perform privado.registrar(p_academia, 'assinaturas', 'update', null, jsonb_build_object('teste_ate', p_teste_ate, 'combinado', p_combinado, 'ate', case when p_combinado is not null then p_ate end));
  end if;
end $$;

-- A cobrança é criada fora do sistema. Aqui a administração só anota que já está com o valor certo.
create function public.central_conferir_cobranca(p_academia uuid, p_valor integer) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.assinaturas;
begin
  perform privado.exigir_admin();
  select * into s from public.assinaturas where academia_id = p_academia for update;
  if not found or s.teste_ate >= privado.hoje_central() then raise exception 'Esta academia ainda não é cobrada.' using errcode = 'P0001'; end if;
  if p_valor is distinct from privado.valor_assinatura(s, s.base) then raise exception 'O preço mudou. Confira o valor novo.' using errcode = 'P0001'; end if;
  update public.assinaturas set conferido = p_valor where academia_id = p_academia;
end $$;

-- ---------------------------------------------------------------- o dono vê o próprio preço

create function public.ver_assinatura(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare hj date := privado.hoje_central(); s public.assinaturas; n integer;
begin
  if privado.tem_papel(p_academia, 'dono') is not true then perform privado.negar(); end if;
  select * into s from public.assinaturas where academia_id = p_academia;
  n := privado.ativos_de(p_academia);
  return jsonb_build_object('alunos', n, 'base', case when s.teste_ate >= hj then n else s.base end, 'em_teste', s.teste_ate >= hj, 'teste_ate', s.teste_ate,
    'valor', privado.valor_assinatura(s, case when s.teste_ate >= hj then n else s.base end),
    'combinado', s.combinado is not null and (s.combinado_ate is null or s.combinado_ate >= hj), 'combinado_ate', s.combinado_ate,
    'demonstracao', (select demonstracao from public.academias where id = p_academia),
    'faixas', (select jsonb_agg(jsonb_build_object('de', de, 'valor', valor) order by de) from public.faixas_preco));
end $$;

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
