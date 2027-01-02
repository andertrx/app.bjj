-- Conta as aulas de um aluno desde a última graduação sem reler a tabela de turmas a cada treino.
-- Antes, cada presença percorria as turmas de todas as academias: a lista de graduação piorava a cada cliente novo.
create index if not exists turmas_modalidade_id_idx on public.turmas (modalidade_id);

-- As turmas da modalidade são buscadas uma vez. Parte sempre dos treinos do aluno, um a um: como junção,
-- o banco às vezes começava por todas as aulas da academia. Em plpgsql o plano é reaproveitado de um aluno para o outro.
create or replace function privado.aulas_desde(p_aluno uuid, p_modalidade uuid, p_data date, p_inclusive boolean) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  das_turmas uuid[] := array(select id from public.turmas where modalidade_id = p_modalidade);
begin
  return (select count(*) from public.presencas p where p.aluno_id = p_aluno and p.situacao = 'confirmada'
    and (select a.turma_id = any(das_turmas) and (a.data > p_data or (p_inclusive and a.data = p_data)) from public.aulas a where a.id = p.aula_id));
end $$;
