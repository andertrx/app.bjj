#!/usr/bin/env bash
# Vinte pessoas disputam ao mesmo tempo 5 vagas. Só 5 podem conseguir. Roda no Supabase LOCAL e limpa o que criou.
set -euo pipefail
B=postgresql://postgres:postgres@127.0.0.1:54322/postgres
q() { psql "$B" -qAt -v ON_ERROR_STOP=1 -c "$1"; }
DONO=$(q "select gen_random_uuid()")
limpar() {
  q "set session_replication_role = replica;
     create temp table ac as select academia_id as id from vinculos where conta_id = '$DONO';
     do \$\$ declare t text; begin
       for t in select table_name from information_schema.columns where table_schema = 'public' and column_name = 'academia_id' loop
         execute format('delete from public.%I where academia_id in (select id from ac)', t);
       end loop; end \$\$;
     delete from academias where id in (select id from ac);
     delete from consentimentos where conta_id = '$DONO'; delete from contas where id = '$DONO'; delete from auth.users where id = '$DONO';" >/dev/null
}
trap limpar EXIT
ENTRAR="set role authenticated; set request.jwt.claims = '{\"sub\":\"$DONO\",\"role\":\"authenticated\"}';"
q "insert into auth.users (id, email, email_confirmed_at, aud, role) values ('$DONO', '$DONO@teste.local', now(), 'authenticated', 'authenticated');
   insert into consentimentos (conta_id, termo_id) select '$DONO', id from termos where vigente;"
AC=$(q "$ENTRAR select criar_academia('Disputa', 'Recife', '#22b196', 'Matriz')")
UN=$(q "select id from unidades where academia_id = '$AC'")
ALUNOS=$(q "$ENTRAR select salvar_aluno('$AC', null, jsonb_build_object('nome', 'Aluno ' || i, 'nascimento', '1990-01-01', 'inicio', '2026-01-01', 'unidade_id', '$UN')) from generate_series(1, 20) i")
turma() { q "$ENTRAR select salvar_turma('$AC', null, jsonb_build_object('nome', '$1', 'vagas', 5, 'exige_reserva', $2, 'unidade_id', '$UN', 'horarios', (select jsonb_agg(jsonb_build_object('dia', d, 'hora', '23:59', 'duracao', 60)) from generate_series(0, 6) d)))"; }
R=$(turma Reserva true); F=$(turma Fixa false)
AULA=$(q "select id from aulas where turma_id = '$R' order by data desc limit 1")
for a in $ALUNOS; do
  q "$ENTRAR select reservar_aula('$AULA', '$a')" >/dev/null &
  q "$ENTRAR select inscrever_aluno('$F', '$a')" >/dev/null &
done
# A grade muda no meio da disputa: não pode travar nem perder ninguém.
q "$ENTRAR select ver_agenda('$AC', current_date + 50)" >/dev/null &
falhas=0; for j in $(jobs -p); do wait "$j" || falhas=$((falhas + 1)); done
RES=$(q "select count(*) filter (where situacao = 'confirmada') || '/' || count(*) filter (where situacao = 'espera') from reservas where aula_id = '$AULA'")
INS=$(q "select count(*) filter (where situacao = 'inscrito') || '/' || count(*) filter (where situacao = 'espera') from turma_alunos where turma_id = '$F'")
echo "reservas confirmadas/espera: $RES; inscritos/espera: $INS; falhas: $falhas"
[ "$RES" = 5/15 ] && [ "$INS" = 5/15 ] && [ "$falhas" = 0 ] && echo "ok: ninguém a mais na última vaga"
