import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarQuando } from '@/dados/avisos';
import { linkWhatsApp, nomeCanal, nomeResultado, preencher, RETORNOS, retornoEm, situacaoContato, useContatos, type Canal, type Contatos, type Resultado } from '@/dados/retencao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, mascaraTelefone } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { MessageCircle, Phone, Trash2 } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const primeiro = (nome: string) => nome.split(' ')[0];

export function Opcoes<T extends string>({ titulo, opcoes, valor, aoMudar }: { titulo: string; opcoes: { valor: T; titulo: string }[]; valor: T | undefined; aoMudar: (v: T) => void }) {
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">{titulo}</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {opcoes.map((o) => (
          <Filtro key={o.valor} titulo={o.titulo} ativo={valor === o.valor} aoMudar={() => aoMudar(o.valor)} />
        ))}
      </View>
    </View>
  );
}
export const lista = <T extends string>(nomes: Record<T, string>) => (Object.keys(nomes) as T[]).map((valor) => ({ valor, titulo: nomes[valor] }));

function Registrar({ aluno, emRisco, canalInicial, aoFechar }: { aluno: string; emRisco: boolean; canalInicial?: Canal; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [canal, setCanal] = useState(canalInicial);
  const [resultado, setResultado] = useState<Resultado>();
  const [retorno, setRetorno] = useState('7');
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    if (!canal) return setErro('Diga como foi o contato.');
    if (!resultado) return setErro('Diga qual foi o resultado.');
    const retorno_em = emRisco ? retornoEm(hojeIso(), retorno === 'nao' ? null : Number(retorno)) : null;
    if (await executar(() => chamar('registrar_contato', { p_aluno: aluno, p: { canal, resultado, observacao: nota, retorno_em } }), { sucesso: 'Contato registrado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Opcoes titulo="Como foi" opcoes={lista(nomeCanal)} valor={canal} aoMudar={setCanal} />
      <Opcoes titulo="Resultado" opcoes={lista(nomeResultado)} valor={resultado} aoMudar={setResultado} />
      {resultado === 'vai_sair' && <Texto cor="textoSuave">Se a saída for certa, inative a matrícula pela ficha do aluno.</Texto>}
      {emRisco && <Opcoes titulo="Falar de novo" opcoes={[...RETORNOS.map((n) => ({ valor: `${n}`, titulo: `Em ${n} dias` })), { valor: 'nao', titulo: 'Não precisa' }]} valor={retorno} aoMudar={setRetorno} />}
      <Campo rotulo="Observação (opcional)" valor={nota} aoMudar={setNota} maxLength={300} multiline ajuda="Não escreva dados de saúde. O aluno pode pedir para ver." />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Guardar contato" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Mensagem({ dados, aoFalar }: { dados: Contatos; aoFalar: (canal?: Canal) => void }) {
  const { academia } = useAcademia();
  const textoPara = (i: number) => {
    const p = dados.pessoas[i];
    return p ? preencher(p.mensagem, { nome: primeiro(p.nome), aluno: primeiro(dados.nome), academia: academia.nome }) : '';
  };
  const inicial = Math.max(0, dados.pessoas.findIndex((p) => p.telefone));
  const [quem, setQuem] = useState(inicial);
  const [texto, setTexto] = useState(textoPara(inicial));
  const pessoa = dados.pessoas[quem];
  const motivo = !pessoa
    ? 'Esta criança ainda não tem responsável no cadastro.'
    : dados.demonstracao
      ? 'Academia de demonstração: nenhuma mensagem é enviada de verdade.'
      : !dados.ve_telefone
        ? 'Você não tem permissão para ver telefones. Converse pessoalmente ou peça à recepção.'
        : !pessoa.telefone
          ? `${primeiro(pessoa.nome)} não tem telefone no cadastro.`
          : null;
  return (
    <>
      {dados.pessoas.length > 1 && (
        <Opcoes
          titulo="Falar com"
          opcoes={dados.pessoas.map((p, i) => ({ valor: `${i}`, titulo: p.parentesco ? `${primeiro(p.nome)} (${p.parentesco})` : primeiro(p.nome) }))}
          valor={`${quem}`}
          aoMudar={(v) => {
            setQuem(Number(v));
            setTexto(textoPara(Number(v)));
          }}
        />
      )}
      {motivo ? (
        <Texto cor="textoSuave">{motivo}</Texto>
      ) : (
        <>
          <Texto cor="textoSuave">
            {pessoa.nome}, {mascaraTelefone(pessoa.telefone!)}
          </Texto>
          <Campo rotulo="Mensagem" valor={texto} aoMudar={setTexto} maxLength={800} multiline linhas={6} ajuda="Abre no seu WhatsApp, e você confirma o envio por lá." />
          <Botao
            titulo="Abrir no WhatsApp"
            icone={MessageCircle}
            largo
            desativado={texto.trim() === ''}
            aoTocar={() => {
              void Linking.openURL(linkWhatsApp(pessoa.telefone!, texto.trim()));
              aoFalar('whatsapp');
            }}
          />
          <Botao
            titulo="Ligar"
            icone={Phone}
            variante="secundario"
            largo
            aoTocar={() => {
              void Linking.openURL(`tel:+55${pessoa.telefone}`);
              aoFalar('ligacao');
            }}
          />
        </>
      )}
      <Botao titulo="Já falei, só registrar" variante={motivo ? 'primario' : 'discreto'} largo aoTocar={() => aoFalar()} />
    </>
  );
}

function Falar({ aluno, aoFechar, verFicha }: { aluno: string; aoFechar: () => void; verFicha?: () => void }) {
  const contatos = useContatos(aluno);
  const [registro, setRegistro] = useState<{ canal?: Canal } | null>(null);
  return (
    <Consulta consulta={contatos} linhas={2}>
      {(d) => d && (registro ? <Registrar aluno={aluno} emRisco={d.risco !== null} canalInicial={registro.canal} aoFechar={aoFechar} /> : (
          <>
            <Mensagem dados={d} aoFalar={(canal) => setRegistro({ canal })} />
            {verFicha && <Botao titulo="Ver a ficha" variante="secundario" largo aoTocar={verFicha} />}
          </>
        ))}
    </Consulta>
  );
}

/** Da mensagem ao registro, sem sair da tela. */
export function FolhaContato({ aluno, nome, aberta, aoFechar, verFicha }: { aluno: string; nome: string; aberta: boolean; aoFechar: () => void; verFicha?: () => void }) {
  return (
    <Folha aberta={aberta} titulo={`Contato de ${primeiro(nome)}`} aoFechar={aoFechar}>
      {aberta && <Falar key={aluno} aluno={aluno} aoFechar={aoFechar} verFicha={verFicha && (() => (aoFechar(), verFicha()))} />}
    </Folha>
  );
}

/** Na ficha: tudo o que já foi conversado. */
export function ContatosDoAluno({ aluno, nome, ativo }: { aluno: string; nome: string; ativo: boolean }) {
  const contatos = useContatos(aluno);
  const { executar } = useAcao();
  const [aberta, setAberta] = useState(false);
  const [apagar, setApagar] = useState<string | null>(null);
  if (contatos.data === null) return null;
  return (
    <Secao titulo="Contatos" texto="Conversas da academia com o aluno ou o responsável. Só a equipe vê.">
      <Consulta consulta={contatos} linhas={1}>
        {(d) =>
          d && d.contatos.length === 0 ? (
            <Cartao>
              <Texto cor="textoSuave">Nenhum contato registrado.</Texto>
            </Cartao>
          ) : d && (
            <Cartao semPreenchimento>
              {d.contatos.map((c, i) => (
                <Item
                  key={c.id}
                  titulo={`${nomeCanal[c.canal]}: ${nomeResultado[c.resultado].toLowerCase()}`}
                  detalhe={`${c.por}, ${mostrarQuando(c.em)}${c.observacao ? `\n${c.observacao}` : d.risco && i === 0 && c.retorno_em ? `\n${situacaoContato(c)}` : ''}`}
                  fim={c.meu ? <BotaoIcone icone={Trash2} rotulo={`Apagar contato de ${mostrarQuando(c.em)}`} aoTocar={() => setApagar(c.id)} /> : undefined}
                  ultimo={i === d.contatos.length - 1}
                />
              ))}
            </Cartao>
          )
        }
      </Consulta>
      {ativo && <Botao titulo="Novo contato" icone={MessageCircle} variante="secundario" aoTocar={() => setAberta(true)} />}
      <FolhaContato aluno={aluno} nome={nome} aberta={aberta} aoFechar={() => setAberta(false)} />
      <Confirmacao
        aberta={apagar !== null}
        titulo="Apagar este contato?"
        texto="Use só para corrigir um engano. Não dá para desfazer."
        acao="Apagar contato"
        aoFechar={() => setApagar(null)}
        aoConfirmar={() => {
          const id = apagar;
          setApagar(null);
          void executar(() => chamar('apagar_contato', { p_contato: id }), { sucesso: 'Contato apagado.' });
        }}
      />
    </Secao>
  );
}
