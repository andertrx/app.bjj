import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { abrirDocumento, apagarDocumento, escolherDocumento, guardarDocumento, type Arquivo } from '@/dados/arquivos';
import type { Consentimento, Documento, TipoDocumento } from '@/dados/familia';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { FileUp, Trash2 } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const tipos: Record<TipoDocumento, string> = { identidade: 'Identidade', atestado: 'Atestado médico', autorizacao: 'Autorização', outro: 'Outro' };
const dia = (d: string) => new Date(d).toLocaleDateString('pt-BR');

function Enviar({ aluno, aoFechar }: { aluno: string; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [arquivo, setArquivo] = useState<Arquivo | null>(null);
  const [tipo, setTipo] = useState<TipoDocumento>('identidade');
  const [nome, setNome] = useState('');
  const [validade, setValidade] = useState('');
  const [erro, setErro] = useState<string>();
  const escolher = async () => {
    setErro(undefined);
    await executar(async () => setArquivo((await escolherDocumento()) ?? arquivo), { aoErro: setErro });
  };
  const salvar = async () => {
    if (!arquivo) return setErro('Escolha o arquivo.');
    const ate = validade ? lerData(validade) : null;
    if (validade && !ate) return setErro('Validade: use o formato dia/mês/ano.');
    setErro(undefined);
    if (await executar(() => guardarDocumento(academia.id, aluno, arquivo, tipo, nome.trim() || tipos[tipo], ate), { sucesso: 'Documento guardado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo">Tipo</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {(Object.keys(tipos) as TipoDocumento[]).map((t) => (
            <Filtro key={t} titulo={tipos[t]} ativo={tipo === t} aoMudar={() => setTipo(t)} />
          ))}
        </View>
        {tipo === 'atestado' && (
          <Texto variante="legenda" cor="textoSuave">
            Atestado é dado de saúde: na equipe, só abre quem o dono autorizar, e cada leitura fica registrada.
          </Texto>
        )}
      </View>
      <Campo rotulo="Nome do documento (opcional)" valor={nome} aoMudar={setNome} maxLength={120} placeholder={tipos[tipo]} />
      <Campo rotulo="Validade (opcional)" valor={validade} aoMudar={(v) => setValidade(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      <Botao titulo={arquivo ? 'Trocar arquivo' : 'Escolher arquivo'} icone={FileUp} variante="secundario" largo aoTocar={() => void escolher()} />
      <Texto variante="legenda" cor="textoSuave">
        {arquivo ? `Escolhido: ${arquivo.nome}` : 'Foto ou PDF, até 10 MB.'}
      </Texto>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Guardar documento" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

export function Documentos({ aluno, documentos, podeEnviar }: { aluno: string; documentos: Documento[]; podeEnviar: boolean }) {
  const { executar } = useAcao();
  const [enviar, setEnviar] = useState(false);
  const [apagar, setApagar] = useState<Documento | null>(null);
  return (
    <Secao titulo="Documentos">
      <Cartao semPreenchimento>
        {documentos.length === 0 && (
          <View style={{ padding: espaco.md }}>
            <Texto cor="textoSuave">Nenhum documento guardado.</Texto>
          </View>
        )}
        {documentos.map((d, i) => (
          <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Item
                titulo={d.nome}
                detalhe={`${tipos[d.tipo]}. Enviado em ${dia(d.criado_em)}${d.validade ? `. Vale até ${mostrarData(d.validade)}` : ''}${d.pode_abrir ? '' : '. Só abre quem o dono autorizar'}`}
                fim={d.validade && d.validade < hojeIso() ? <Selo titulo="Vencido" tom="alerta" /> : undefined}
                aoTocar={d.pode_abrir ? () => void executar(() => abrirDocumento(d.id)) : undefined}
                ultimo={i === documentos.length - 1}
              />
            </View>
            {d.pode_apagar && <BotaoIcone icone={Trash2} rotulo={`Apagar ${d.nome}`} aoTocar={() => setApagar(d)} />}
          </View>
        ))}
      </Cartao>
      {podeEnviar && <Botao titulo="Enviar documento" icone={FileUp} variante="secundario" aoTocar={() => setEnviar(true)} />}
      <Folha aberta={enviar} titulo="Enviar documento" aoFechar={() => setEnviar(false)}>
        {enviar && <Enviar aluno={aluno} aoFechar={() => setEnviar(false)} />}
      </Folha>
      <Confirmacao
        aberta={apagar !== null}
        titulo={`Apagar ${apagar?.nome ?? ''}?`}
        texto="O arquivo é apagado de vez. Não dá para desfazer."
        acao="Apagar"
        aoFechar={() => setApagar(null)}
        aoConfirmar={() => {
          const d = apagar;
          setApagar(null);
          if (d) void executar(() => apagarDocumento(d.id), { sucesso: 'Documento apagado.' });
        }}
      />
    </Secao>
  );
}

export function Consentimentos({ lista }: { lista: Consentimento[] }) {
  if (lista.length === 0) return null;
  return (
    <Secao titulo="Autorizações">
      <Cartao semPreenchimento>
        {lista.map((c, i) => (
          <Item key={c.id} titulo={c.titulo} detalhe={`${c.por}, em ${dia(c.aceito_em)}`} fim={c.revogado_em ? <Selo titulo={`Retirada em ${dia(c.revogado_em)}`} /> : undefined} ultimo={i === lista.length - 1} />
        ))}
      </Cartao>
    </Secao>
  );
}
