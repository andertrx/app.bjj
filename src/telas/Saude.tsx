import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import type { FichaSaude, SituacaoSaude } from '@/dados/familia';
import { useQuestionario } from '@/dados/matricula';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Autorizar, useTermo } from './Autorizar';
import { enviarSaude, PerguntasSaude, respondeuTudo, saudeVazia } from './PerguntasSaude';

const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const oQue = { questionario: 'Leu o questionário', atestado: 'Abriu um atestado', exclusao: 'Abriu arquivos para apagar' };

function Respostas({ aluno }: { aluno: string }) {
  // Cada abertura é uma leitura registrada: nada de buscar de novo sozinho.
  const saude = useQuery({
    queryKey: ['saude', aluno],
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => chamar<FichaSaude>('ver_saude', { p_aluno: aluno }),
  });
  return (
    <Consulta consulta={saude}>
      {({ ficha: f, acessos }) => (
        <>
          {f ? (
            <>
              <Texto cor="textoSuave">
                Respondido em {quando(f.respondido_em)}. Vale até {mostrarData(f.valido_ate)}.
              </Texto>
              <Cartao semPreenchimento>
                {f.perguntas.map((p, i) => (
                  <Item key={p} titulo={p} fim={<Selo titulo={f.respostas[i] ? 'Sim' : 'Não'} tom={f.respostas[i] ? 'alerta' : 'neutro'} />} ultimo={i === f.perguntas.length - 1} />
                ))}
              </Cartao>
              {f.observacao && <Texto>Explicação: {f.observacao}</Texto>}
              {f.alerta && <Texto>Aviso ao professor: {f.alerta}</Texto>}
            </>
          ) : (
            <Texto>Nenhuma resposta guardada.</Texto>
          )}
          {acessos && (
            <Secao titulo="Quem da equipe leu">
              {acessos.length === 0 ? (
                <Texto cor="textoSuave">Ninguém até agora.</Texto>
              ) : (
                <Cartao semPreenchimento>
                  {acessos.map((a, i) => (
                    <Item key={a.id} titulo={a.quem} detalhe={`${oQue[a.o_que]}, ${quando(a.criado_em)}`} ultimo={i === acessos.length - 1} />
                  ))}
                </Cartao>
              )}
            </Secao>
          )}
        </>
      )}
    </Consulta>
  );
}

export function Responder({ aluno, aoFechar }: { aluno: string; aoFechar: () => void }) {
  const perguntas = useQuestionario();
  const termo = useTermo('saude');
  const { executar, executando } = useAcao();
  const [dados, setDados] = useState(saudeVazia);
  const [autorizo, setAutorizo] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  return (
    <Consulta consulta={perguntas}>
      {(p) => (
        <>
          <Texto cor="textoSuave">Responda pela pessoa que vai treinar. São {p.length} perguntas.</Texto>
          <PerguntasSaude perguntas={p} dados={dados} aoMudar={setDados} mostrarErros={tentou} />
          {termo.data && <Autorizar termo={termo.data} titulo="Autorizo guardar estas respostas" ligado={autorizo} aoMudar={setAutorizo} erro={tentou && !autorizo ? 'Sem a autorização, as respostas não podem ser guardadas.' : undefined} />}
          {erro && (
            <Texto cor="perigo" role="alert">
              {erro}
            </Texto>
          )}
          <Botao
            titulo="Guardar respostas"
            largo
            carregando={executando}
            aoTocar={() => {
              setTentou(true);
              if (!respondeuTudo(dados, p) || !autorizo || !termo.data) return setErro('Faltou algo acima.');
              setErro(undefined);
              void executar(() => chamar('responder_saude', { p_aluno: aluno, p_saude: enviarSaude(dados, p), p_termo: termo.data!.id }), { sucesso: 'Respostas guardadas.', aoErro: setErro }).then((ok) => ok && aoFechar());
            }}
          />
        </>
      )}
    </Consulta>
  );
}

const frase: Record<SituacaoSaude, string> = {
  respondida: 'Questionário respondido.',
  pendente: 'Questionário ainda não respondido.',
  vencida: 'As respostas têm mais de um ano. Vale responder de novo.',
};

/** `familia`: quem responde pelo aluno. `podeLer`: a equipe autorizada, com a leitura registrada. */
export function Saude({ aluno, nome, situacao, familia, podeLer, alerta }: { aluno: string; nome: string; situacao: SituacaoSaude; familia?: boolean; podeLer: boolean; alerta?: string | null }) {
  const { executar } = useAcao();
  const [folha, setFolha] = useState<'ler' | 'responder'>('ler');
  const [visivel, setVisivel] = useState(false);
  const [apagar, setApagar] = useState(false);
  const abrir = (f: typeof folha) => {
    setFolha(f);
    setVisivel(true);
  };
  return (
    <Secao titulo="Saúde">
      <Cartao>
        <View style={{ flexDirection: 'row' }}>
          <Selo titulo={situacao === 'respondida' ? 'Respondido' : situacao === 'vencida' ? 'Vencido' : 'Pendente'} tom={situacao === 'respondida' ? 'sucesso' : 'alerta'} />
        </View>
        <Texto>{frase[situacao]}</Texto>
        {alerta && <Texto variante="destaque">Aviso de saúde: {alerta}</Texto>}
        {!familia && !podeLer && <Texto cor="textoSuave">As respostas só abrem para quem o dono autorizar.</Texto>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {familia && <Botao titulo={situacao === 'pendente' ? 'Responder agora' : 'Responder de novo'} variante={situacao === 'respondida' ? 'secundario' : 'primario'} aoTocar={() => abrir('responder')} />}
          {podeLer && situacao !== 'pendente' && <Botao titulo="Ver respostas" variante="secundario" aoTocar={() => abrir('ler')} />}
          {familia && situacao !== 'pendente' && <Botao titulo="Apagar respostas" variante="discreto" aoTocar={() => setApagar(true)} />}
        </View>
        {!familia && podeLer && situacao !== 'pendente' && (
          <Texto variante="legenda" cor="textoSuave">
            Sua leitura fica registrada, e o aluno ou o responsável pode ver.
          </Texto>
        )}
      </Cartao>
      <Folha aberta={visivel} titulo={folha === 'ler' ? `Saúde de ${nome}` : 'Questionário de saúde'} aoFechar={() => setVisivel(false)}>
        {visivel && folha === 'ler' && <Respostas aluno={aluno} />}
        {visivel && folha === 'responder' && <Responder aluno={aluno} aoFechar={() => setVisivel(false)} />}
      </Folha>
      <Confirmacao
        aberta={apagar}
        titulo="Apagar as respostas de saúde?"
        texto="Sua autorização é retirada e as respostas são apagadas agora. Você pode responder de novo quando quiser."
        acao="Apagar respostas"
        aoFechar={() => setApagar(false)}
        aoConfirmar={() => {
          setApagar(false);
          void executar(() => chamar('apagar_saude', { p_aluno: aluno }), { sucesso: 'Respostas apagadas.' });
        }}
      />
    </Secao>
  );
}
