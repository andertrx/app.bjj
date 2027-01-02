import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { daEquipe, type Acesso } from '@/dados/acesso';
import { salvarTexto } from '@/dados/arquivos';
import { identidade } from '@/dados/identidade';
import { sairDaConta, sairDosOutros } from '@/dados/sair';
import { chamar, supabase } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Bell, Building2, Download, KeyRound, LogOut } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const baixarDados = async () => salvarTexto('meus-dados.json', JSON.stringify(await chamar('exportar_meus_dados'), null, 2), 'application/json');

function ExcluirConta() {
  const sozinho = useQuery({ queryKey: ['sem-outro-dono'], staleTime: 0, queryFn: () => chamar<{ id: string; nome: string }[]>('academias_sem_outro_dono') });
  const { executar, executando } = useAcao();
  const [texto, setTexto] = useState('');
  const excluir = (ids: string[]) =>
    executar(async () => {
      await chamar('excluir_minha_conta', { p_encerrar: ids });
      await sairDaConta();
    });
  return (
    <Consulta consulta={sozinho} linhas={1}>
      {(academias) => (
        <>
          <Texto>Seu acesso e seus dados pessoais são apagados agora. Não dá para desfazer. As fichas de aluno continuam com a academia: para apagá-las, peça a exclusão em cada ficha antes.</Texto>
          {academias.length > 0 && (
            <Texto cor="perigo">
              Você é o único dono de {academias.map((a) => a.nome).join(', ')}. Se continuar, {academias.length === 1 ? 'ela será encerrada' : 'elas serão encerradas'} e toda a equipe perde o acesso. Para manter, dê a função de dono a outra pessoa antes.
            </Texto>
          )}
          <Campo rotulo="Digite EXCLUIR para confirmar" valor={texto} aoMudar={setTexto} autoCapitalize="characters" autoCorrect={false} />
          <Botao titulo={academias.length > 0 ? 'Encerrar e excluir conta' : 'Excluir minha conta'} variante="perigo" largo desativado={texto.trim().toUpperCase() !== 'EXCLUIR'} carregando={executando} aoTocar={() => void excluir(academias.map((a) => a.id))} />
        </>
      )}
    </Consulta>
  );
}

