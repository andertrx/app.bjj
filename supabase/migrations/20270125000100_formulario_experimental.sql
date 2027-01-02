-- Formulário público de aula experimental: a pessoa deixa nome e WhatsApp sem criar conta, e cai em Interessados.
-- É a única escrita aberta a quem não entrou. Por isso: nasce fechado, tem limite de envios e não conta nada sobre quem já está na lista.

create table public.links_experimental (
  academia_id uuid primary key references public.academias (id),
  codigo text not null unique,
  aberta boolean not null default false
);
-- Só para o limite. O endereço de internet entra embaralhado com a chave da academia, e a linha some em um dia.
create table public.envios_experimental (
  id bigint generated always as identity primary key,
  academia_id uuid not null references public.academias (id),
  rastro text,
  em timestamptz not null default now()
);
create index on public.envios_experimental (academia_id, em);
create index on public.envios_experimental (em);
alter table public.links_experimental enable row level security; alter table public.links_experimental force row level security;
alter table public.envios_experimental enable row level security; alter table public.envios_experimental force row level security;
revoke all on public.links_experimental, public.envios_experimental from anon, authenticated;

create function public.link_experimental(p_academia uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'interessados.gerenciar');
  insert into public.links_experimental (academia_id, codigo) values (p_academia, left(replace(gen_random_uuid()::text, '-', ''), 12)) on conflict do nothing;
  return (select jsonb_build_object('codigo', codigo, 'aberta', aberta) from public.links_experimental where academia_id = p_academia);
end $$;

-- p_trocar: gera outro endereço e o antigo para de funcionar.
create function public.mudar_link_experimental(p_academia uuid, p_aberta boolean, p_trocar boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.link_experimental(p_academia);
  update public.links_experimental set aberta = p_aberta, codigo = case when p_trocar then left(replace(gen_random_uuid()::text, '-', ''), 12) else codigo end where academia_id = p_academia;
  perform privado.registrar(p_academia, 'links_experimental', 'update', null, jsonb_build_object('aberta', p_aberta, 'trocou', p_trocar));
end $$;

create function public.ver_experimental(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('academia', a.nome, 'cidade', a.cidade, 'cor', a.cor, 'logo', a.logo,
    'unidades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'endereco', endereco) order by nome), '[]') from public.unidades where academia_id = a.id and ativa),
    'turmas', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'unidade_id', t.unidade_id, 'idade_min', t.idade_min, 'idade_max', t.idade_max,
        'horarios', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'hora', to_char(hora, 'HH24:MI'), 'duracao', duracao) order by dia, hora), '[]') from public.turma_horarios where turma_id = t.id)) order by t.nome), '[]')
      from public.turmas t where t.academia_id = a.id and t.ativa))
  from public.links_experimental l join public.academias a on a.id = l.academia_id
  where l.codigo = p_codigo and l.aberta and a.situacao = 'ativa';
$$;

create function public.pedir_experimental(p_codigo text, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ac uuid; turma text; rastro_ text; cab jsonb := nullif(current_setting('request.headers', true), '')::jsonb; ip text;
  nom text := privado.texto(p, 'nome'); tel text := regexp_replace(coalesce(p ->> 'telefone', ''), '[^0-9]', '', 'g'); ori text := p ->> 'origem'; tur text := privado.texto(p, 'turma');
begin
  -- Um envio por vez em cada academia: o limite vale mesmo com vários ao mesmo tempo.
  select l.academia_id into ac from public.links_experimental l join public.academias a on a.id = l.academia_id where l.codigo = p_codigo and l.aberta and a.situacao = 'ativa' for update of l;
  if ac is null then raise exception 'Este formulário não está recebendo pedidos agora. Fale com a academia.' using errcode = 'P0001'; end if;
  if nom is null or char_length(nom) not between 2 and 120 then raise exception 'Informe o seu nome.' using errcode = 'P0001'; end if;
  -- Nome com endereço de site ou número é propaganda.
  if nom ~* '[0-9@/<>]|www\.|\.com' then raise exception 'Escreva só o nome, sem números nem símbolos.' using errcode = 'P0001'; end if;
  if tel !~ '^[1-9][0-9]{9,10}$' then raise exception 'Informe o WhatsApp com DDD.' using errcode = 'P0001'; end if;
  if ori is null or not ori = any (enum_range(null::public.origem_interessado)::text[]) then raise exception 'Diga como conheceu a academia.' using errcode = 'P0001'; end if;
  if tur is not null then
    select t.nome into turma from public.turmas t where t.id::text = tur and t.academia_id = ac and t.ativa;
    if turma is null then raise exception 'Esta turma não está mais aberta. Escolha de novo.' using errcode = 'P0001'; end if;
  end if;

  delete from public.envios_experimental where em < now() - interval '1 day';
  ip := coalesce(cab ->> 'cf-connecting-ip', btrim(split_part(cab ->> 'x-forwarded-for', ',', 1)));
  rastro_ := case when ip <> '' then privado.assinar(ac, 'ip:' || ip) end;
  -- 15 por hora no mesmo endereço deixa passar um evento na academia, com todos na mesma rede.
  if (select count(*) filter (where em > now() - interval '1 hour' and rastro = rastro_) >= 15 or count(*) filter (where em > now() - interval '1 hour') >= 60 or count(*) >= 200 from public.envios_experimental where academia_id = ac) then
    raise exception 'Recebemos muitos pedidos agora. Tente mais tarde ou fale com a academia.' using errcode = 'P0001';
  end if;
  insert into public.envios_experimental (academia_id, rastro) values (ac, rastro_);
  -- Quem já está na lista recebe a mesma resposta: o formulário não revela nem muda o cadastro de ninguém.
  if exists (select 1 from public.interessados where academia_id = ac and fim is null and telefone = tel and lower(nome) = lower(nom)) then return; end if;
  insert into public.interessados (academia_id, nome, telefone, origem, observacao) values (ac, nom, tel, ori::public.origem_interessado,
    'Pediu pelo formulário.' || case when p ->> 'crianca' = 'true' then ' A aula é para uma criança ou adolescente.' else '' end || coalesce(' Turma: ' || turma || '.', ''));
end $$;

create or replace function privado.limpar_interessados() returns void
language sql security definer set search_path = '' as $$
  delete from public.interessados where encerrado_em < now() - interval '180 days'
    or (fim is null and greatest(criado_em, contatado_em, experimental_em::timestamptz, falar_em::timestamptz) < now() - interval '1 year');
  delete from public.envios_experimental where em < now() - interval '1 day';
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text), public.ver_experimental(text), public.pedir_experimental(text, jsonb) to anon;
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
