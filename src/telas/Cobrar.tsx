import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { linhaContato, montarMensagem, nomeResultadoCobranca, useDevedor, type FichaDevedor, type ResultadoCobranca } from '@/dados/atrasados';
import { mostrarQuando } from '@/dados/avisos';
import { linkWhatsApp, nomeCanal, type Canal } from '@/dados/retencao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mascaraTelefone, mostrarData, somarDias } from '@/dados/validar';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { MessageCircle, Phone, Trash2 } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { lista, Opcoes } from './Contato';
import { LinhaCobranca } from './LinhaCobranca';

function Registrar({ pagador, canalInicial, aoFechar }: { pagador: string; canalInicial?: Canal; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [canal, setCanal] = useState(canalInicial);
  const [resultado, setResultado] = useState<ResultadoCobranca>();
  const [data, setData] = useState('');
  const [retorno, setRetorno] = useState('3');
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string>();
  const prometeu = resultado === 'prometeu';
  const salvar = async () => {
    if (!canal) return setErro('Diga como foi o contato.');
    if (!resultado) return setErro('Diga qual foi o resultado.');
    const ate = prometeu ? lerData(data) : somarDias(hojeIso(), Number(retorno));
    if (!ate) return setErro('Dia combinado: use dia/mês/ano.');
    setErro(undefined);
    if (await executar(() => chamar('registrar_contato_cobranca', { p_pagador: pagador, p: { canal, resultado, ate, observacao: nota } }), { sucesso: prometeu ? 'Promessa anotada.' : 'Contato registrado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Opcoes titulo="Como foi" opcoes={lista(nomeCanal)} valor={canal} aoMudar={setCanal} />
      <Opcoes titulo="Resultado" opcoes={lista(nomeResultadoCobranca)} valor={resultado} aoMudar={setResultado} />
      {prometeu ? (
        <Campo rotulo="Dia combinado" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" ajuda="Até lá, o lembrete automático de atraso não é enviado. Se passar sem pagar, avisamos no Início." />
      ) : (
        <Opcoes titulo="Falar de novo" opcoes={[1, 3, 7, 15].map((n) => ({ valor: `${n}`, titulo: n === 1 ? 'Amanhã' : `Em ${n} dias` }))} valor={retorno} aoMudar={setRetorno} />
      )}
      {resultado === 'ja_pagou' && <Texto cor="textoSuave">Peça o comprovante. Se confirmar, abra a cobrança e registre o recebimento.</Texto>}
      <Campo rotulo="Observação (opcional)" valor={nota} aoMudar={setNota} maxLength={300} multiline ajuda="Só fatos. A pessoa pode pedir para ver." />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Guardar contato" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Falar({ f, aoFalar }: { f: FichaDevedor; aoFalar: (canal?: Canal) => void }) {
  const { academia } = useAcademia();
  const [texto, setTexto] = useState(() => montarMensagem(f, academia.nome));
  const motivo = f.demonstracao
    ? 'Academia de demonstração: nenhuma mensagem é enviada de verdade.'
    : !f.ve_telefone
      ? 'Você não tem permissão para ver o telefone desta pessoa. Converse pessoalmente ou peça à recepção.'
      : !f.telefone
        ? 'Sem telefone no cadastro.'
        : null;
  return (
    <>
      {f.combinado && <Texto cor="perigo">{`Prometeu pagar em ${mostrarData(f.combinado)}.`}</Texto>}
      {motivo ? (
        <Texto cor="textoSuave">{motivo}</Texto>
      ) : (
        <>
          <Texto cor="textoSuave">{`${f.nome}, ${mascaraTelefone(f.telefone!)}. Fale só com quem paga, em conversa particular.`}</Texto>
          <Campo rotulo="Mensagem" valor={texto} aoMudar={setTexto} maxLength={900} multiline linhas={7} ajuda="Abre no seu WhatsApp, e você confirma o envio por lá." />
          <Botao
            titulo="Abrir no WhatsApp"
            icone={MessageCircle}
            largo
            desativado={texto.trim() === ''}
            aoTocar={() => {
              void Linking.openURL(linkWhatsApp(f.telefone!, texto.trim()));
              aoFalar('whatsapp');
            }}
          />
          <Botao
            titulo="Ligar"
            icone={Phone}
            variante="secundario"
            largo
            aoTocar={() => {
              void Linking.openURL(`tel:+55${f.telefone}`);
              aoFalar('ligacao');
            }}
          />
        </>
      )}
      <Botao titulo="Já falei, só registrar" variante={motivo ? 'primario' : 'discreto'} largo aoTocar={() => aoFalar()} />
    </>
  );
}

function Conteudo({ pagador, aoFechar }: { pagador: string; aoFechar: () => void }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const consulta = useDevedor(pagador);
  const { executar } = useAcao();
  const [registro, setRegistro] = useState<{ canal?: Canal } | null>(null);
  const [apagar, setApagar] = useState<string | null>(null);
  return (
    <Consulta consulta={consulta} linhas={3}>
      {(f) =>
        registro ? (
          <Registrar pagador={pagador} canalInicial={registro.canal} aoFechar={aoFechar} />
        ) : (
          <>
            <Falar f={f} aoFalar={(canal) => setRegistro({ canal })} />
            <Secao titulo="O que está atrasado">
              <Cartao semPreenchimento>
                {f.cobrancas.map((c, i) => (
                  <LinhaCobranca key={c.id} c={c} quem={false} aoAbrir={() => (aoFechar(), router.push(`/a/${academia.id}/financeiro/${c.id}` as Href))} ultimo={i === f.cobrancas.length - 1} />
                ))}
              </Cartao>
            </Secao>
            {f.contatos.length > 0 && (
              <Secao titulo="Conversas">
                <Cartao semPreenchimento>
                  {f.contatos.map((c, i) => (
                    <Item
                      key={c.id}
                      titulo={linhaContato(c)}
                      detalhe={`${c.por}, ${mostrarQuando(c.em)}${c.observacao ? `\n${c.observacao}` : ''}`}
                      fim={c.meu ? <BotaoIcone icone={Trash2} rotulo={`Apagar contato de ${mostrarQuando(c.em)}`} aoTocar={() => setApagar(c.id)} /> : undefined}
                      ultimo={i === f.contatos.length - 1}
                    />
                  ))}
                </Cartao>
              </Secao>
            )}
            <Confirmacao
              aberta={apagar !== null}
              titulo="Apagar este contato?"
              texto="Use só para corrigir um engano. Não dá para desfazer, e fica no histórico que foi apagado."
              acao="Apagar contato"
              aoFechar={() => setApagar(null)}
              aoConfirmar={() => {
                const id = apagar;
                setApagar(null);
                void executar(() => chamar('apagar_contato_cobranca', { p_contato: id }), { sucesso: 'Contato apagado.' });
              }}
            />
          </>
        )
      }
    </Consulta>
  );
}

/** Da mensagem à promessa anotada, sem sair da lista. */
export function FolhaCobrar({ pagador, nome, aberta, aoFechar }: { pagador: string; nome: string; aberta: boolean; aoFechar: () => void }) {
  return (
    <Folha aberta={aberta} titulo={nome} aoFechar={aoFechar}>
      {aberta && <Conteudo key={pagador} pagador={pagador} aoFechar={aoFechar} />}
    </Folha>
  );
}
