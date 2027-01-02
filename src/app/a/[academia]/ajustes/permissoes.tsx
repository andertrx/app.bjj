import { useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { nomePapel, type Papel } from '@/dados/acesso';
import { usePermissoes } from '@/dados/consultas';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

const PAPEIS: Papel[] = ['gestor', 'recepcao', 'professor'];

export default function Permissoes() {
  const router = useRouter();
  const { academia, peca, pode, ehDono } = useAcademia();
  const permissoes = usePermissoes(academia.id);
  const { executar } = useAcao();
  if (!pode('permissoes.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;

  return (
    <Pagina estreita titulo="Permissões" texto="As mudanças valem na hora. O professor só vê o financeiro se você ligar aqui, parte por parte. Para tratar uma pessoa de forma diferente, abra a ficha dela em Equipe. O dono vê tudo; se também dá aulas, marque a função Professor na ficha dele." voltarPara={`/a/${academia.id}/ajustes`}>
      <Consulta consulta={permissoes}>
        {({ catalogo, padroes, ligada }) =>
          (ehDono ? (['dono', ...PAPEIS] as Papel[]) : PAPEIS).map((papel) => {
            const itens = catalogo.filter((c) => padroes.some((d) => d.papel === papel && d.permissao === c.codigo && d.modo !== 'sempre'));
            const proprio = !ehDono && academia.papeis.includes(papel);
            return (
              <Secao key={papel} titulo={nomePapel[papel]}>
                <Cartao>
                  {itens.length === 0 && <Texto cor="textoSuave">Esta função não administra a academia. As opções dela aparecem junto com alunos e turmas.</Texto>}
                  {proprio && <Texto cor="textoSuave">Esta é a sua função. Só o dono pode mudar.</Texto>}
                  {!proprio &&
                    itens.map((c) => {
                      const agora = ligada(papel, c.codigo);
                      const mudar = (v: boolean) => chamar('definir_permissao_papel', { p_academia: academia.id, p_papel: papel, p_permissao: c.codigo, p_permitido: v });
                      return (
                        <Interruptor
                          key={c.codigo}
                          titulo={peca(c.titulo)}
                          descricao={c.descricao}
                          ligado={agora}
                          aoMudar={(v) => void executar(() => mudar(v), { sucesso: `${peca(c.titulo)}: ${v ? 'liberado' : 'bloqueado'} para ${nomePapel[papel]}.`, desfazer: () => mudar(agora) })}
                        />
                      );
                    })}
                </Cartao>
              </Secao>
            );
          })
        }
      </Consulta>
    </Pagina>
  );
}
