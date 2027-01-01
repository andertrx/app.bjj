-- Fase 7.1: índices para o sistema não ficar mais lento a cada academia nova.
-- Os que existiam começam pela academia; estas buscas chegam só com o aluno, a turma ou o responsável.
create index on public.presencas (aluno_id);
create index on public.reservas (aluno_id);
create index on public.turma_alunos (aluno_id);
create index on public.turma_alunos (turma_id); -- o único que havia só cobre as inscrições em vigor
create index on public.graduacoes (aluno_id);
create index on public.responsabilidades (responsavel_id);
create index on public.aluno_documentos (aluno_id);
create index on public.aluno_observacoes (aluno_id);
create index on public.aluno_situacoes (aluno_id);
create index on public.aluno_consentimentos (aluno_id);
create index on public.contatos_retencao (aluno_id);
create index on public.saude_acessos (aluno_id);
create index on public.evento_inscricoes (aluno_id);
create index on public.pedidos (aluno_id);

-- Parte sempre dos treinos do aluno, um a um. Como junção, o banco às vezes começava por todas as aulas da academia.
create or replace function privado.aulas_desde(p_aluno uuid, p_modalidade uuid, p_data date, p_inclusive boolean) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.presencas p where p.aluno_id = p_aluno and p.situacao = 'confirmada'
    and (select t.modalidade_id = p_modalidade and (a.data > p_data or (p_inclusive and a.data = p_data)) from public.aulas a join public.turmas t on t.id = a.turma_id where a.id = p.aula_id);
$$;

-- A permissão é a mesma para a lista toda: confere uma vez, e não a cada aluno. Com 600 alunos, caiu de 4 segundos para menos de meio.
create or replace function public.ver_graduacao(p_academia uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  todos boolean := privado.alcance_total(p_academia, 'graduacao.ver');
  registra boolean := privado.tem_permissao(p_academia, 'graduacao.registrar');
  registra_todos boolean := privado.alcance_total(p_academia, 'graduacao.registrar');
  informa boolean := registra or privado.tem_permissao(p_academia, 'graduacao.configurar');
  informa_todos boolean := registra_todos or privado.alcance_total(p_academia, 'graduacao.configurar');
  eu uuid := auth.uid();
begin
  perform privado.exigir_permissao(p_academia, 'graduacao.ver');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', coalesce(p.nome_social, p.nome), 'foto', p.foto, 'nascimento', p.nascimento,
        -- Ninguém gradua a si mesmo.
        'pode', p.conta_id is distinct from eu and (registra_todos or (registra and privado.meu_aluno(p.id))),
        'pode_informar', p.conta_id is distinct from eu and (informa_todos or (informa and privado.meu_aluno(p.id))))
      || privado.situacao_graduacao(p.id) order by lower(extensions.unaccent(coalesce(p.nome_social, p.nome))), p.id), '[]')
    from public.alunos a join public.pessoas p on p.id = a.id
    where a.academia_id = p_academia and a.situacao = 'ativo' and a.removido_em is null and (todos or privado.meu_aluno(a.id)));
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
