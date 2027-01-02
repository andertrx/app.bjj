import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { nomeSituacao } from '@/dados/alunos';
import { useMinhaFicha, type MinhaFicha } from '@/dados/familia';
import { chamar } from '@/dados/supabase';
import { resumoHorarios } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { emailValido, idade, mascaraCpf, mascaraTelefone, mostrarData, telefoneValido } from '@/dados/validar';
import { ConvidarPessoa } from '@/telas/ConvidarPessoa';
import { Consentimentos, Documentos } from '@/telas/Documentos';
import { BotoesFoto, FotoAluno } from '@/telas/FotoAluno';
import { Competicoes } from '@/telas/Eventos';
import { Federacoes } from '@/telas/Federacoes';
import { Jornada } from '@/telas/Jornada';
import { Linha } from '@/telas/Linha';
import { Presencas } from '@/telas/Presencas';
import { Saude } from '@/telas/Saude';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Pencil } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function EditarContato({ ficha, aoFechar }: { ficha: MinhaFicha; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const p = ficha.privado;
  const [d, setD] = useState({
    telefone: mascaraTelefone(p?.telefone ?? ''),
    email: p?.email ?? '',
    endereco: p?.endereco ?? '',
    emergencia_nome: p?.emergencia_nome ?? '',
    emergencia_telefone: mascaraTelefone(p?.emergencia_telefone ?? ''),
  });
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const mudar = (x: Partial<typeof d>) => setD({ ...d, ...x });
  const fone = (v: string) => (tentou && v !== '' && !telefoneValido(v) ? 'Informe o telefone com DDD.' : undefined);
  const salvar = async () => {
    setTentou(true);
    if ([d.telefone, d.emergencia_telefone].some((v) => v && !telefoneValido(v)) || (d.email.trim() && !emailValido(d.email))) return;
    setErro(undefined);
    if (await executar(() => chamar('atualizar_contato', { p_aluno: ficha.id, p_dados: d }), { sucesso: 'Contato atualizado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Telefone" valor={d.telefone} aoMudar={(v) => mudar({ telefone: mascaraTelefone(v) })} inputMode="tel" erro={fone(d.telefone)} />
      <Campo rotulo="E-mail" valor={d.email} aoMudar={(email) => mudar({ email })} inputMode="email" autoCapitalize="none" autoCorrect={false} maxLength={254} erro={tentou && d.email.trim() !== '' && !emailValido(d.email) ? 'E-mail inválido.' : undefined} />
      <Campo rotulo="Endereço" valor={d.endereco} aoMudar={(endereco) => mudar({ endereco })} maxLength={200} />
      <Campo rotulo="Contato de emergência" valor={d.emergencia_nome} aoMudar={(emergencia_nome) => mudar({ emergencia_nome })} maxLength={120} placeholder="Nome e relação com o aluno" />
      <Campo rotulo="Telefone de emergência" valor={d.emergencia_telefone} aoMudar={(v) => mudar({ emergencia_telefone: mascaraTelefone(v) })} inputMode="tel" erro={fone(d.emergencia_telefone)} />
      <Texto variante="legenda" cor="textoSuave">
        Para corrigir nome, nascimento ou CPF, fale com a academia.
      </Texto>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar contato" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Ficha({ f }: { f: MinhaFicha }) {
  const { executar } = useAcao();
  const [contato, setContato] = useState(false);
  const [acesso, setAcesso] = useState(false);
  const [exclusao, setExclusao] = useState(false);
  const nome = f.nome_social ?? f.nome;
  const primeiro = nome.split(' ')[0];
  const p = f.privado;
  const pedir = (sim: boolean) => chamar('pedir_exclusao', { p_aluno: f.id, p_pedir: sim });
  return (
    <>
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <FotoAluno nome={nome} foto={f.foto} tamanho={72} />
          <View style={{ flex: 1, gap: espaco.xxs }}>
            <Texto>
              {idade(f.nascimento)} anos. Nascimento em {mostrarData(f.nascimento)}
            </Texto>
            <Texto cor="textoSuave">
              Matrícula {f.matricula}. {f.unidade}. Desde {mostrarData(f.inicio)}
            </Texto>
          </View>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Selo titulo={nomeSituacao[f.situacao]} tom={f.situacao === 'ativo' ? 'sucesso' : f.situacao === 'trancado' ? 'alerta' : 'neutro'} />
        </View>
        {f.cuida && <BotoesFoto aluno={f.id} foto={f.foto} />}
      </Cartao>

      <Jornada aluno={f.id} nome={nome} />
      <Competicoes aluno={f.id} />
      <Federacoes aluno={f.id} pergunta={f.eu ? 'Você tem registro em alguma federação?' : `${nome.split(' ')[0]} tem registro em alguma federação?`} />

      <Presencas aluno={f.id} />

      <Secao titulo="Turmas">
        <Cartao semPreenchimento>
          {f.turmas.length === 0 && (
            <View style={{ padding: espaco.md }}>
              <Texto cor="textoSuave">Ainda não está em nenhuma turma. Fale com a academia.</Texto>
            </View>
          )}
          {f.turmas.map((t, i) => (
            <Item key={t.id} titulo={t.nome} detalhe={`${resumoHorarios(t.horarios)}. ${t.exige_reserva ? 'Reserve cada aula' : 'Lugar fixo'}`} fim={t.situacao === 'espera' ? <Selo titulo="Na espera" tom="alerta" /> : undefined} ultimo={i === f.turmas.length - 1} />
          ))}
        </Cartao>
      </Secao>

      <Saude aluno={f.id} nome={primeiro} situacao={f.saude} familia={f.cuida} podeLer />

      <Secao titulo="Contato">
        <Cartao>
          {!p || !Object.values(p).some(Boolean) ? (
            <Texto cor="textoSuave">Nenhum contato informado.</Texto>
          ) : (
            <>
              <Linha rotulo="Telefone" valor={p.telefone && mascaraTelefone(p.telefone)} />
              <Linha rotulo="E-mail" valor={p.email} />
              <Linha rotulo="CPF" valor={p.cpf && mascaraCpf(p.cpf)} />
              <Linha rotulo="Endereço" valor={p.endereco} />
              <Linha rotulo="Emergência" valor={[p.emergencia_nome, p.emergencia_telefone && mascaraTelefone(p.emergencia_telefone)].filter(Boolean).join(', ')} />
            </>
          )}
        </Cartao>
        {f.cuida && <Botao titulo="Atualizar contato" icone={Pencil} variante="secundario" aoTocar={() => setContato(true)} />}
      </Secao>

      <Documentos aluno={f.id} documentos={f.documentos} podeEnviar={f.cuida} />

      {f.responsaveis.length > 0 && (
        <Secao titulo="Responsáveis">
          <Cartao semPreenchimento>
            {f.responsaveis.map((r, i) => (
              <Item key={`${r.nome}${i}`} titulo={r.nome} detalhe={`${r.parentesco}${r.financeiro ? '. Responsável financeiro' : ''}`} ultimo={i === f.responsaveis.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}

      {f.cuida && f.pode_ter_acesso && (
        <Secao titulo={`Acesso de ${primeiro}`} texto="A partir dos 13 anos, com a sua autorização, pode ter a própria conta para ver a ficha e reservar aulas. Você continua decidindo o resto.">
          <Botao titulo={f.acesso === 'ativo' ? 'Gerenciar acesso' : 'Liberar acesso'} variante="secundario" aoTocar={() => setAcesso(true)} />
        </Secao>
      )}

      <Consentimentos lista={f.consentimentos} />

      {f.cuida && (
        <Secao titulo="Excluir os dados" texto={f.exclusao_pedida_em ? 'Pedido enviado. O dono da academia vai concluir a exclusão.' : 'Para quem saiu da academia e quer os dados pessoais apagados.'}>
          {f.exclusao_pedida_em ? (
            <Botao titulo="Cancelar o pedido de exclusão" variante="secundario" aoTocar={() => void executar(() => pedir(false), { sucesso: 'Pedido cancelado.' })} />
          ) : (
            <Botao titulo="Pedir exclusão" variante="discreto" aoTocar={() => setExclusao(true)} />
          )}
        </Secao>
      )}

      <Folha aberta={contato} titulo="Atualizar contato" aoFechar={() => setContato(false)}>
        {contato && <EditarContato ficha={f} aoFechar={() => setContato(false)} />}
      </Folha>
      <Folha aberta={acesso} titulo={`Acesso de ${primeiro}`} aoFechar={() => setAcesso(false)}>
        {acesso && <ConvidarPessoa pessoa={f.id} nome={primeiro} acesso={f.acesso} email={p?.email} aoFechar={() => setAcesso(false)} />}
      </Folha>
      <Confirmacao
        aberta={exclusao}
        titulo={`Pedir a exclusão dos dados de ${primeiro}?`}
        texto="O dono da academia recebe o pedido, encerra a matrícula e apaga contato, documentos, foto e saúde. Você pode cancelar antes disso."
        acao="Pedir exclusão"
        aoFechar={() => setExclusao(false)}
        aoConfirmar={() => {
          setExclusao(false);
          void executar(() => pedir(true), { sucesso: 'Pedido enviado ao dono da academia.' });
        }}
      />
    </>
  );
}

export default function FichaFamilia() {
  const { academia, ehEquipe } = useAcademia();
  const { aluno: id } = useLocalSearchParams<{ aluno: string }>();
  const ficha = useMinhaFicha(id);
  return (
    <Pagina titulo={ficha.data ? (ficha.data.nome_social ?? ficha.data.nome) : 'Ficha'} voltarPara={`/a/${academia.id}${ehEquipe ? '/familia' : ''}`}>
      <Consulta consulta={ficha}>{(f) => <Ficha key={f.id} f={f} />}</Consulta>
    </Pagina>
  );
}
