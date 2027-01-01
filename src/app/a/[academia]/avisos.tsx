import { useAcademia } from '@/dados/Academia';
import { useAvisos } from '@/dados/avisos';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { ListaAvisos } from '@/telas/Avisos';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Bell } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

export default function Avisos() {
  const { academia } = useAcademia();
  const avisos = useAvisos(academia.id);
  const { executar, executando } = useAcao();
  return (
    <Pagina titulo="Avisos" texto="Recados da academia, aulas, vagas, graduações e pagamentos." voltarPara={`/a/${academia.id}`}>
      <Consulta consulta={avisos}>
        {({ pages }) => {
          const lista = pages.flatMap((p) => p.avisos);
          if (lista.length === 0)
            return (
              <Cartao semPreenchimento>
                <Mensagem icone={Bell} titulo="Nenhum aviso" texto="Quando a academia mandar um recado ou algo mudar nas suas aulas, aparece aqui." />
              </Cartao>
            );
          return (
            <>
              {pages[0].nao_lidos > 0 && <Botao titulo="Marcar todos como lidos" variante="secundario" carregando={executando} aoTocar={() => void executar(() => chamar('marcar_avisos', { p_academia: academia.id }), { sucesso: 'Tudo lido.' })} />}
              <ListaAvisos avisos={lista} />
            </>
          );
        }}
      </Consulta>
      {avisos.hasNextPage && <Botao titulo="Ver mais antigos" variante="secundario" largo carregando={avisos.isFetchingNextPage} aoTocar={() => void avisos.fetchNextPage()} />}
    </Pagina>
  );
}
