-- A central mostra quem são os clientes e quanto o sistema é usado. Financeiro liberado em partes ao professor. Dono que também dá aulas.

-- ---------------------------------------------------------------- contato da academia

alter table public.academias add column telefone text check (telefone ~ '^[0-9]{10,11}$');
grant update (telefone) on public.academias to authenticated;

drop function public.criar_academia(text, text, text, text);
create function public.criar_academia(p_nome text, p_cidade text, p_cor text, p_unidade text, p_telefone text default null, p_da_aulas boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  tel text := nullif(regexp_replace(coalesce(p_telefone, ''), '[^0-9]', '', 'g'), '');
  ac uuid;
  vi uuid;
begin
  perform privado.exigir_termos(u);
  if tel is not null and length(tel) not in (10, 11) then raise exception 'Informe o telefone com DDD.' using errcode = 'P0001'; end if;
  -- Serializa por conta: o limite vale mesmo com vários toques ao mesmo tempo.
  perform 1 from public.contas where id = u for update;
  if (select count(*) from public.vinculos v join public.vinculo_papeis p on p.vinculo_id = v.id and p.papel = 'dono'
      join public.academias a on a.id = v.academia_id where v.conta_id = u and a.situacao <> 'encerrada') >= 5 then
    raise exception 'Você já tem 5 academias. Fale com o suporte para criar outra.' using errcode = 'P0001';
  end if;
  insert into public.academias (nome, cidade, cor, telefone) values (btrim(p_nome), btrim(p_cidade), lower(p_cor), tel) returning id into ac;
  insert into public.unidades (academia_id, nome) values (ac, btrim(p_unidade));
  insert into public.vinculos (academia_id, conta_id) values (ac, u) returning id into vi;
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) values (ac, vi, 'dono');
  if p_da_aulas then insert into public.vinculo_papeis (academia_id, vinculo_id, papel) values (ac, vi, 'professor'); end if;
  return ac;
end $$;

-- ---------------------------------------------------------------- professor no financeiro: tudo desligado até o dono liberar

insert into public.permissoes_padrao (papel, permissao, modo) values
  ('professor', 'cobrancas.ver', 'desligada'), ('professor', 'cobrancas.receber', 'desligada'), ('professor', 'caixa.operar', 'desligada'),
  ('professor', 'financeiro.ver', 'desligada'), ('professor', 'despesas.gerenciar', 'desligada');

update public.permissoes set descricao = 'Preços, fotos, entradas, contagem e abrir a loja para os alunos' where codigo = 'loja.gerenciar';
update public.permissoes set descricao = 'Frase curta que o aluno ou o responsável autorizou. O professor já vê a dos alunos dele' where codigo = 'saude.alerta';

-- ---------------------------------------------------------------- quem está usando

-- Só o último acesso de cada pessoa em cada academia. Não guarda o que ela fez nem de onde entrou.
create table public.acessos (
  academia_id uuid not null,
  conta_id uuid not null,
  ultimo_em timestamptz not null default now(),
  primary key (academia_id, conta_id),
  foreign key (academia_id, conta_id) references public.vinculos (academia_id, conta_id) on delete cascade
);
create index on public.acessos (conta_id);
alter table public.acessos enable row level security;
alter table public.acessos force row level security;
revoke all on public.acessos from anon, authenticated;

create function public.registrar_acesso(p_academia uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if privado.eh_membro(p_academia) is not true then perform privado.negar(); end if;
  insert into public.acessos as x (academia_id, conta_id) values (p_academia, (select auth.uid()))
  on conflict (academia_id, conta_id) do update set ultimo_em = now() where x.ultimo_em < now() - interval '30 minutes';
end $$;

-- ---------------------------------------------------------------- central

-- Contato de quem contratou e números de uso. Nome, saúde e pagamentos dos alunos não saem daqui.
drop function public.central_academias();
create function public.central_academias()
returns table (id uuid, nome text, cidade text, telefone text, cnpj text, situacao public.situacao_academia, demonstracao boolean, criado_em timestamptz,
  donos jsonb, unidades bigint, equipe bigint, alunos bigint, pessoas bigint, ativas bigint, ultimo_acesso timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return query select a.id, a.nome, a.cidade, a.telefone, a.cnpj, a.situacao, a.demonstracao, a.criado_em,
    (select coalesce(jsonb_agg(jsonb_build_object('nome', c.nome, 'email', c.email) order by v.criado_em), '[]') from public.vinculos v
      join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'dono' join public.contas c on c.id = v.conta_id where v.academia_id = a.id and v.ativo),
    (select count(*) from public.unidades u where u.academia_id = a.id and u.ativa),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo
      and exists (select 1 from public.vinculo_papeis vp where vp.vinculo_id = v.id and vp.papel not in ('aluno', 'responsavel'))),
    (select count(*) from public.alunos al where al.academia_id = a.id and al.situacao = 'ativo'),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo),
    (select count(*) from public.acessos x join public.vinculos v on v.academia_id = x.academia_id and v.conta_id = x.conta_id where x.academia_id = a.id and v.ativo and x.ultimo_em > now() - interval '30 days'),
    (select max(x.ultimo_em) from public.acessos x where x.academia_id = a.id)
  from public.academias a order by a.criado_em desc;
end $$;

-- Quem frequenta duas academias conta uma vez só. Academia de demonstração não entra nos totais.
create function public.central_resumo() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return (
    with ac as (select a.id, a.criado_em from public.academias a where a.situacao = 'ativa' and not a.demonstracao),
      pe as (select v.conta_id, max(x.ultimo_em) ultimo from ac join public.vinculos v on v.academia_id = ac.id and v.ativo
        left join public.acessos x on x.academia_id = v.academia_id and x.conta_id = v.conta_id group by v.conta_id)
    select jsonb_build_object(
      'academias', (select count(*) from ac),
      'novas', (select count(*) from ac where criado_em > now() - interval '30 days'),
      'pessoas', (select count(*) from pe),
      'ativas', (select count(*) from pe where ultimo > now() - interval '30 days'),
      'hoje', (select count(*) from pe where (ultimo at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date),
      'alunos', (select count(*) from ac join public.alunos al on al.academia_id = ac.id and al.situacao = 'ativo')));
end $$;

-- ---------------------------------------------------------------- a pessoa baixa também os próprios acessos

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_com_eventos;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_eventos() || jsonb_build_object('ultimos_acessos', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'em', x.ultimo_em) order by x.ultimo_em), '[]')
    from public.acessos x join public.academias ac on ac.id = x.academia_id where x.conta_id = (select auth.uid())));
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
