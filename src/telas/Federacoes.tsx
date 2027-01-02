import { useState } from 'react';
import { View } from 'react-native';

import { conferirFederacao, detalheFederacao, filtrarFederacoes, removerFederacao, resumoRegistro, salvarFederacao, tituloFederacao, useFederacoes, type Federacao, type Federacoes as Dados, type RegistroFederacao } from '@/dados/federacoes';
import { useAcao } from '@/dados/useAcao';
import { lerData, mascaraData, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Plus } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const OUTRA = 'outra';
/** Com poucas opções, a busca só ocupa lugar. */
const MUITAS = 8;

function Escolher({ opcoes, aoEscolher }: { opcoes: Federacao[]; aoEscolher: (id: string) => void }) {
  const [busca, setBusca] = useState('');
  const achadas = filtrarFederacoes(opcoes, busca);
  const grupos = [
    { nome: 'Nacionais e internacionais', lista: achadas.filter((f) => !f.uf) },
    { nome: 'Estaduais', lista: achadas.filter((f) => f.uf) },
  ].filter((g) => g.lista.length > 0);
  return (
    <>
      {opcoes.length > MUITAS && <Campo tipo="busca" rotulo="Buscar por sigla, nome ou estado" valor={busca} aoMudar={setBusca} />}
      {grupos.map((g) => (
        <View key={g.nome} style={{ gap: espaco.xs }}>
          <Texto variante="rotulo" cor="textoSuave">
            {g.nome}
          </Texto>
          <Cartao semPreenchimento>
            {g.lista.map((f, i) => (
              <Item key={f.id} titulo={tituloFederacao(f)} detalhe={detalheFederacao(f)} aoTocar={() => aoEscolher(f.id)} ultimo={i === g.lista.length - 1} />
            ))}
          </Cartao>
        </View>
      ))}
      {grupos.length === 0 && <Texto cor="textoSuave">Nenhuma da lista com esse nome.</Texto>}
      <Cartao semPreenchimento>
        <Item titulo="Outra federação" detalhe="Não está na lista? Escreva o nome" aoTocar={() => aoEscolher(OUTRA)} ultimo />
      </Cartao>
    </>
  );
}

