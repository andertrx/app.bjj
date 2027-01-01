import { useRouter } from 'expo-router';
import { useState } from 'react';

import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { mascaraTelefone, telefoneValido } from '@/dados/validar';
import { Porta } from '@/telas/Porta';
import { TemaAcademia } from '@/tema/Tema';
import { DESTAQUE_PADRAO } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { EscolhaCor } from '@/ui/EscolhaCor';
import { Pagina } from '@/ui/Pagina';
import { Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

export default function CriarAcademia() {
  const router = useRouter();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState('');
  const [cidade, setCidade] = useState('');
  const [telefone, setTelefone] = useState('');
  const [daAulas, setDaAulas] = useState(false);
  const [unidade, setUnidade] = useState('Matriz');
  const [cor, setCor] = useState<string>(DESTAQUE_PADRAO);
  const [tentou, setTentou] = useState(false);
  const falta = (v: string) => v.trim().length < 2;

  const criar = async () => {
    setTentou(true);
    if (falta(nome) || falta(cidade) || !telefoneValido(telefone) || falta(unidade)) return;
    let id = '';
    const ok = await executar(
      async () => {
        id = await chamar<string>('criar_academia', { p_nome: nome, p_cidade: cidade, p_cor: cor, p_unidade: unidade, p_telefone: telefone, p_da_aulas: daAulas });
      },
      { sucesso: 'Academia criada.' },
    );
    if (ok) router.replace(`/a/${id}`);
  };

  return (
    <Porta>
      {() => (
        <TemaAcademia cor={cor}>
          <Pagina estreita titulo="Criar academia" texto="Você poderá mudar tudo isso depois." voltarPara="/">
            <Campo rotulo="Nome da academia" valor={nome} aoMudar={setNome} maxLength={80} erro={tentou && falta(nome) ? 'Informe o nome.' : undefined} />
            <Campo rotulo="Cidade" valor={cidade} aoMudar={setCidade} maxLength={80} erro={tentou && falta(cidade) ? 'Informe a cidade.' : undefined} />
            <Campo rotulo="Telefone da academia" valor={telefone} aoMudar={(v) => setTelefone(mascaraTelefone(v))} inputMode="tel" ajuda="Com DDD. A administração do sistema usa para falar com você." erro={tentou && !telefoneValido(telefone) ? 'Informe o telefone com DDD.' : undefined} />
            <Campo rotulo="Nome da primeira unidade" valor={unidade} aoMudar={setUnidade} maxLength={80} ajuda="Se só existe um endereço, deixe Matriz." erro={tentou && falta(unidade) ? 'Informe um nome para a unidade.' : undefined} />
            <Cartao>
              <Interruptor titulo="Você também dá aulas?" descricao={daAulas ? 'Você entra como dono e professor: faz chamada e registra faixas e graus' : 'Você entra como dono. Dá para mudar depois, em Equipe'} ligado={daAulas} aoMudar={setDaAulas} />
            </Cartao>
            <Cartao>
              <Texto variante="destaque">Cor da academia</Texto>
              <EscolhaCor cor={cor} aoMudar={setCor} />
            </Cartao>
            <Botao titulo="Criar academia" largo carregando={executando} aoTocar={() => void criar()} />
          </Pagina>
        </TemaAcademia>
      )}
    </Porta>
  );
}
