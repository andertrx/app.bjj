#!/usr/bin/env bash
# Vinte vendas disputam ao mesmo tempo 5 conjuntos de kimono e faixa. Só 5 podem conseguir, e a mesma venda enviada de novo não se repete. Roda no Supabase LOCAL e limpa o que criou.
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
AC=$(q "$ENTRAR select criar_academia('Estoque', 'Recife', '#22b196', 'Matriz')")
UN=$(q "select id from unidades where academia_id = '$AC'")
ALUNO=$(q "$ENTRAR select salvar_aluno('$AC', null, jsonb_build_object('nome', 'Aluno Teste', 'nascimento', '1990-01-01', 'inicio', '2026-01-01', 'unidade_id', '$UN'))")
produto() {
  local p; p=$(q "$ENTRAR select salvar_produto('$AC', null, jsonb_build_object('nome', '$1', 'categoria', 'outro', 'preco', 1000, 'avisar_em', 0))")
  q "$ENTRAR select criar_variacoes('$p', '{}', '{}')" >/dev/null
  local v; v=$(q "select id from produto_variacoes where produto_id = '$p'")
  q "$ENTRAR select dar_entrada('$p', '[{\"id\":\"$v\",\"quantidade\":5}]')" >/dev/null
  echo "$v"
}
HOJE=$(q "select privado.hoje('$AC')")
K=$(produto Kimono); F=$(produto Faixa)
# $1 e $2: as peças, em ordem trocada entre as vendas, para provar que uma não trava a outra. $3: chave do envio.
vender() { q "$ENTRAR select vender('$ALUNO', '$ALUNO', '[{\"variacao\":\"$1\",\"quantidade\":1},{\"variacao\":\"$2\",\"quantidade\":1}]', 2000, '$HOJE', false, '$3')"; }
T=$(mktemp -d)
for i in $(seq 1 20); do
  c=$(q "select gen_random_uuid()")
  if [ $((i % 2)) = 0 ]; then a=$K; b=$F; else a=$F; b=$K; fi
  # A internet ruim manda a mesma venda duas vezes.
  vender "$a" "$b" "$c" >"$T/$i.a" 2>&1 &
  vender "$a" "$b" "$c" >"$T/$i.b" 2>&1 &
done
wait
VENDAS=$(q "select count(*) || '/' || (select count(*) from cobrancas where academia_id = '$AC') from pedidos where academia_id = '$AC'")
SALDO=$(q "select privado.saldo('$K') || '/' || privado.saldo('$F')")
# A única recusa aceita é a falta da peça.
ESTRANHO=$(cat "$T"/* | grep ERROR | grep -v 'acabou\|Só há\|só há' || true); rm -r "$T"
echo "pedidos/cobranças: $VENDAS; sobra de kimono/faixa: $SALDO; erros inesperados: ${ESTRANHO:-nenhum}"
[ "$VENDAS" = 5/5 ] && [ "$SALDO" = 0/0 ] && [ -z "$ESTRANHO" ] && echo "ok: ninguém a mais na última peça"
