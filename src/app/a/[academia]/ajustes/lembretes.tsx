import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarQuando } from '@/dados/avisos';
import { comAtual, conferirLembretes, mostrarPrazo, resumirEnvios, tipos, useLembretes, type Lembretes, type Regra, type TipoLembrete } from '@/dados/lembretes';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

function Escolha({ titulo, opcoes, valor, mostrar, aoMudar }: { titulo: string; opcoes: number[]; valor: number; mostrar: (n: number) => string; aoMudar: (n: number) => void }) {
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">{titulo}</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {opcoes.map((n) => (
          <Filtro key={n} titulo={mostrar(n)} rotulo={`${titulo}: ${mostrar(n)}`} ativo={n === valor} aoMudar={() => aoMudar(n)} />
        ))}
      </View>
    </View>
  );
}

function Formulario({ inicial }: { inicial: Lembretes }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [regras, setRegras] = useState(inicial.regras);
  const [das, setDas] = useState(inicial.das);
  const [ate, setAte] = useState(inicial.ate);
  const [erro, setErro] = useState<string>();
  const mudar = (tipo: TipoLembrete, r: Partial<Regra>) => setRegras({ ...regras, [tipo]: { ...regras[tipo], ...r } });
  const salvar = () => {
    const falta = conferirLembretes({ regras });
    setErro(falta ?? undefined);
    if (falta) return;
    void executar(() => chamar('salvar_lembretes', { p_academia: academia.id, p: { regras, das, ate } }), { sucesso: 'Lembretes salvos.', aoErro: setErro });
  };
  return (
    <>
      <Secao titulo="O que lembrar" texto="Cada lembrete sai uma vez só e para assim que a pessoa paga ou cancela a reserva. Só recebe quem tem acesso ao app.">
        {tipos.map(({ tipo, titulo, detalhe, opcoes, variaveis }) => (
          <Cartao key={tipo}>
            <Interruptor titulo={titulo} descricao={detalhe} ligado={regras[tipo].ligado} aoMudar={(ligado) => mudar(tipo, { ligado })} />
            {regras[tipo].ligado && (
              <>
                <Escolha titulo="Quando" opcoes={comAtual(opcoes, inicial.regras[tipo].quando)} valor={regras[tipo].quando} mostrar={(n) => mostrarPrazo(tipo, n)} aoMudar={(quando) => mudar(tipo, { quando })} />
                <Campo rotulo="Texto" aria-label={`Texto: ${titulo}`} valor={regras[tipo].texto} aoMudar={(texto) => mudar(tipo, { texto })} maxLength={300} multiline linhas={4} ajuda={`Pode usar ${variaveis}. Vazio, volta o texto original.`} />
              </>
            )}
          </Cartao>
        ))}
      </Secao>
      <Secao titulo="Horário permitido" texto="Fora dele, e-mails e notificações esperam. A exceção é aula cancelada, que sai na hora.">
        <Cartao>
          <Escolha titulo="A partir de" opcoes={comAtual([7, 8, 9, 10], inicial.das)} valor={das} mostrar={(n) => `${n}h`} aoMudar={setDas} />
          <Escolha titulo="Até" opcoes={comAtual([18, 19, 20, 21, 22], inicial.ate)} valor={ate} mostrar={(n) => `${n}h`} aoMudar={setAte} />
        </Cartao>
      </Secao>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar lembretes" largo carregando={executando} aoTocar={salvar} />
    </>
  );
}

function Envios({ d }: { d: Lembretes }) {
  const faltam = [!d.email && 'e-mail', !d.push && 'notificação no celular'].filter(Boolean).join(' e ');
  return (
    <Secao titulo="Envios" texto="Conta tudo o que saiu: lembretes, comunicados e outros avisos.">
      <Cartao>
        {d.demonstracao ? (
          <Texto>Academia de demonstração: os avisos aparecem no app, mas nada é enviado para fora.</Texto>
        ) : (
          <>
            {faltam !== '' && <Texto>Ainda não ligado neste sistema: {faltam}. Enquanto isso, os lembretes aparecem nos avisos do app.</Texto>}
            <Texto cor="textoSuave">{resumirEnvios(d.envios)}.</Texto>
          </>
        )}
      </Cartao>
      {d.falhas.length > 0 && (
        <Cartao semPreenchimento>
          {d.falhas.map((f, i) => (
            <Item key={f.id} titulo={f.nome} detalhe={`${f.canal === 'email' ? 'E-mail' : 'Notificação'}, ${mostrarQuando(f.em)}\n${f.erro ?? 'Não foi possível enviar'}`} ultimo={i === d.falhas.length - 1} />
          ))}
        </Cartao>
      )}
    </Secao>
  );
}

export default function AjustesLembretes() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const lembretes = useLembretes(academia.id, pode('academia.editar'));
  const voltar = `/a/${academia.id}/ajustes`;
  if (!pode('academia.editar')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Lembretes" texto="Mensagens que saem sozinhas. Todas começam desligadas." voltarPara={voltar}>
      <Consulta consulta={lembretes}>
        {(d) => (
          <>
            <Formulario key={JSON.stringify([d.regras, d.das, d.ate])} inicial={d} />
            <Envios d={d} />
          </>
        )}
      </Consulta>
    </Pagina>
  );
}