function Formulario({ aluno, dados, registro: r, aoFechar, aoRetirar }: { aluno: string; dados: Dados; registro: RegistroFederacao | null; aoFechar: () => void; aoRetirar: () => void }) {
  const { executar, executando } = useAcao();
  const [escolha, setEscolha] = useState<string | null>(r ? (r.federacao ?? OUTRA) : null);
  const [outra, setOutra] = useState(r?.outra ?? '');
  const [numero, setNumero] = useState(r?.numero ?? '');
  const [validade, setValidade] = useState(r?.validade ? mostrarData(r.validade) : '');
  const [erro, setErro] = useState<string>();

  if (!escolha) {
    const jaTem = dados.registros.filter((x) => x.id !== r?.id).map((x) => x.federacao);
    return <Escolher opcoes={dados.opcoes.filter((f) => !jaTem.includes(f.id))} aoEscolher={setEscolha} />;
  }
  // Uma federação antiga, de quando a academia era de outro esporte, só existe no próprio registro.
  const fed = dados.opcoes.find((f) => f.id === escolha) ?? (r?.federacao === escolha ? { id: escolha, sigla: r.sigla, nome: r.nome, uf: r.uf } : undefined);
  const ate = validade ? lerData(validade) : null;
  const mudou = !r || escolha !== (r.federacao ?? OUTRA) || (escolha === OUTRA && outra.trim() !== r.outra) || numero.trim() !== (r.numero ?? '') || ate !== r.validade;

  const salvar = async () => {
    if (escolha === OUTRA && outra.trim().length < 2) return setErro('Escreva o nome da federação.');
    if (validade && !ate) return setErro('Validade: use o formato dia/mês/ano.');
    setErro(undefined);
    const novo = { federacao: escolha === OUTRA ? null : escolha, outra: escolha === OUTRA ? outra : null, numero: numero || null, validade: ate };
    if (await executar(() => salvarFederacao(aluno, r?.id ?? null, novo), { sucesso: 'Federação salva.', aoErro: setErro })) aoFechar();
  };
  const conferir = async (sim: boolean) => {
    setErro(undefined);
    if (await executar(() => conferirFederacao(r!.id, r!.numero!, sim), { sucesso: sim ? 'Marcado como conferido.' : 'Marca retirada.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Cartao semPreenchimento>
        <Item titulo={fed ? tituloFederacao(fed) : 'Outra federação'} detalhe={fed ? detalheFederacao(fed) : undefined} ultimo fim={<Botao titulo="Trocar" rotulo="Trocar federação" variante="discreto" aoTocar={() => setEscolha(null)} />} />
      </Cartao>
      {escolha === OUTRA && <Campo rotulo="Nome da federação" valor={outra} aoMudar={setOutra} maxLength={80} />}
      <Campo rotulo="Número de registro" valor={numero} aoMudar={setNumero} maxLength={40} autoCapitalize="characters" autoCorrect={false} ajuda="O que está na carteirinha ou no site da federação. Se não souber agora, deixe em branco." />
      <Campo rotulo="Validade (opcional)" valor={validade} aoMudar={(v) => setValidade(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      {r?.conferido_em && mudou && <Texto cor="textoSuave">Ao salvar, sai a marca de conferido: a academia precisa olhar de novo.</Texto>}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <View style={{ gap: espaco.xs }}>
        {mudou && <Botao titulo="Salvar federação" largo carregando={executando} aoTocar={() => void salvar()} />}
        {!mudou && dados.pode_conferir && r?.numero && (
          <Botao titulo={r.conferido_em ? 'Tirar a marca de conferido' : 'Marcar como conferido'} variante={r.conferido_em ? 'secundario' : 'primario'} largo carregando={executando} aoTocar={() => void conferir(!r.conferido_em)} />
        )}
        {r && <Botao titulo="Retirar federação" variante="discreto" largo aoTocar={aoRetirar} />}
      </View>
      {!mudou && dados.pode_conferir && r?.numero && !r.conferido_em && (
        <Texto variante="legenda" cor="textoSuave">
          Marque depois de ver a carteirinha ou o site da federação. O sistema não consulta as federações.
        </Texto>
      )}
    </>
  );
}

function Selos({ r }: { r: RegistroFederacao }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
      {r.prazo && <Selo titulo={r.prazo === 'vencido' ? 'Vencido' : 'Vence em breve'} tom={r.prazo === 'vencido' ? 'perigo' : 'alerta'} />}
      {r.conferido_em ? <Selo titulo="Conferido pela academia" tom="sucesso" /> : r.numero ? <Selo titulo="A conferir" /> : null}
    </View>
  );
}

/** Registro em federações, na ficha da equipe e na área do aluno. Quem só vê não recebe botões. */
export function Federacoes({ aluno, pergunta }: { aluno: string; /** Muda conforme quem lê: a própria pessoa, o responsável ou a equipe. */ pergunta: string }) {
  const consulta = useFederacoes(aluno);
  const { executar } = useAcao();
  const [aberta, setAberta] = useState<'nova' | RegistroFederacao | null>(null);
  const [retirar, setRetirar] = useState<RegistroFederacao | null>(null);
  if (consulta.data && !consulta.data.pode_editar && consulta.data.registros.length === 0) return null;
  return (
    <Secao titulo="Federação">
      <Consulta consulta={consulta} linhas={1}>
        {(d) => (
          <>
            {d.registros.length === 0 ? (
              <Cartao>
                <Texto variante="destaque">{pergunta}</Texto>
                <Texto cor="textoSuave">Guarde a federação e o número aqui. Se não for registrado, é só deixar assim.</Texto>
                <Botao titulo="Adicionar federação" icone={Plus} variante="secundario" aoTocar={() => setAberta('nova')} />
              </Cartao>
            ) : (
              <>
                <Cartao semPreenchimento>
                  {d.registros.map((r, i) => (
                    <Item key={r.id} titulo={tituloFederacao(r)} detalhe={resumoRegistro(r)} abaixo={<Selos r={r} />} aoTocar={d.pode_editar ? () => setAberta(r) : undefined} ultimo={i === d.registros.length - 1} />
                  ))}
                </Cartao>
                {d.pode_editar && (
                  <View style={{ flexDirection: 'row' }}>
                    <Botao titulo="Adicionar outra federação" icone={Plus} variante="secundario" aoTocar={() => setAberta('nova')} />
                  </View>
                )}
              </>
            )}
            <Folha aberta={Boolean(aberta) && !retirar} titulo={aberta === 'nova' ? 'Adicionar federação' : 'Federação'} aoFechar={() => setAberta(null)}>
              {aberta && (
                <Formulario
                  key={aberta === 'nova' ? 'nova' : aberta.id}
                  aluno={aluno}
                  dados={d}
                  registro={aberta === 'nova' ? null : aberta}
                  aoFechar={() => setAberta(null)}
                  aoRetirar={() => {
                    if (aberta !== 'nova') setRetirar(aberta);
                    setAberta(null);
                  }}
                />
              )}
            </Folha>
            <Confirmacao
              aberta={Boolean(retirar)}
              titulo={`Retirar ${retirar ? tituloFederacao(retirar) : ''}?`}
              texto="O número e a validade são apagados do cadastro daqui. O registro na federação não muda."
              acao="Retirar"
              aoConfirmar={() => {
                const r = retirar!;
                setRetirar(null);
                void executar(() => removerFederacao(r.id), { sucesso: 'Federação retirada.' });
              }}
              aoFechar={() => setRetirar(null)}
            />
          </>
        )}
      </Consulta>
    </Secao>
  );
}
