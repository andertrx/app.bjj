import { useAcademia } from '@/dados/Academia';
import { aberta, useMinhasCobrancas } from '@/dados/financeiro';
import { CartaoAutomatico } from '@/telas/CartaoAutomatico';
import { LinhaCobranca } from '@/telas/LinhaCobranca';
import { Cartao } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Wallet } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';

export default function Pagamentos() {
  const { academia } = useAcademia();
  const consulta = useMinhasCobrancas(academia.id);
  return (
    <Pagina titulo="Pagamentos" texto="Só aparecem as cobranças no seu nome.">
      <Consulta consulta={consulta} linhas={3}>
        {(lista) =>
          lista.length === 0 ? (
            <Cartao semPreenchimento>
              <Mensagem icone={Wallet} titulo="Nenhuma cobrança" texto="Quando a academia gerar uma cobrança para você, ela aparece aqui." />
            </Cartao>
          ) : (
            <>
              {[
                { titulo: 'Para pagar', itens: lista.filter(aberta) },
                { titulo: 'Histórico', itens: lista.filter((c) => !aberta(c)) },
              ]
                .filter((g) => g.itens.length > 0)
                .map((g) => (
                  <Secao key={g.titulo} titulo={g.titulo}>
                    <Cartao semPreenchimento>
                      {g.itens.map((c, i) => (
                        <LinhaCobranca key={c.id} c={c} base={`/a/${academia.id}/pagamentos`} quem={false} ultimo={i === g.itens.length - 1} />
                      ))}
                    </Cartao>
                  </Secao>
                ))}
            </>
          )
        }
      </Consulta>
      <CartaoAutomatico />
    </Pagina>
  );
}
