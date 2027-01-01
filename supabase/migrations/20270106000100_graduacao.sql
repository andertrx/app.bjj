-- Fase 3.2: graduação (trilhas, faixas, exigências, registro, certificado) e plano da aula.
-- Nenhuma faixa ou exigência fica no código: cada academia edita a própria cópia do modelo.

create type public.criterio_idade as enum ('completa', 'ano'); -- ano: idade que a pessoa faz no ano corrente
create type public.tipo_graduacao as enum ('inicial', 'promocao');

-- Modelos da plataforma, copiados para cada academia.
create table public.modelos_graduacao (
  codigo text primary key,
  modalidade text not null,
  ordem smallint not null,
  dados jsonb not null
);

create table public.trilhas (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  modalidade_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 2 and 40),
  criterio public.criterio_idade not null default 'ano',
  idade_min smallint check (idade_min between 0 and 99),
  idade_max smallint check (idade_max between 0 and 99),
  ordem smallint not null,
  conferida_em timestamptz, -- nulo: modelo ainda não conferido pela academia
  conferida_por uuid references public.contas (id) on delete set null,
  check (idade_min <= idade_max),
  foreign key (academia_id, modalidade_id) references public.modalidades (academia_id, id),
  unique (academia_id, id)
);

create table public.niveis (
  id uuid primary key default gen_random_uuid(),
  academia_id uuid not null,
  trilha_id uuid not null,
  ordem smallint not null,
  nome text not null check (char_length(btrim(nome)) between 2 and 40),
  cor text not null check (cor ~ '^#[0-9a-f]{6}$'),
  cor_central text check (cor_central ~ '^#[0-9a-f]{6}$'),
  cor_alternada text check (cor_alternada ~ '^#[0-9a-f]{6}$'),
  cor_ponteira text not null check (cor_ponteira ~ '^#[0-9a-f]{6}$'),
  cor_borda text check (cor_borda ~ '^#[0-9a-f]{6}$'),
  cor_grau text not null check (cor_grau ~ '^#[0-9a-f]{6}$'),
  graus_max smallint not null check (graus_max between 0 and 10),
  ativo boolean not null default true,
  foreign key (academia_id, trilha_id) references public.trilhas (academia_id, id),
  unique (academia_id, id),
  unique (trilha_id, ordem) deferrable initially deferred
);

-- Para chegar à faixa (grau 0) ou ao grau. Coluna vazia: não exige.
-- A faixa conta desde que a pessoa recebeu a faixa anterior; o grau, desde a última graduação.
create table public.exigencias (
  academia_id uuid not null,
  nivel_id uuid not null,
  grau smallint not null check (grau between 0 and 10),
  aulas smallint check (aulas between 1 and 5000),
  meses smallint check (meses between 1 and 240),
  idade smallint check (idade between 1 and 99),
  primary key (nivel_id, grau),
  foreign key (academia_id, nivel_id) references public.niveis (academia_id, id) on delete cascade
);

-- Passagem entre trilhas: da última faixa infantil para as opções no adulto.
create table public.nivel_equivalencias (
  academia_id uuid not null,
  de_nivel uuid not null,
  para_nivel uuid not null,
  primary key (de_nivel, para_nivel),
  foreign key (academia_id, de_nivel) references public.niveis (academia_id, id) on delete cascade,
  foreign key (academia_id, para_nivel) references public.niveis (academia_id, id) on delete cascade
);

-- Só inclusão. Erro se corrige com anulação justificada, que também fica guardada.
create table public.graduacoes (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  academia_id uuid not null,
  aluno_id uuid not null,
  nivel_id uuid not null,
  grau smallint not null check (grau between 0 and 10),
  tipo public.tipo_graduacao not null,
  data date not null,
  -- Só na inicial: o que a pessoa já tinha antes do sistema.
  faixa_desde date,
  aulas_grau smallint not null default 0 check (aulas_grau between 0 and 9999),
  aulas_faixa smallint not null default 0 check (aulas_faixa between 0 and 9999),
  exigencias jsonb, -- o que era exigido e o que a pessoa tinha, na época
  observacao text check (char_length(observacao) <= 500),
  justificativa text check (char_length(justificativa) <= 500),
  codigo text unique default encode(extensions.gen_random_bytes(10), 'hex'), -- certificado
  por uuid references public.contas (id) on delete set null,
  criado_em timestamptz not null default now(),
  anulada_em timestamptz,
  anulada_por uuid references public.contas (id) on delete set null,
  anulada_motivo text check (char_length(anulada_motivo) <= 500),
  check (faixa_desde <= data),
  foreign key (academia_id, aluno_id) references public.alunos (academia_id, id),
  foreign key (academia_id, nivel_id) references public.niveis (academia_id, id)
);
create index on public.graduacoes (academia_id, aluno_id, data desc, seq desc) where anulada_em is null;
create index on public.graduacoes (nivel_id);

