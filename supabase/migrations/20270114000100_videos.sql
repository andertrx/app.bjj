-- Fase 6.2: vídeos de estudo por faixa, incluídos para quem treina. Não há venda de vídeo.
-- O arquivo fica no YouTube ou no Vimeo; aqui ficam só o código do vídeo e quem pode ver.

create type public.origem_video as enum ('youtube', 'vimeo');
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null references public.academias (id),
  modalidade_id uuid not null,
  titulo text not null check (char_length(btrim(titulo)) between 2 and 100),
  descricao text check (char_length(descricao) <= 1000),
  assunto text not null check (char_length(btrim(assunto)) between 2 and 40),
  origem public.origem_video not null,
  codigo text not null,
  chave text check (chave ~ '^[0-9a-f]{6,20}$'), -- vídeo não listado do Vimeo
  em_pe boolean not null default false,
  -- Escolha explícita: apagar uma faixa da academia não abre o vídeo para todo mundo.
  para_todos boolean not null,
  publicado_em timestamptz, -- vazio: rascunho
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  check (case origem when 'youtube' then codigo ~ '^[A-Za-z0-9_-]{11}$' and chave is null else codigo ~ '^[0-9]{6,12}$' end),
  foreign key (academia_id, modalidade_id) references public.modalidades (academia_id, id),
  unique (academia_id, id),
  unique (academia_id, origem, codigo)
);
create table public.video_niveis (
  academia_id uuid not null,
  video_id uuid not null,
  nivel_id uuid not null,
  primary key (video_id, nivel_id),
  foreign key (academia_id, video_id) references public.videos (academia_id, id) on delete cascade,
  foreign key (academia_id, nivel_id) references public.niveis (academia_id, id) on delete cascade
);
create index on public.video_niveis (nivel_id);

do $$
declare t text;
begin
  foreach t in array array['videos', 'video_niveis'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('videos.publicar', 'Vídeos', 'Publicar vídeos', 'Cadastrar, editar e escolher as faixas que podem ver', 75);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'videos.publicar', 'sempre'), ('gestor', 'videos.publicar', 'ligada'), ('professor', 'videos.publicar', 'desligada');

create function privado.da_equipe(p_academia uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.eh_membro(p_academia) and exists (select 1 from public.vinculos v join public.vinculo_papeis vp on vp.vinculo_id = v.id
    where v.academia_id = p_academia and v.conta_id = (select auth.uid()) and v.ativo and vp.papel in ('dono', 'gestor', 'recepcao', 'professor'));
$$;

-- A faixa da pessoa. Sem faixa informada, vale a primeira da trilha da idade dela.
create function privado.nivel_de_estudo(p_aluno uuid) returns public.niveis
language sql stable security definer set search_path = '' as $$
  select n from public.niveis n where n.id = coalesce((privado.graduacao_atual(p_aluno)).nivel_id,
    (select x.id from public.niveis x where x.trilha_id = (privado.situacao_graduacao(p_aluno) ->> 'trilha')::uuid and x.ativo order by x.ordem limit 1));
$$;
-- Vê o que é da faixa atual e das que já passou, inclusive as infantis.
create function privado.estuda(p_video public.videos, p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_video.publicado_em is not null and exists (select 1 from public.alunos a where a.id = p_aluno and a.academia_id = p_video.academia_id and a.situacao = 'ativo' and a.removido_em is null)
    and (p_video.para_todos or exists (
      select 1 from public.video_niveis vn join public.niveis n on n.id = vn.nivel_id, privado.nivel_de_estudo(p_aluno) m
      where vn.video_id = p_video.id and ((n.trilha_id = m.trilha_id and n.ordem <= m.ordem)
        or exists (select 1 from public.graduacoes g where g.academia_id = p_video.academia_id and g.aluno_id = p_aluno and g.nivel_id = n.id and g.anulada_em is null))));
$$;

-- A equipe vê tudo o que está publicado; quem publica vê também os rascunhos. A família recebe só o que pode assistir.
create function public.ver_videos(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare equipe boolean; cuida boolean; pessoas uuid[];
begin
  if not coalesce(privado.eh_membro(p_academia), false) then perform privado.negar(); end if;
  equipe := privado.da_equipe(p_academia);
  cuida := privado.tem_permissao(p_academia, 'videos.publicar');
  pessoas := array(select privado.minhas_pessoas(p_academia));
  return jsonb_build_object('equipe', equipe,
    'pessoas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', privado.nome_de(a.id), 'ativo', a.situacao = 'ativo', 'faixa', privado.faixa_de(a.id)) order by privado.nome_de(a.id)), '[]') from public.alunos a where a.id = any (pessoas)),
    'videos', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'titulo', v.titulo, 'descricao', v.descricao, 'assunto', v.assunto, 'origem', v.origem, 'codigo', v.codigo, 'chave', v.chave, 'em_pe', v.em_pe,
        'para_todos', v.para_todos, 'publicado_em', v.publicado_em, 'para', x.para,
        'faixas', (select coalesce(jsonb_agg(privado.faixa(n) order by t.ordem, n.ordem), '[]') from public.video_niveis vn join public.niveis n on n.id = vn.nivel_id join public.trilhas t on t.id = n.trilha_id where vn.video_id = v.id)) order by v.criado_em), '[]')
      from public.videos v, lateral (select array(select p from unnest(pessoas) p where privado.estuda(v, p)) as para) x
      where v.academia_id = p_academia and (cuida or (equipe and v.publicado_em is not null) or x.para <> '{}')));
