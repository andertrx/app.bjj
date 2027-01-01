#!/usr/bin/env bash
# Vinte alunos disputam ao mesmo tempo 5 vagas de um evento pago. Só 5 podem conseguir, e a mesma inscrição enviada de novo não se repete. Roda no Supabase LOCAL e limpa o que criou.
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
AC=$(q "$ENTRAR select criar_academia('Evento', 'Recife', '#22b196', 'Matriz')")
UN=$(q "select id from unidades where academia_id = '$AC'")
EV=$(q "$ENTRAR select salvar_evento('$AC', null, jsonb_build_object('tipo', 'seminario', 'titulo', 'Disputado', 'local', 'Tatame', 'comeca', to_char(now() + interval '9 days', 'YYYY-MM-DD HH24:MI'), 'vagas', 5, 'preco', 1000, 'publicado', true))")
T=$(mktemp -d)
ALUNOS=()
for i in $(seq 1 20); do ALUNOS+=("$(q "$ENTRAR select salvar_aluno('$AC', null, jsonb_build_object('nome', 'Aluno $i', 'nascimento', '1990-01-01', 'inicio', '2026-01-01', 'unidade_id', '$UN'))")"); done
for a in "${ALUNOS[@]}"; do
  # A internet ruim manda a mesma inscrição duas vezes.
  for v in a b; do q "$ENTRAR select inscrever_pela_equipe('$EV', '$a', '$a', 1000)" >"$T/$a.$v" 2>&1 & done
done
wait
TOTAL=$(q "select count(*) || '/' || count(distinct aluno_id) || '/' || (select count(*) from cobrancas where academia_id = '$AC') from evento_inscricoes where evento_id = '$EV'")
ESTRANHO=$(cat "$T"/* | grep ERROR | grep -v 'As vagas acabaram' || true); rm -r "$T"
echo "inscrições/pessoas/cobranças: $TOTAL; erros inesperados: ${ESTRANHO:-nenhum}"
[ "$TOTAL" = 5/5/5 ] && [ -z "$ESTRANHO" ] && echo "ok: ninguém a mais no evento"