export function MinhaConta({ acesso, voltarPara, notificacoes }: { acesso: Acesso; voltarPara?: string; notificacoes: string }) {
  const router = useRouter();
  const { cores, tema, reduzirMovimento, mudar } = useTema();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState(acesso.conta.nome);
  const [atual, setAtual] = useState('');
  const [senha, setSenha] = useState('');
  const [erroSenha, setErroSenha] = useState<string>();
  const [trocarSenha, setTrocarSenha] = useState(false);
  const [excluir, setExcluir] = useState(false);
  const icone = { size: 22, color: cores.textoSuave };

  const salvarNome = () =>
    executar(
      async () => {
        const { error } = await supabase.from('contas').update({ nome: nome.trim() }).eq('id', acesso.conta.id);
        if (error) throw error;
      },
      { sucesso: 'Nome atualizado.' },
    );
  const fecharSenha = () => {
    setTrocarSenha(false);
    setAtual('');
    setSenha('');
    setErroSenha(undefined);
  };
  const salvarSenha = async () => {
    if (!atual) return setErroSenha('Informe a senha atual.');
    if (senha.length < 8) return setErroSenha('A senha precisa ter pelo menos 8 caracteres.');
    setErroSenha(undefined);
    const ok = await executar(
      async () => {
        const { error } = await supabase.auth.updateUser({ password: senha, current_password: atual });
        if (error) throw error;
        // Quem estiver com a senha antiga em outro aparelho sai.
        await sairDosOutros();
      },
      { sucesso: 'Senha trocada. Os outros aparelhos saíram da conta.', aoErro: setErroSenha },
    );
    if (ok) {
      fecharSenha();
    }
  };

  return (
    <Pagina estreita titulo="Minha conta" texto={acesso.conta.email} voltarPara={voltarPara}>
      <Campo rotulo="Seu nome" valor={nome} aoMudar={setNome} maxLength={120} autoComplete="name" />
      {nome.trim() !== acesso.conta.nome && <Botao titulo="Salvar nome" largo desativado={nome.trim().length < 2} carregando={executando} aoTocar={() => void salvarNome()} />}

      <Secao titulo="Aparência">
        <Cartao>
          <Segmentado
            rotulo="Tema"
            valor={tema}
            aoMudar={(t) => mudar({ tema: t })}
            opcoes={[
              { valor: 'escuro', titulo: 'Escuro' },
              { valor: 'claro', titulo: 'Claro' },
              { valor: 'sistema', titulo: 'Do aparelho' },
            ]}
          />
          <Interruptor titulo="Reduzir movimento" descricao="Troca as animações por mudanças simples" ligado={reduzirMovimento} aoMudar={(v) => mudar({ reduzirMovimento: v })} />
        </Cartao>
      </Secao>

      <Secao titulo="Acesso">
        <Cartao semPreenchimento>
          <Item titulo="Notificações" detalhe="O que chega por e-mail e no celular" inicio={<Bell {...icone} />} aoTocar={() => router.push(notificacoes as Href)} />
          {(acesso.academias.length > 1 || acesso.admin) && <Item titulo="Trocar de academia" inicio={<Building2 {...icone} />} aoTocar={() => router.replace('/inicio')} />}
          {acesso.academias.length === 1 && !acesso.admin && daEquipe(acesso.academias[0].papeis) && <Item titulo="Criar outra academia" inicio={<Building2 {...icone} />} aoTocar={() => router.push('/criar-academia')} />}
          <Item titulo="Trocar senha" inicio={<KeyRound {...icone} />} aoTocar={() => setTrocarSenha(true)} />
          <Item titulo="Sair deste aparelho" inicio={<LogOut {...icone} />} aoTocar={() => void sairDaConta()} ultimo />
        </Cartao>
      </Secao>

      <Secao titulo="Seus dados">
        <Cartao semPreenchimento>
          <Item titulo="Baixar meus dados" inicio={<Download {...icone} />} aoTocar={() => void executar(baixarDados)} />
          <Item titulo="Termos de uso" aoTocar={() => router.push('/documentos/uso' as Href)} />
          <Item titulo="Política de privacidade" aoTocar={() => router.push('/documentos/privacidade' as Href)} ultimo={!identidade.email} />
          {identidade.email && <Item titulo="Falar sobre privacidade" detalhe={identidade.email} aoTocar={() => void Linking.openURL(`mailto:${identidade.email}`)} ultimo />}
        </Cartao>
        <View style={{ marginTop: espaco.xs }}>
          <Botao titulo="Excluir minha conta" variante="secundario" largo aoTocar={() => setExcluir(true)} />
        </View>
      </Secao>

      <Folha aberta={trocarSenha} titulo="Trocar senha" aoFechar={fecharSenha}>
        <Campo rotulo="Senha atual" tipo="senha" valor={atual} aoMudar={setAtual} autoComplete="current-password" ajuda="Se não lembra, saia da conta e toque em Esqueci minha senha." />
        <Campo rotulo="Nova senha" tipo="senha" valor={senha} aoMudar={setSenha} autoComplete="new-password" ajuda="Pelo menos 8 caracteres." erro={erroSenha} onSubmitEditing={() => void salvarSenha()} />
        <Botao titulo="Salvar senha" largo carregando={executando} aoTocar={() => void salvarSenha()} />
      </Folha>
      <Folha aberta={excluir} titulo="Excluir minha conta" aoFechar={() => setExcluir(false)}>
        {excluir && <ExcluirConta />}
      </Folha>
    </Pagina>
  );
}