end $$;

create function privado.video_de(p_video uuid) returns public.videos
language plpgsql security definer set search_path = '' as $$
declare v public.videos;
begin
  select * into v from public.videos where id = p_video for update;
  if v.id is null then perform privado.negar(); end if;
  perform privado.exigir_permissao(v.academia_id, 'videos.publicar');
  return v;
end $$;

create function public.salvar_video(p_academia uuid, p_video uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.videos; todos boolean := coalesce((p ->> 'para_todos')::boolean, false); escolhidas uuid[]; ass text := regexp_replace(privado.texto(p, 'assunto'), '\s+', ' ', 'g'); cod text := p ->> 'codigo'; ori text := p ->> 'origem';
begin
  perform privado.exigir_permissao(p_academia, 'videos.publicar');
  if p_video is not null then
    v := privado.video_de(p_video);
    if v.academia_id <> p_academia then perform privado.negar(); end if;
  end if;
  if char_length(coalesce(privado.texto(p, 'titulo'), '')) not between 2 and 100 then raise exception 'Dê um título ao vídeo, com até 100 letras.' using errcode = 'P0001'; end if;
  if char_length(coalesce(ass, '')) not between 2 and 40 then raise exception 'Informe o assunto, com até 40 letras.' using errcode = 'P0001'; end if;
  if (case ori when 'youtube' then cod ~ '^[A-Za-z0-9_-]{11}$' when 'vimeo' then cod ~ '^[0-9]{6,12}$' end) is not true then
    raise exception 'Cole o link de um vídeo do YouTube ou do Vimeo.' using errcode = 'P0001';
  end if;
  escolhidas := case when todos then '{}' else array(select n.id from public.niveis n where n.academia_id = p_academia and coalesce(p -> 'niveis', '[]') ? n.id::text) end;
  if not todos and escolhidas = '{}' then raise exception 'Escolha ao menos uma faixa.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.videos where academia_id = p_academia and origem::text = ori and codigo = cod and id is distinct from p_video) then
    raise exception 'Este vídeo já está cadastrado.' using errcode = 'P0001';
  end if;
  -- "passagem" e "Passagem" são o mesmo assunto: vale a escrita que já existe.
  ass := coalesce((select assunto from public.videos where academia_id = p_academia and lower(assunto) = lower(ass) and id is distinct from p_video limit 1), ass);
  if p_video is null then
    insert into public.videos (academia_id, modalidade_id, titulo, descricao, assunto, origem, codigo, chave, em_pe, para_todos, publicado_em, por)
    values (p_academia, (select id from public.modalidades where academia_id = p_academia order by nome limit 1), privado.texto(p, 'titulo'), privado.texto(p, 'descricao'), ass, ori::public.origem_video, cod, p ->> 'chave',
      coalesce((p ->> 'em_pe')::boolean, false), todos, case when (p ->> 'publicado')::boolean then now() end, auth.uid()) returning * into v;
  else
    update public.videos set titulo = privado.texto(p, 'titulo'), descricao = privado.texto(p, 'descricao'), assunto = ass, origem = ori::public.origem_video, codigo = cod, chave = p ->> 'chave',
      em_pe = coalesce((p ->> 'em_pe')::boolean, false), para_todos = todos, publicado_em = case when (p ->> 'publicado')::boolean then coalesce(publicado_em, now()) end where id = v.id returning * into v;
    delete from public.video_niveis where video_id = v.id;
  end if;
  insert into public.video_niveis (academia_id, video_id, nivel_id) select p_academia, v.id, unnest(escolhidas);
  perform privado.registrar(p_academia, 'videos', case when p_video is null then 'insert' else 'update' end, v.titulo, jsonb_build_object('publicado', v.publicado_em is not null,
    'para', case when todos then 'todas as faixas' else (select string_agg(nome, ', ' order by ordem) from (select distinct on (nome) nome, ordem from public.niveis where id = any (escolhidas) order by nome, ordem) x) end));
  return v.id;
end $$;

create function public.apagar_video(p_video uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.videos := privado.video_de(p_video);
begin
  delete from public.videos where id = v.id;
  perform privado.registrar(v.academia_id, 'videos', 'delete', v.titulo, '{}');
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