create table public.aula_planos (
  aula_id uuid primary key,
  academia_id uuid not null,
  plano text check (char_length(plano) <= 4000),
  resumo text check (char_length(resumo) <= 4000),
  por uuid references public.contas (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  foreign key (academia_id, aula_id) references public.aulas (academia_id, id) on delete cascade
);

do $$
declare t text;
begin
  foreach t in array array['modelos_graduacao', 'trilhas', 'niveis', 'exigencias', 'nivel_equivalencias', 'graduacoes', 'aula_planos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create function privado.protege_graduacao() returns trigger
language plpgsql set search_path = '' as $$
declare livres text[] := array['por', 'anulada_em', 'anulada_por', 'anulada_motivo', 'observacao', 'justificativa', 'codigo'];
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - livres = to_jsonb(old) - livres
    and (new.por is null or new.por = old.por) and (new.observacao is null or new.observacao = old.observacao)
    and (new.justificativa is null or new.justificativa = old.justificativa) and (new.codigo is null or new.codigo = old.codigo)
    and (old.anulada_em is null or new.anulada_em = old.anulada_em) then return new; end if;
  raise exception 'O histórico de graduação não pode ser alterado.' using errcode = '42501';
end $$;
create trigger protege before update or delete on public.graduacoes for each row execute function privado.protege_graduacao();
-- A cópia automática do modelo não é alteração de ninguém: fica fora do histórico.
create trigger auditar after insert or update or delete on public.trilhas for each row when (coalesce(current_setting('privado.copiando', true), '') <> 'sim') execute function privado.auditar();
create trigger auditar after insert or update or delete on public.niveis for each row when (coalesce(current_setting('privado.copiando', true), '') <> 'sim') execute function privado.auditar();

insert into public.permissoes (codigo, area, titulo, descricao, ordem) values
  ('aulas.planejar', 'Turmas', 'Plano e resumo da aula', 'Professor: só nas aulas dele', 22),
  ('graduacao.ver', 'Graduação', 'Ver aptos a graduar', 'Quem cumpre as exigências e o que falta. Professor: só os alunos dele', 40),
  ('graduacao.registrar', 'Graduação', 'Registrar faixa ou grau', 'Professor: só os alunos dele', 41),
  ('graduacao.anular', 'Graduação', 'Anular graduação', 'Com justificativa, que fica guardada', 42),
  ('graduacao.configurar', 'Graduação', 'Configurar faixas e exigências', 'Nomes, cores, graus e o que cada passo exige', 43);
insert into public.permissoes_padrao (papel, permissao, modo) values
  ('dono', 'aulas.planejar', 'sempre'), ('gestor', 'aulas.planejar', 'ligada'), ('professor', 'aulas.planejar', 'ligada'),
  ('dono', 'graduacao.ver', 'sempre'), ('gestor', 'graduacao.ver', 'ligada'), ('professor', 'graduacao.ver', 'ligada'),
  -- Quem gradua é o professor. Dono e gestor só se a academia ligar.
  ('dono', 'graduacao.registrar', 'desligada'), ('gestor', 'graduacao.registrar', 'desligada'), ('professor', 'graduacao.registrar', 'ligada'),
  ('dono', 'graduacao.anular', 'sempre'), ('gestor', 'graduacao.anular', 'desligada'), ('professor', 'graduacao.anular', 'desligada'),
  ('dono', 'graduacao.configurar', 'sempre'), ('gestor', 'graduacao.configurar', 'ligada'), ('professor', 'graduacao.configurar', 'desligada');

create or replace function public.definir_permissao_papel(p_academia uuid, p_papel public.papel, p_permissao text, p_permitido boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_permissao(p_academia, 'permissoes.gerenciar');
  if not privado.tem_papel(p_academia, 'dono') and (privado.tem_papel(p_academia, p_papel) or not privado.tem_permissao(p_academia, p_permissao)) then
    raise exception 'Você não pode alterar as próprias permissões nem conceder o que não tem.' using errcode = '42501';
  end if;
  -- Agora o dono tem uma permissão que ele mesmo liga: graduar. Ninguém mais mexe nela.
  if p_papel = 'dono' and not privado.tem_papel(p_academia, 'dono') then perform privado.negar(); end if;
  if not exists (select 1 from public.permissoes_padrao where papel = p_papel and permissao = p_permissao and modo <> 'sempre') then
    raise exception 'Essa permissão não pode ser alterada para esta função.' using errcode = 'P0001';
  end if;
  insert into public.papel_permissoes values (p_academia, p_papel, p_permissao, p_permitido)
  on conflict (academia_id, papel, permissao) do update set permitido = excluded.permitido;
end $$;

-- ---------------------------------------------------------------- modelos iniciais
-- PONTO DE PARTIDA, A CONFERIR COM A FEDERAÇÃO. Quantidade de aulas é sugestão da plataforma: federação nenhuma foi consultada sobre ela.

do $$
declare
  preto text := '#17181a'; branco text := '#f3f1ea'; vermelho text := '#b3201f';
  comum jsonb := jsonb_build_object('cor_ponteira', preto, 'cor_grau', branco, 'graus_max', 4);
  ponta jsonb := jsonb_build_object('cor_ponteira', vermelho, 'cor_borda', branco, 'cor_grau', branco);
  graus jsonb; kids jsonb; f jsonb; x record;
begin
  graus := (select jsonb_agg(jsonb_build_object('grau', g, 'aulas', 30)) from generate_series(1, 4) g);
  insert into public.modelos_graduacao values ('bjj-adulto', 'Jiu-jitsu', 2, jsonb_build_object('nome', 'Adulto', 'criterio', 'ano', 'idade_min', 16, 'niveis', jsonb_build_array(
    comum || jsonb_build_object('nome', 'branca', 'cor', branco, 'exigencias', graus),
    comum || jsonb_build_object('nome', 'azul', 'cor', '#1f4fa3', 'exigencias', graus || jsonb_build_array(jsonb_build_object('grau', 0, 'aulas', 150, 'idade', 16))),
    comum || jsonb_build_object('nome', 'roxa', 'cor', '#5b2d86', 'exigencias', graus || jsonb_build_array(jsonb_build_object('grau', 0, 'aulas', 150, 'meses', 24, 'idade', 16))),
    comum || jsonb_build_object('nome', 'marrom', 'cor', '#5f3a22', 'exigencias', graus || jsonb_build_array(jsonb_build_object('grau', 0, 'aulas', 150, 'meses', 18, 'idade', 18))),
    ponta || jsonb_build_object('nome', 'preta', 'cor', preto, 'graus_max', 6, 'exigencias', jsonb_build_array(jsonb_build_object('grau', 0, 'aulas', 150, 'meses', 12, 'idade', 19))
      || (select jsonb_agg(jsonb_build_object('grau', g, 'meses', case when g <= 3 then 36 else 60 end)) from generate_series(1, 6) g)),
    ponta || jsonb_build_object('nome', 'vermelha e preta', 'cor', vermelho, 'cor_alternada', preto, 'graus_max', 0, 'exigencias', jsonb_build_array(jsonb_build_object('grau', 0, 'meses', 84))),
    ponta || jsonb_build_object('nome', 'vermelha e branca', 'cor', vermelho, 'cor_alternada', branco, 'graus_max', 0, 'exigencias', jsonb_build_array(jsonb_build_object('grau', 0, 'meses', 84))),
    ponta || jsonb_build_object('nome', 'vermelha', 'cor', vermelho, 'graus_max', 0, 'exigencias', jsonb_build_array(jsonb_build_object('grau', 0, 'meses', 120))))));
  graus := (select jsonb_agg(jsonb_build_object('grau', g, 'aulas', 20)) from generate_series(1, 4) g);
  kids := jsonb_build_array(comum || jsonb_build_object('nome', 'branca', 'cor', branco, 'exigencias', graus, 'vira', '["branca"]'::jsonb));
  for x in select * from (values (1, 'cinza', '#83898f', 4, '["branca", "azul"]'), (2, 'amarela', '#e5b421', 7, '["branca", "azul"]'), (3, 'laranja', '#d9691e', 10, '["branca", "azul"]'), (4, 'verde', '#2b7a45', 13, '["azul", "roxa"]')) v(o, nome, cor, idade, vira) order by o loop
    f := comum || jsonb_build_object('cor', x.cor, 'vira', x.vira::jsonb, 'exigencias', graus || jsonb_build_array(jsonb_build_object('grau', 0, 'aulas', 100, 'idade', x.idade)));
    kids := kids || jsonb_build_array(f || jsonb_build_object('nome', x.nome || ' e branca', 'cor_central', branco), f || jsonb_build_object('nome', x.nome), f || jsonb_build_object('nome', x.nome || ' e preta', 'cor_central', preto));
  end loop;
  insert into public.modelos_graduacao values ('bjj-infantil', 'Jiu-jitsu', 1, jsonb_build_object('nome', 'Infantil', 'criterio', 'ano', 'idade_min', 4, 'idade_max', 15, 'niveis', kids));
end $$;

create function privado.gravar_exigencias(p_academia uuid, p_nivel uuid, p jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.exigencias (academia_id, nivel_id, grau, aulas, meses, idade)
  select p_academia, p_nivel, x.grau, x.aulas, x.meses, x.idade from jsonb_to_recordset(p) x(grau smallint, aulas smallint, meses smallint, idade smallint)
  where x.aulas is not null or x.meses is not null or x.idade is not null;
$$;

create function privado.copiar_modelos(p_academia uuid, p_modalidade uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; n record; tr uuid; ni uuid;
begin
  perform set_config('privado.copiando', 'sim', true);
  for m in select mo.ordem, mo.dados from public.modelos_graduacao mo join public.modalidades d on d.id = p_modalidade and d.nome = mo.modalidade order by mo.ordem loop
    insert into public.trilhas (academia_id, modalidade_id, nome, criterio, idade_min, idade_max, ordem)
    values (p_academia, p_modalidade, m.dados ->> 'nome', (m.dados ->> 'criterio')::public.criterio_idade, (m.dados ->> 'idade_min')::smallint, (m.dados ->> 'idade_max')::smallint, m.ordem) returning id into tr;
    for n in select x, o from jsonb_array_elements(m.dados -> 'niveis') with ordinality v(x, o) loop
      insert into public.niveis (academia_id, trilha_id, ordem, nome, cor, cor_central, cor_alternada, cor_ponteira, cor_borda, cor_grau, graus_max)
      values (p_academia, tr, n.o, n.x ->> 'nome', n.x ->> 'cor', n.x ->> 'cor_central', n.x ->> 'cor_alternada', n.x ->> 'cor_ponteira', n.x ->> 'cor_borda', n.x ->> 'cor_grau', (n.x ->> 'graus_max')::smallint) returning id into ni;
      perform privado.gravar_exigencias(p_academia, ni, n.x -> 'exigencias');
    end loop;
  end loop;
  insert into public.nivel_equivalencias (academia_id, de_nivel, para_nivel)
  select p_academia, de.id, para.id from public.modelos_graduacao mo, jsonb_array_elements(mo.dados -> 'niveis') x, jsonb_array_elements_text(x -> 'vira') v,
    public.niveis de, public.trilhas td, public.niveis para, public.trilhas tp
  where de.academia_id = p_academia and td.id = de.trilha_id and td.modalidade_id = p_modalidade and td.nome = mo.dados ->> 'nome' and de.nome = x ->> 'nome'
    and para.academia_id = p_academia and tp.id = para.trilha_id and tp.modalidade_id = p_modalidade and tp.id <> td.id and para.nome = v;
  perform set_config('privado.copiando', '', true);
end $$;

select privado.copiar_modelos(academia_id, id) from public.modalidades;
create or replace function privado.nova_academia() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  insert into public.modalidades (academia_id, nome) values (new.id, 'Jiu-jitsu') returning id into m;
  insert into public.regras_presenca (academia_id) values (new.id);
  insert into public.chaves_checkin (academia_id) values (new.id);
  perform privado.copiar_modelos(new.id, m);
  return null;
end $$;
-- ---------------------------------------------------------------- cálculo

create function privado.faixa(n public.niveis) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', n.id, 'nome', n.nome, 'cor', n.cor, 'corCentral', n.cor_central, 'corAlternada', n.cor_alternada,
    'corPonteira', n.cor_ponteira, 'corBordaPonteira', n.cor_borda, 'corGrau', n.cor_grau, 'grausMaximo', n.graus_max));
$$;

create function privado.graduacao_atual(p_aluno uuid) returns public.graduacoes
language sql stable security definer set search_path = '' as $$
  select g from public.graduacoes g where g.academia_id = (select academia_id from public.alunos where id = p_aluno) and g.aluno_id = p_aluno and g.anulada_em is null order by g.data desc, g.seq desc limit 1;
$$;
create function privado.faixa_de(p_aluno uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.faixa(n) || jsonb_build_object('grau', g.grau) from privado.graduacao_atual(p_aluno) g join public.niveis n on n.id = g.nivel_id;
$$;

-- Aulas confirmadas da modalidade a partir de uma graduação. No dia da promoção, a aula ainda vale para a anterior.
create function privado.aulas_desde(p_aluno uuid, p_modalidade uuid, p_data date, p_inclusive boolean) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.presencas p join public.aulas a on a.id = p.aula_id join public.turmas t on t.id = a.turma_id
  where p.aluno_id = p_aluno and p.situacao = 'confirmada' and t.modalidade_id = p_modalidade and (a.data > p_data or (p_inclusive and a.data = p_data));
$$;
create function privado.idade_na_trilha(t public.trilhas, p_nascimento date) returns integer
language sql stable security definer set search_path = '' as $$
  select case when t.criterio = 'ano' then extract(year from privado.hoje(t.academia_id))::int - extract(year from p_nascimento)::int
    else extract(year from age(privado.hoje(t.academia_id), p_nascimento))::int end;
$$;

-- Onde a pessoa está, qual é o próximo passo e o que falta.
create function privado.situacao_graduacao(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ac uuid; nasc date; hj date;
  g public.graduacoes; f public.graduacoes; n public.niveis; t public.trilhas; alvo public.niveis; e public.exigencias;
  tipo text; alvo_grau int; idade int; base date; aulas int; libera date; apto boolean; livre boolean; prog numeric; opcoes jsonb := '[]';
  r jsonb;
begin
  select a.academia_id, p.nascimento into ac, nasc from public.alunos a join public.pessoas p on p.id = a.id where a.id = p_aluno;
  hj := privado.hoje(ac);
  g := privado.graduacao_atual(p_aluno);
  if g.id is null then
    return jsonb_build_object('informada', false, 'trilha', (select x.id from public.trilhas x where x.academia_id = ac
      and (x.idade_min is null or privado.idade_na_trilha(x, nasc) >= x.idade_min) order by x.idade_min desc nulls last limit 1));
  end if;
  select * into n from public.niveis where id = g.nivel_id;
  select * into t from public.trilhas where id = n.trilha_id;
  select * into f from public.graduacoes where academia_id = ac and aluno_id = p_aluno and nivel_id = n.id and anulada_em is null order by data, seq limit 1;
  idade := privado.idade_na_trilha(t, nasc);
  r := jsonb_build_object('informada', true, 'faixa', privado.faixa(n), 'grau', g.grau, 'trilha', t.id, 'trilha_nome', t.nome, 'desde', g.data, 'faixa_desde', coalesce(f.faixa_desde, f.data), 'proximo', null);
  if idade > t.idade_max then
    opcoes := (select coalesce(jsonb_agg(privado.faixa(x) order by x.ordem), '[]') from public.nivel_equivalencias q join public.niveis x on x.id = q.para_nivel and x.ativo where q.de_nivel = n.id);
    return r || jsonb_build_object('proximo', jsonb_build_object('tipo', 'trilha', 'opcoes', opcoes, 'apto', true, 'livre', false, 'progresso', 1, 'tem', jsonb_build_object('idade', idade)));
  end if;
  if g.grau < n.graus_max then
    tipo := 'grau'; alvo := n; alvo_grau := g.grau + 1; base := g.data;
    aulas := case when g.tipo = 'inicial' then g.aulas_grau else 0 end + privado.aulas_desde(p_aluno, t.modalidade_id, g.data, g.tipo = 'inicial');
  else
    select * into alvo from public.niveis where trilha_id = t.id and ativo and ordem > n.ordem order by ordem limit 1;
    if alvo.id is null then return r; end if;
    tipo := 'faixa'; alvo_grau := 0; base := coalesce(f.faixa_desde, f.data);
    aulas := case when f.tipo = 'inicial' then greatest(f.aulas_faixa, f.aulas_grau) else 0 end + privado.aulas_desde(p_aluno, t.modalidade_id, f.data, f.tipo = 'inicial');
  end if;
  select * into e from public.exigencias where nivel_id = alvo.id and grau = alvo_grau;
  livre := e.nivel_id is null;
  libera := (base + make_interval(months => e.meses))::date;
  apto := not livre and coalesce(aulas >= e.aulas, true) and coalesce(hj >= libera, true) and coalesce(idade >= e.idade, true);
  prog := case when livre then null else least(1, coalesce(aulas::numeric / e.aulas, 1), coalesce(case when libera > base then (hj - base)::numeric / (libera - base) end, 1)) end;
  return r || jsonb_build_object('proximo', jsonb_build_object('tipo', tipo, 'faixa', privado.faixa(alvo), 'grau', alvo_grau, 'apto', apto, 'livre', livre, 'progresso', round(greatest(prog, 0), 3),
    'exige', jsonb_build_object('aulas', e.aulas, 'meses', e.meses, 'idade', e.idade), 'tem', jsonb_build_object('aulas', aulas, 'idade', idade), 'libera_em', libera));
end $$;

-- ---------------------------------------------------------------- registrar

create function privado.pode_graduar(p_academia uuid, p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (privado.alcance_total(p_academia, 'graduacao.registrar') or (privado.tem_permissao(p_academia, 'graduacao.registrar') and privado.meu_aluno(p_aluno)))
    and not exists (select 1 from public.pessoas where id = p_aluno and conta_id = (select auth.uid()));
$$;
-- A faixa com que a pessoa chegou: quem gradua ou quem organiza a graduação informa.
create function privado.pode_informar(p_academia uuid, p_aluno uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select privado.pode_graduar(p_academia, p_aluno)
    or ((privado.alcance_total(p_academia, 'graduacao.configurar') or (privado.tem_permissao(p_academia, 'graduacao.configurar') and privado.meu_aluno(p_aluno)))
      and not exists (select 1 from public.pessoas where id = p_aluno and conta_id = (select auth.uid())));
$$;

create function privado.registrar_graduacao_log(p_acao text, g public.graduacoes) returns void
language sql security definer set search_path = '' as $$
  select privado.registrar(g.academia_id, 'graduacoes', p_acao, g.aluno_id::text, jsonb_build_object('faixa', n.nome, 'grau', g.grau, 'graus', n.graus_max, 'tipo', g.tipo, 'data', g.data, 'fora', g.justificativa is not null))
  from public.niveis n where n.id = g.nivel_id;
$$;

-- Tudo ou nada: se um aluno do lote não puder, ninguém é graduado pela metade.
-- Cada item: aluno, nivel, grau e justificativa (obrigatória se não estiver apto ao próximo passo).
create function public.registrar_graduacoes(p_academia uuid, p_itens jsonb, p_data date, p_observacao text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  x record; al public.alunos; nome text; atual public.graduacoes; n0 public.niveis; n public.niveis; s jsonb; px jsonb; g public.graduacoes; just text; saida jsonb := '[]';
begin
  perform privado.exigir_permissao(p_academia, 'graduacao.registrar');
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 100 then raise exception 'Escolha de 1 a 100 alunos.' using errcode = 'P0001'; end if;
  if p_data is null or p_data > privado.hoje(p_academia) then raise exception 'A data da graduação não pode ser no futuro.' using errcode = 'P0001'; end if;
  for x in select * from jsonb_to_recordset(p_itens) i(aluno uuid, nivel uuid, grau smallint, justificativa text) order by aluno loop
    select * into al from public.alunos where id = x.aluno and academia_id = p_academia and removido_em is null for no key update;
    if al.id is null then perform privado.negar(); end if;
    if not privado.pode_graduar(p_academia, al.id) then raise exception 'Você só pode graduar alunos das suas turmas, e nunca a si.' using errcode = '42501'; end if;
    select coalesce(p.nome_social, p.nome) into nome from public.pessoas p where p.id = al.id;
    if al.situacao <> 'ativo' then raise exception '%: a matrícula não está ativa.', nome using errcode = 'P0001'; end if;
    atual := privado.graduacao_atual(al.id);
    if atual.id is null then raise exception '%: informe antes a faixa atual.', nome using errcode = 'P0001'; end if;
    if p_data < atual.data then raise exception '%: a data é anterior à última graduação.', nome using errcode = 'P0001'; end if;
    select * into n from public.niveis where id = x.nivel and academia_id = p_academia and ativo;
    if n.id is null or x.grau is null or x.grau not between 0 and n.graus_max then raise exception '%: faixa ou grau não existe.', nome using errcode = 'P0001'; end if;
    select * into n0 from public.niveis where id = atual.nivel_id;
    if (n.id = n0.id and x.grau <= atual.grau) or (n.trilha_id = n0.trilha_id and n.ordem < n0.ordem) then
      raise exception '% já tem esta graduação ou uma maior.', nome using errcode = 'P0001';
    end if;
    s := privado.situacao_graduacao(al.id);
    px := s -> 'proximo';
    just := nullif(btrim(x.justificativa), '');
    if not coalesce(case when px ->> 'tipo' = 'trilha' then x.grau = 0 and px -> 'opcoes' @> jsonb_build_array(jsonb_build_object('id', n.id))
        else ((px ->> 'apto')::boolean or (px ->> 'livre')::boolean) and (px #>> '{faixa,id}')::uuid = n.id and (px ->> 'grau')::int = x.grau end, false) then
      if char_length(coalesce(just, '')) < 5 then raise exception '%: fora das exigências. Escreva a justificativa.', nome using errcode = 'P0001'; end if;
    else just := null; end if;
    insert into public.graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data, exigencias, observacao, justificativa, por)
    values (p_academia, al.id, n.id, x.grau, 'promocao', p_data, px - 'faixa' - 'opcoes', nullif(btrim(p_observacao), ''), just, auth.uid()) returning * into g;
    perform privado.registrar_graduacao_log('insert', g);
    saida := saida || jsonb_build_object('aluno', al.id, 'codigo', g.codigo);
  end loop;
  return saida;
end $$;

create function public.informar_faixas(p_academia uuid, p_itens jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare x record; al public.alunos; nome text; d date; g public.graduacoes;
begin
  if (privado.tem_permissao(p_academia, 'graduacao.registrar') or privado.tem_permissao(p_academia, 'graduacao.configurar')) is not true then perform privado.negar(); end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 500 then raise exception 'Escolha de 1 a 500 alunos.' using errcode = 'P0001'; end if;
  for x in select * from jsonb_to_recordset(p_itens) i(aluno uuid, nivel uuid, grau smallint, data date, faixa_desde date, aulas_grau integer, aulas_faixa integer) order by aluno loop
    select * into al from public.alunos where id = x.aluno and academia_id = p_academia and removido_em is null for no key update;
    if al.id is null or not privado.pode_informar(p_academia, al.id) then perform privado.negar(); end if;
    select coalesce(p.nome_social, p.nome) into nome from public.pessoas p where p.id = al.id;
    if (privado.graduacao_atual(al.id)).id is not null then raise exception '% já tem faixa registrada.', nome using errcode = 'P0001'; end if;
    d := coalesce(x.data, al.inicio);
    if d > privado.hoje(p_academia) or x.faixa_desde > d then raise exception '%: confira as datas.', nome using errcode = 'P0001'; end if;
    if x.grau is null or not exists (select 1 from public.niveis where id = x.nivel and academia_id = p_academia and ativo and x.grau between 0 and graus_max) then raise exception '%: faixa ou grau não existe.', nome using errcode = 'P0001'; end if;
    if x.aulas_grau not between 0 and 9999 or x.aulas_faixa not between 0 and 9999 then raise exception '%: confira a quantidade de aulas.', nome using errcode = 'P0001'; end if;
    insert into public.graduacoes (academia_id, aluno_id, nivel_id, grau, tipo, data, faixa_desde, aulas_grau, aulas_faixa, por, codigo)
    values (p_academia, al.id, x.nivel, x.grau, 'inicial', d, x.faixa_desde, coalesce(x.aulas_grau, 0), coalesce(x.aulas_faixa, 0), auth.uid(), null) returning * into g;
    perform privado.registrar_graduacao_log('insert', g);
  end loop;
end $$;

-- Só a última, para a sequência continuar fazendo sentido.
create function public.anular_graduacao(p_graduacao uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.graduacoes;
begin
  select * into g from public.graduacoes where id = p_graduacao;
  if (privado.alcance_total(g.academia_id, 'graduacao.anular') or (privado.tem_permissao(g.academia_id, 'graduacao.anular') and privado.meu_aluno(g.aluno_id))) is not true
    or exists (select 1 from public.pessoas where id = g.aluno_id and conta_id = auth.uid()) then perform privado.negar(); end if;
  if char_length(coalesce(btrim(p_motivo), '')) < 5 then raise exception 'Escreva o motivo da anulação.' using errcode = 'P0001'; end if;
  perform 1 from public.alunos where id = g.aluno_id for no key update;
  if (privado.graduacao_atual(g.aluno_id)).id is distinct from g.id then raise exception 'Só a última graduação pode ser anulada.' using errcode = 'P0001'; end if;
  update public.graduacoes set anulada_em = now(), anulada_por = auth.uid(), anulada_motivo = btrim(p_motivo) where id = g.id;
  perform privado.registrar_graduacao_log('delete', g);
end $$;

-- ---------------------------------------------------------------- consultas

create function public.ver_graduacao(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare todos boolean := privado.alcance_total(p_academia, 'graduacao.ver');
begin
  perform privado.exigir_permissao(p_academia, 'graduacao.ver');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'foto', p.foto, 'nascimento', p.nascimento, 'pode', privado.pode_graduar(p_academia, p.id), 'pode_informar', privado.pode_informar(p_academia, p.id))
      || privado.situacao_graduacao(p.id) order by lower(extensions.unaccent(coalesce(p.nome_social, p.nome))), p.id), '[]')
    from public.alunos a join public.pessoas p on p.id = a.id
    where a.academia_id = p_academia and a.situacao = 'ativo' and a.removido_em is null and (todos or privado.meu_aluno(a.id)));
end $$;

create function public.ver_jornada(p_aluno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.alunos; equipe boolean := false;
begin
  select * into a from public.alunos where id = p_aluno and removido_em is null;
  if a.id is null or not privado.acompanha(a.id) then
    a := privado.aluno_para(p_aluno, 'alunos.ver');
    equipe := true;
  end if;
  return privado.situacao_graduacao(a.id) || jsonb_build_object(
    'pode', a.situacao = 'ativo' and privado.pode_graduar(a.academia_id, a.id), 'pode_informar', privado.pode_informar(a.academia_id, a.id),
    'pode_anular', equipe and (privado.alcance_total(a.academia_id, 'graduacao.anular') or (privado.tem_permissao(a.academia_id, 'graduacao.anular') and privado.meu_aluno(a.id))),
    'historico', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'faixa', privado.faixa(n), 'grau', g.grau, 'tipo', g.tipo, 'data', g.data, 'por', (select c.nome from public.contas c where c.id = g.por),
        'observacao', g.observacao, 'justificativa', case when equipe then g.justificativa end, 'codigo', case when g.anulada_em is null then g.codigo end, 'anulada_em', g.anulada_em, 'anulada_motivo', g.anulada_motivo) order by g.data desc, g.seq desc), '[]')
      from public.graduacoes g join public.niveis n on n.id = g.nivel_id where g.academia_id = a.academia_id and g.aluno_id = a.id and (equipe or g.anulada_em is null)));
end $$;

-- Página pública. De menores, só o primeiro nome e a inicial, a não ser para quem já pode ver o aluno.
create function public.ver_certificado(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.graduacoes; p public.pessoas; exibido text; partes text[];
begin
  select * into g from public.graduacoes where codigo = p_codigo;
  if g.id is null then return null; end if;
  select * into p from public.pessoas where id = g.aluno_id;
  exibido := coalesce(p.nome_social, p.nome);
  if privado.menor(p.id) and not coalesce(privado.acompanha(p.id) or privado.tem_permissao(g.academia_id, 'alunos.ver') or privado.meu_aluno(p.id), false) then
    partes := regexp_split_to_array(btrim(exibido), '\s+');
    exibido := partes[1] || case when cardinality(partes) > 1 then ' ' || left(partes[cardinality(partes)], 1) || '.' else '' end;
  end if;
  return (select jsonb_build_object('valido', g.anulada_em is null, 'nome', exibido, 'faixa', privado.faixa(n), 'grau', g.grau, 'data', g.data, 'por', (select c.nome from public.contas c where c.id = g.por),
      'modalidade', m.nome, 'academia', ac.nome, 'cidade', ac.cidade, 'cor', ac.cor, 'logo', ac.logo)
    from public.niveis n join public.trilhas t on t.id = n.trilha_id join public.modalidades m on m.id = t.modalidade_id join public.academias ac on ac.id = g.academia_id where n.id = g.nivel_id);
end $$;

-- ---------------------------------------------------------------- configurar

create function public.ver_trilhas(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_membro(p_academia) then perform privado.negar(); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'criterio', t.criterio, 'idade_min', t.idade_min, 'idade_max', t.idade_max, 'conferida_em', t.conferida_em,
      'niveis', (select coalesce(jsonb_agg(privado.faixa(n) || jsonb_build_object('ativo', n.ativo,
          'exigencias', (select coalesce(jsonb_agg(jsonb_build_object('grau', e.grau, 'aulas', e.aulas, 'meses', e.meses, 'idade', e.idade) order by e.grau), '[]') from public.exigencias e where e.nivel_id = n.id),
          'vira', (select coalesce(jsonb_agg(q.para_nivel), '[]') from public.nivel_equivalencias q where q.de_nivel = n.id)) order by n.ordem), '[]') from public.niveis n where n.trilha_id = t.id)) order by t.ordem), '[]')
    from public.trilhas t where t.academia_id = p_academia);
end $$;

create function privado.trilha_para(p_trilha uuid) returns public.trilhas
language plpgsql security definer set search_path = '' as $$
declare t public.trilhas;
begin
  select * into t from public.trilhas where id = p_trilha;
  if privado.alcance_total(t.academia_id, 'graduacao.configurar') is not true and privado.tem_permissao(t.academia_id, 'graduacao.configurar') is not true then perform privado.negar(); end if;
  perform 1 from public.trilhas where id = p_trilha for update;
  return t;
end $$;

create function public.salvar_trilha(p_academia uuid, p_trilha uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  perform privado.exigir_permissao(p_academia, 'graduacao.configurar');
  if p_trilha is null then
    insert into public.trilhas (academia_id, modalidade_id, nome, criterio, idade_min, idade_max, ordem, conferida_em, conferida_por)
    select p_academia, (select id from public.modalidades where academia_id = p_academia order by nome limit 1), btrim(p ->> 'nome'), (p ->> 'criterio')::public.criterio_idade, (p ->> 'idade_min')::smallint, (p ->> 'idade_max')::smallint,
      coalesce((select max(ordem) from public.trilhas where academia_id = p_academia), 0) + 1, now(), auth.uid() returning id into t;
  else
    if (privado.trilha_para(p_trilha)).academia_id <> p_academia then perform privado.negar(); end if;
    update public.trilhas set nome = btrim(p ->> 'nome'), criterio = (p ->> 'criterio')::public.criterio_idade, idade_min = (p ->> 'idade_min')::smallint, idade_max = (p ->> 'idade_max')::smallint where id = p_trilha returning id into t;
  end if;
  return t;
end $$;

create function public.mudar_trilha(p_trilha uuid, p_acao text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.trilhas := privado.trilha_para(p_trilha);
begin
  if p_acao = 'conferir' then update public.trilhas set conferida_em = now(), conferida_por = auth.uid() where id = t.id;
  elsif p_acao = 'apagar' then
    if exists (select 1 from public.graduacoes g join public.niveis n on n.id = g.nivel_id where n.trilha_id = t.id) then raise exception 'Há alunos graduados nesta trilha. Ela não pode ser apagada.' using errcode = 'P0001'; end if;
    delete from public.niveis where trilha_id = t.id;
    delete from public.trilhas where id = t.id;
  else raise exception 'Ação inválida.' using errcode = 'P0001'; end if;
end $$;

create function public.salvar_nivel(p_trilha uuid, p_nivel uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.trilhas := privado.trilha_para(p_trilha); n uuid := p_nivel; maxg smallint := (p ->> 'grausMaximo')::smallint; antes jsonb; depois jsonb;
begin
  if n is null then
    insert into public.niveis (academia_id, trilha_id, ordem, nome, cor, cor_ponteira, cor_grau, graus_max)
    values (t.academia_id, t.id, coalesce((select max(ordem) from public.niveis where trilha_id = t.id), 0) + 1, btrim(p ->> 'nome'), p ->> 'cor', p ->> 'corPonteira', p ->> 'corGrau', maxg) returning id into n;
  elsif not exists (select 1 from public.niveis where id = n and trilha_id = t.id) then perform privado.negar(); end if;
  if exists (select 1 from public.graduacoes g where g.nivel_id = n and g.anulada_em is null and g.grau > maxg and (privado.graduacao_atual(g.aluno_id)).id = g.id) then
    raise exception 'Há alunos com mais graus do que isso nesta faixa.' using errcode = 'P0001';
  end if;
  antes := (select jsonb_agg(to_jsonb(e) order by grau) from public.exigencias e where nivel_id = n);
  update public.niveis set nome = btrim(p ->> 'nome'), cor = p ->> 'cor', cor_central = p ->> 'corCentral', cor_alternada = p ->> 'corAlternada', cor_ponteira = p ->> 'corPonteira', cor_borda = p ->> 'corBordaPonteira', cor_grau = p ->> 'corGrau', graus_max = maxg where id = n;
  delete from public.exigencias where nivel_id = n;
  perform privado.gravar_exigencias(t.academia_id, n, (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(p -> 'exigencias') x where (x ->> 'grau')::int <= maxg));
  delete from public.nivel_equivalencias where de_nivel = n;
  insert into public.nivel_equivalencias (academia_id, de_nivel, para_nivel)
    select t.academia_id, n, x.id from public.niveis x where x.academia_id = t.academia_id and x.trilha_id <> t.id and p -> 'vira' ? x.id::text;
  depois := (select jsonb_agg(to_jsonb(e) order by grau) from public.exigencias e where nivel_id = n);
  if antes is distinct from depois then perform privado.registrar(t.academia_id, 'exigencias', 'update', btrim(p ->> 'nome'), '{}'); end if;
  return n;
end $$;

create function public.mudar_nivel(p_nivel uuid, p_acao text) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.niveis; v public.niveis;
begin
  select * into n from public.niveis where id = p_nivel;
  perform privado.trilha_para(n.trilha_id);
  select * into n from public.niveis where id = p_nivel;
  if p_acao in ('subir', 'descer') then
    if p_acao = 'subir' then select * into v from public.niveis where trilha_id = n.trilha_id and ordem < n.ordem order by ordem desc limit 1;
    else select * into v from public.niveis where trilha_id = n.trilha_id and ordem > n.ordem order by ordem limit 1; end if;
    if v.id is null then return; end if;
    update public.niveis set ordem = case when id = n.id then v.ordem else n.ordem end where id in (n.id, v.id);
  elsif p_acao = 'apagar' then
    if exists (select 1 from public.graduacoes where nivel_id = n.id) then update public.niveis set ativo = false where id = n.id;
    else delete from public.niveis where id = n.id; end if;
  elsif p_acao = 'reativar' then update public.niveis set ativo = true where id = n.id;
  else raise exception 'Ação inválida.' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------- faixa nas listas que já existem

alter function public.listar_alunos(uuid, text, public.situacao_aluno, uuid, integer) set schema privado;
create function public.listar_alunos(p_academia uuid, p_busca text default '', p_situacao public.situacao_aluno default null, p_unidade uuid default null, p_pular integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r || jsonb_build_object('alunos', (select coalesce(jsonb_agg(x || jsonb_build_object('faixa', privado.faixa_de((x ->> 'id')::uuid)) order by o), '[]') from jsonb_array_elements(r -> 'alunos') with ordinality v(x, o)))
  from privado.listar_alunos(p_academia, p_busca, p_situacao, p_unidade, p_pular) r;
$$;
alter function public.ver_chamada(uuid) set schema privado;
create function public.ver_chamada(p_aula uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r || jsonb_build_object('alunos', (select coalesce(jsonb_agg(x || jsonb_build_object('faixa', privado.faixa_de((x ->> 'id')::uuid)) order by o), '[]') from jsonb_array_elements(r -> 'alunos') with ordinality v(x, o)))
  from privado.ver_chamada(p_aula) r;
$$;

-- ---------------------------------------------------------------- plano e resumo da aula

create function public.ver_plano_aula(p_aula uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.aulas := privado.aula_para(p_aula, 'aulas.planejar');
begin
  return coalesce((select jsonb_build_object('plano', p.plano, 'resumo', p.resumo, 'por', c.nome, 'atualizado_em', p.atualizado_em) from public.aula_planos p left join public.contas c on c.id = p.por where p.aula_id = a.id), '{"plano": null, "resumo": null, "por": null}')
    -- O que foi feito na aula anterior da mesma turma ajuda a planejar.
    || jsonb_build_object('anterior', (select jsonb_build_object('data', b.data, 'resumo', p.resumo) from public.aulas b join public.aula_planos p on p.aula_id = b.id and p.resumo is not null where b.turma_id = a.turma_id and (b.data, b.hora) < (a.data, a.hora) order by b.data desc, b.hora desc limit 1));
end $$;
create function public.salvar_plano_aula(p_aula uuid, p_plano text, p_resumo text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.aulas := privado.aula_para(p_aula, 'aulas.planejar');
begin
  insert into public.aula_planos (aula_id, academia_id, plano, resumo, por) values (a.id, a.academia_id, nullif(btrim(p_plano), ''), nullif(btrim(p_resumo), ''), auth.uid())
  on conflict (aula_id) do update set plano = excluded.plano, resumo = excluded.resumo, por = excluded.por, atualizado_em = now();
end $$;

-- ---------------------------------------------------------------- histórico, exportação e exclusão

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
      when a.tabela in ('pessoas', 'pessoa_privado', 'alunos', 'responsabilidades', 'turma_alunos', 'matriculas', 'aluno_saude', 'aluno_documentos', 'acessos_pessoa', 'exclusoes', 'graduacoes')
        then case when ve_alunos then coalesce((select coalesce(p.nome_social, p.nome) from public.pessoas p where p.id::text = a.alvo and p.academia_id = p_academia), 'pessoa removida') else 'uma pessoa' end
      else a.alvo end,
    a.antes, a.depois, a.criado_em
  from public.auditoria a left join public.contas c on c.id = a.conta_id
  where a.academia_id = p_academia and (p_antes_de is null or a.id < p_antes_de)
  order by a.id desc limit 50;
end $$;

-- Ao excluir os dados da pessoa, ficam só os números: textos e certificados somem.
create function privado.limpar_graduacao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.graduacoes set observacao = null, justificativa = null, codigo = null, anulada_motivo = null where aluno_id = new.id and academia_id = new.academia_id;
  return null;
end $$;
create trigger limpar_graduacao after update of removido_em on public.alunos for each row when (old.removido_em is null and new.removido_em is not null) execute function privado.limpar_graduacao();

alter function public.exportar_meus_dados() set schema privado;
alter function privado.exportar_meus_dados() rename to exportar_com_presencas;
create function public.exportar_meus_dados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.exportar_com_presencas() || jsonb_build_object('graduacoes', (
    select coalesce(jsonb_agg(jsonb_build_object('academia', ac.nome, 'aluno', p.nome, 'faixa', n.nome, 'grau', g.grau, 'data', g.data, 'observacao', g.observacao, 'certificado', g.codigo) order by g.data, g.seq), '[]')
    from public.graduacoes g join public.pessoas p on p.id = g.aluno_id join public.niveis n on n.id = g.nivel_id join public.academias ac on ac.id = g.academia_id
    where g.anulada_em is null and (p.conta_id = (select auth.uid()) or ((p.conta_id is null or privado.menor(p.id)) and exists (select 1 from public.responsabilidades r join public.pessoas rp on rp.id = r.responsavel_id where r.aluno_id = p.id and rp.conta_id = (select auth.uid()))))));
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.ver_convite(text), public.ver_matricula(text), public.ver_certificado(text) to anon;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.eh_membro(uuid), privado.tem_permissao(uuid, text), privado.academia_do_arquivo(text),
  privado.envia_arquivo(text), privado.le_arquivo(text, text), privado.apaga_arquivo(text, text) to authenticated;
