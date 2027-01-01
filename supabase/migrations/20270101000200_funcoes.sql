-- Ações do app. Mensagens com código P0001 são escritas para aparecer na tela.

create function privado.exigir_login() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists (select 1 from public.contas where id = u) then
    raise exception 'Entre na sua conta para continuar.' using errcode = '42501';
  end if;
  return u;
end $$;

create function privado.exigir_permissao(p_academia uuid, p_permissao text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.tem_permissao(p_academia, p_permissao) then
    raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501';
  end if;
end $$;

create function privado.termos_em_dia(p_conta uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.termos t where t.vigente
      and not exists (select 1 from public.consentimentos c where c.termo_id = t.id and c.conta_id = p_conta)
  );
$$;

create function privado.exigir_termos(p_conta uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.termos_em_dia(p_conta) then
    raise exception 'Aceite os termos para continuar.' using errcode = 'P0001';
  end if;
end $$;

create function public.aceitar_termos(p_termos uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := privado.exigir_login();
begin
  insert into public.consentimentos (conta_id, termo_id)
  select u, t.id from public.termos t where t.id = any (p_termos) and t.vigente
  on conflict do nothing;
end $$;

-- Tudo que o app precisa ao abrir, em uma chamada. Inclui academias suspensas, para explicar o bloqueio.
create function public.meu_acesso() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := privado.exigir_login();
begin
  return jsonb_build_object(
    'conta', (select jsonb_build_object('id', id, 'nome', nome, 'email', email) from public.contas where id = u),
    'admin', privado.eh_admin(),
    'termos_em_dia', privado.termos_em_dia(u),
    'academias', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'cidade', a.cidade, 'cor', a.cor, 'logo', a.logo, 'situacao', a.situacao,
        'vinculo_id', v.id,
        'papeis', (select coalesce(jsonb_agg(vp.papel order by vp.papel), '[]') from public.vinculo_papeis vp where vp.vinculo_id = v.id),
        'permissoes', case when a.situacao = 'ativa' then
          (select coalesce(jsonb_agg(p.codigo order by p.ordem), '[]') from public.permissoes p where privado.vinculo_pode(v.id, p.codigo))
          else '[]' end
      ) order by a.nome)
      from public.vinculos v join public.academias a on a.id = v.academia_id
      where v.conta_id = u and v.ativo and a.situacao <> 'encerrada'
    ), '[]')
  );
end $$;

create function public.criar_academia(p_nome text, p_cidade text, p_cor text, p_unidade text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  ac uuid;
  vi uuid;
begin
  perform privado.exigir_termos(u);
  -- Serializa por conta: o limite vale mesmo com vários toques ao mesmo tempo.
  perform 1 from public.contas where id = u for update;
  if (select count(*) from public.vinculos v join public.vinculo_papeis p on p.vinculo_id = v.id and p.papel = 'dono'
      join public.academias a on a.id = v.academia_id where v.conta_id = u and a.situacao <> 'encerrada') >= 5 then
    raise exception 'Você já tem 5 academias. Fale com o suporte para criar outra.' using errcode = 'P0001';
  end if;
  insert into public.academias (nome, cidade, cor) values (btrim(p_nome), btrim(p_cidade), lower(p_cor)) returning id into ac;
  insert into public.unidades (academia_id, nome) values (ac, btrim(p_unidade));
  insert into public.vinculos (academia_id, conta_id) values (ac, u) returning id into vi;
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) values (ac, vi, 'dono');
  return ac;
end $$;

-- ---------------------------------------------------------------- equipe

