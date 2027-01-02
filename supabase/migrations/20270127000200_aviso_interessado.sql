-- Pedido pelo formulário de aula experimental avisa quem cuida dos interessados.

create or replace function privado.grupo_de(p_tipo public.tipo_aviso) returns public.grupo_aviso
language sql immutable set search_path = '' as $$
  select (case p_tipo::text when 'comunicado' then 'comunicados' when 'evento' then 'comunicados' when 'graduacao' then 'graduacao' when 'pagamento' then 'pagamentos' when 'vencimento' then 'pagamentos' when 'pedido' then 'pagamentos' when 'interessado' then 'interessados' else 'aulas' end)::public.grupo_aviso;
$$;
-- O pedido esfria rápido: por e-mail também já nasce ligado.
create or replace function privado.quer(p_conta uuid, p_grupo public.grupo_aviso, p_canal public.canal_envio) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select ligado from public.preferencias_contato where conta_id = p_conta and grupo = p_grupo and canal = p_canal), p_canal = 'push' or p_grupo in ('comunicados', 'pagamentos', 'interessados'));
$$;

-- Sem nome nem telefone: o aviso vai para a tela bloqueada do celular e para o e-mail, e a pessoa não tem conta aqui.
-- Quem ainda não leu um aviso da última hora não recebe outro: muitos pedidos juntos viram um toque só.
create function privado.avisar_interessado(p_academia uuid) returns void
language sql security definer set search_path = '' as $$
  select privado.avisar(p_academia, array(
      select v.conta_id from public.vinculos v where v.academia_id = p_academia and v.ativo and privado.vinculo_pode(v.id, 'interessados.gerenciar')
        and not exists (select 1 from public.avisos a where a.academia_id = p_academia and a.conta_id = v.conta_id and a.tipo = 'interessado' and a.lido_em is null and a.criado_em > now() - interval '1 hour')),
    'interessado', 'interessado:' || clock_timestamp(), 'Pedido de aula experimental', 'Chegou pelo formulário. Chame logo, enquanto a vontade de treinar está alta.', 'interessados');
$$;

create or replace function public.pedir_experimental(p_codigo text, p jsonb) returns void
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
  perform privado.avisar_interessado(ac);
end $$;

-- Só quem cuida de interessados em alguma academia vê essa escolha.
create or replace function public.ver_preferencias() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare eu uuid := auth.uid();
begin
  if eu is null then perform privado.negar(); end if;
  return jsonb_build_object('email', privado.canal_ligado('email'), 'push', privado.canal_ligado('push'), 'endereco', (select email from public.contas where id = eu),
    'grupos', (select jsonb_agg(jsonb_build_object('grupo', g, 'email', privado.quer(eu, g, 'email'), 'push', privado.quer(eu, g, 'push')) order by g) from unnest(enum_range(null::public.grupo_aviso)) g
      where g <> 'interessados' or exists (select 1 from public.vinculos v where v.conta_id = eu and v.ativo and privado.vinculo_pode(v.id, 'interessados.gerenciar'))),
    'aparelhos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'plataforma', plataforma, 'visto_em', visto_em) order by visto_em desc), '[]') from public.aparelhos_push where conta_id = eu));
end $$;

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