-- Só o dono mexe com donos e gestores.
create function privado.exigir_alcada(p_academia uuid, p_papeis public.papel[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_papeis && array['dono', 'gestor']::public.papel[] and not privado.tem_papel(p_academia, 'dono') then
    raise exception 'Só o dono pode alterar donos e gestores.' using errcode = '42501';
  end if;
end $$;

create function privado.conferir_papeis(p_papeis public.papel[]) returns public.papel[]
language plpgsql immutable set search_path = '' as $$
declare r public.papel[] := array(select distinct x from unnest(p_papeis) x where x is not null order by x);
begin
  if cardinality(r) = 0 then raise exception 'Escolha ao menos uma função.' using errcode = 'P0001'; end if;
  if r && array['aluno', 'responsavel']::public.papel[] then
    raise exception 'Alunos e responsáveis entram pela matrícula, não pela equipe.' using errcode = 'P0001';
  end if;
  return r;
end $$;

create function public.criar_convite(p_academia uuid, p_email text, p_papeis public.papel[]) returns text
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  papeis_ok public.papel[];
  mail text := lower(btrim(p_email));
  codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform privado.exigir_permissao(p_academia, 'equipe.gerenciar');
  papeis_ok := privado.conferir_papeis(p_papeis);
  perform privado.exigir_alcada(p_academia, papeis_ok);
  if mail is null or mail !~ '^\S+@\S+\.\S+$' then
    raise exception 'Informe um e-mail válido.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.vinculos v join public.contas c on c.id = v.conta_id
             where v.academia_id = p_academia and v.ativo and c.email = mail) then
    raise exception 'Essa pessoa já faz parte da equipe.' using errcode = 'P0001';
  end if;
  -- Trava a academia: dois convites iguais ao mesmo tempo não colidem.
  perform 1 from public.academias where id = p_academia for update;
  if (select count(*) from public.convites where academia_id = p_academia and criado_em > now() - interval '1 day') >= 100 then
    raise exception 'Limite de convites de hoje atingido. Tente amanhã.' using errcode = 'P0001';
  end if;
  update public.convites set situacao = 'cancelado' where academia_id = p_academia and email = mail and situacao = 'pendente';
  insert into public.convites (academia_id, email, papeis, codigo_hash, criado_por)
  values (p_academia, mail, papeis_ok, sha256(codigo::bytea), u);
  return codigo;
end $$;

create function public.cancelar_convite(p_convite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.convites;
begin
  select * into c from public.convites where id = p_convite;
  perform privado.exigir_permissao(c.academia_id, 'equipe.gerenciar');
  perform privado.exigir_alcada(c.academia_id, c.papeis);
  update public.convites set situacao = 'cancelado' where id = p_convite and situacao = 'pendente';
end $$;

-- Aberto sem login: devolve só o necessário para a pessoa reconhecer o convite.
create function public.ver_convite(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('academia', a.nome, 'cidade', a.cidade, 'cor', a.cor, 'logo', a.logo,
    'papeis', c.papeis, 'email', privado.ocultar_email(c.email))
  from public.convites c join public.academias a on a.id = c.academia_id
  where c.codigo_hash = sha256(p_codigo::bytea) and c.situacao = 'pendente' and c.expira_em > now() and a.situacao = 'ativa';
$$;

create function public.aceitar_convite(p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := privado.exigir_login();
  c public.convites;
  vi uuid;
begin
  perform privado.exigir_termos(u);
  select co.* into c from public.convites co join public.academias a on a.id = co.academia_id
  where co.codigo_hash = sha256(p_codigo::bytea) and co.situacao = 'pendente' and co.expira_em > now() and a.situacao = 'ativa'
  for update of co;
  if not found then
    raise exception 'Este convite não vale mais. Peça um novo à academia.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users where id = u and lower(email) = c.email and email_confirmed_at is not null) then
    raise exception 'Este convite foi enviado para outro e-mail. Entre com a conta de %.', privado.ocultar_email(c.email) using errcode = 'P0001';
  end if;
  insert into public.vinculos (academia_id, conta_id) values (c.academia_id, u)
  on conflict (academia_id, conta_id) do update set ativo = true returning id into vi;
  -- Quem volta entra só com as funções do convite novo.
  delete from public.vinculo_permissoes where vinculo_id = vi;
  delete from public.vinculo_papeis where vinculo_id = vi and papel <> all (c.papeis) and papel not in ('aluno', 'responsavel');
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) select c.academia_id, vi, unnest(c.papeis) on conflict do nothing;
  update public.convites set situacao = 'aceito' where id = c.id;
  return c.academia_id;
end $$;

create function privado.vinculo_para_gerir(p_vinculo uuid) returns public.vinculos
language plpgsql stable security definer set search_path = '' as $$
declare v public.vinculos;
begin
  select * into v from public.vinculos where id = p_vinculo;
  perform privado.exigir_permissao(v.academia_id, 'equipe.gerenciar');
  perform privado.exigir_alcada(v.academia_id, array(select papel from public.vinculo_papeis where vinculo_id = v.id));
  return v;
end $$;

create function public.definir_papeis(p_vinculo uuid, p_papeis public.papel[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.vinculos := privado.vinculo_para_gerir(p_vinculo);
  papeis_ok public.papel[] := privado.conferir_papeis(p_papeis);
begin
  perform privado.exigir_alcada(v.academia_id, papeis_ok);
  delete from public.vinculo_papeis where vinculo_id = v.id and papel <> all (papeis_ok) and papel not in ('aluno', 'responsavel');
  insert into public.vinculo_papeis (academia_id, vinculo_id, papel) select v.academia_id, v.id, unnest(papeis_ok) on conflict do nothing;
end $$;

create function public.definir_acesso(p_vinculo uuid, p_ativo boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vinculos := privado.vinculo_para_gerir(p_vinculo);
begin
  if v.conta_id = auth.uid() then
    raise exception 'Você não pode retirar o próprio acesso.' using errcode = 'P0001';
  end if;
  update public.vinculos set ativo = p_ativo where id = v.id;
  if not p_ativo then
    update public.convites set situacao = 'cancelado'
    where academia_id = v.academia_id and criado_por = v.conta_id and situacao = 'pendente';
  end if;
end $$;

create function public.definir_permissao_papel(p_academia uuid, p_papel public.papel, p_permissao text, p_permitido boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'permissoes.gerenciar');
  if not privado.tem_papel(p_academia, 'dono') and (privado.tem_papel(p_academia, p_papel) or not privado.tem_permissao(p_academia, p_permissao)) then
    raise exception 'Você não pode alterar as próprias permissões nem conceder o que não tem.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.permissoes_padrao where papel = p_papel and permissao = p_permissao and modo <> 'sempre') then
    raise exception 'Essa permissão não pode ser alterada para esta função.' using errcode = 'P0001';
  end if;
  insert into public.papel_permissoes values (p_academia, p_papel, p_permissao, p_permitido)
  on conflict (academia_id, papel, permissao) do update set permitido = excluded.permitido;
end $$;

-- p_permitido nulo = voltar ao padrão da função.
create function public.definir_permissao_pessoa(p_vinculo uuid, p_permissao text, p_permitido boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vinculos := privado.vinculo_para_gerir(p_vinculo);
begin
  perform privado.exigir_permissao(v.academia_id, 'permissoes.gerenciar');
  if not privado.tem_papel(v.academia_id, 'dono') and (v.conta_id = auth.uid() or not privado.tem_permissao(v.academia_id, p_permissao)) then
    raise exception 'Você não pode alterar as próprias permissões nem conceder o que não tem.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vinculo_papeis vp join public.permissoes_padrao pd on pd.papel = vp.papel
                 where vp.vinculo_id = v.id and pd.permissao = p_permissao and pd.modo <> 'sempre') then
    raise exception 'Essa permissão não se aplica às funções desta pessoa.' using errcode = 'P0001';
  end if;
  if p_permitido is null then
    delete from public.vinculo_permissoes where vinculo_id = v.id and permissao = p_permissao;
  else
    insert into public.vinculo_permissoes values (v.academia_id, v.id, p_permissao, p_permitido)
    on conflict (vinculo_id, permissao) do update set permitido = excluded.permitido;
  end if;
end $$;

-- Nomes para o histórico, sem abrir a lista de contas a quem só vê o histórico.
create function public.ver_auditoria(p_academia uuid, p_antes_de bigint default null)
returns table (id bigint, quem text, tabela text, acao text, alvo text, antes jsonb, depois jsonb, criado_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'auditoria.ver');
  return query
  select a.id,
    case when a.conta_id is null then 'Sistema'
      when a.tabela = 'academias' and a.depois ? 'situacao' and exists (select 1 from public.administradores_plataforma ap where ap.conta_id = a.conta_id)
        and not exists (select 1 from public.vinculos v where v.conta_id = a.conta_id and v.academia_id = a.academia_id) then 'Administração da plataforma'
      else coalesce(c.nome, 'Conta excluída') end,
    a.tabela, a.acao,
    case when a.tabela in ('vinculos', 'vinculo_papeis', 'vinculo_permissoes')
      then coalesce((select x.nome from public.contas x where x.id::text = a.alvo), 'Conta excluída') else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

-- ---------------------------------------------------------------- minha conta (LGPD)

create function public.exportar_meus_dados() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := privado.exigir_login();
begin
  return jsonb_build_object(
    'gerado_em', now(),
    'conta', (select to_jsonb(c) from public.contas c where c.id = u),
    'academias', coalesce((select jsonb_agg(jsonb_build_object('academia', a.nome, 'ativo', v.ativo, 'desde', v.criado_em,
        'funcoes', (select jsonb_agg(papel) from public.vinculo_papeis where vinculo_id = v.id)))
      from public.vinculos v join public.academias a on a.id = v.academia_id where v.conta_id = u), '[]'),
    'consentimentos', coalesce((select jsonb_agg(jsonb_build_object('documento', t.titulo, 'versao', t.versao, 'aceito_em', c.aceito_em))
      from public.consentimentos c join public.termos t on t.id = c.termo_id where c.conta_id = u), '[]'),
    'acoes_registradas', coalesce((select jsonb_agg(jsonb_build_object('quando', criado_em, 'area', tabela, 'acao', acao) order by id)
      from public.auditoria where conta_id = u), '[]')
  );
end $$;

create function public.academias_sem_outro_dono() returns table (id uuid, nome text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.nome from public.academias a
  join public.vinculos v on v.academia_id = a.id and v.conta_id = (select auth.uid()) and v.ativo
  join public.vinculo_papeis vp on vp.vinculo_id = v.id and vp.papel = 'dono'
  where a.situacao <> 'encerrada' and not exists (
    select 1 from public.vinculos o join public.vinculo_papeis op on op.vinculo_id = o.id and op.papel = 'dono'
    where o.academia_id = a.id and o.ativo and o.id <> v.id);
$$;

-- Academias em que a pessoa é a única dona são encerradas, só com confirmação explícita.
create function public.excluir_minha_conta(p_encerrar uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := privado.exigir_login();
begin
  perform 1 from public.academias a where a.id in (select academia_id from public.vinculos where conta_id = u) order by a.id for update;
  if exists (select 1 from public.academias_sem_outro_dono() s where s.id <> all (p_encerrar)) then
    raise exception 'Você é o único dono de uma academia. Passe a função a outra pessoa ou confirme o encerramento.' using errcode = 'P0001';
  end if;
  update public.academias set situacao = 'encerrada' where id in (select s.id from public.academias_sem_outro_dono() s);
  update public.convites set situacao = 'cancelado' where situacao = 'pendente' and (criado_por = u
    or academia_id in (select id from public.academias where situacao = 'encerrada'));
  delete from auth.users where id = u;
end $$;

-- ---------------------------------------------------------------- central

create function public.central_academias()
returns table (id uuid, nome text, cidade text, situacao public.situacao_academia, demonstracao boolean, criado_em timestamptz, unidades bigint, equipe bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  return query select a.id, a.nome, a.cidade, a.situacao, a.demonstracao, a.criado_em,
    (select count(*) from public.unidades u where u.academia_id = a.id and u.ativa),
    (select count(*) from public.vinculos v where v.academia_id = a.id and v.ativo)
  from public.academias a order by a.criado_em desc;
end $$;

create function public.central_mudar_situacao(p_academia uuid, p_suspender boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.eh_admin() then raise exception 'Você não tem permissão para fazer isso.' using errcode = '42501'; end if;
  update public.academias set situacao = case when p_suspender then 'suspensa' else 'ativa' end::public.situacao_academia
  where id = p_academia and situacao <> 'encerrada';
  if not found then raise exception 'Academia não encontrada ou já encerrada.' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------- quem pode chamar o quê

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text) to authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text) to anon;
