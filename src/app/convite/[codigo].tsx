import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { listarPapeis, type Papel } from '@/dados/acesso';
import { esquecerDestino, guardarDestino } from '@/dados/destinoPendente';
import { useSessao } from '@/dados/Sessao';
import { sairDaConta } from '@/dados/sair';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Porta } from '@/telas/Porta';
import { TemaAcademia } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Mail } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

type Convite = { academia: string; cidade: string; cor: string; logo: string | null; papeis: Papel[]; email: string; /** Primeiro nome, no convite de aluno ou responsável. */ para: string | null };

function Detalhe({ codigo, conta }: { codigo: string; conta?: string }) {
  const router = useRouter();
  const { executar, executando } = useAcao();
  const convite = useQuery({ queryKey: ['convite', codigo], queryFn: () => chamar<Convite | null>('ver_convite', { p_codigo: codigo }) });

  const aceitar = async () => {
    let academia = '';
    const ok = await executar(
      async () => {
        academia = await chamar<string>('aceitar_convite', { p_codigo: codigo });
        await esquecerDestino();
      },
      { sucesso: 'Acesso liberado.' },
    );
    if (ok) router.replace(`/a/${academia}`);
  };
  const seguir = async (para: '/criar-conta' | '/entrar') => {
    await guardarDestino(`/convite/${codigo}`);
    router.push(para);
  };
  const ignorar = async () => {
    await esquecerDestino();
    router.replace('/inicio');
  };

  return (
    <Consulta consulta={convite} linhas={1}>
      {(c) =>
        c ? (
          <TemaAcademia cor={c.cor}>
            <Cartao>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
                <Marca nome={c.academia} logo={c.logo} tamanho={64} />
                <View style={{ flex: 1 }}>
                  <Texto variante="subtitulo">{c.academia}</Texto>
                  <Texto cor="textoSuave">{c.cidade}</Texto>
                </View>
              </View>
              <Texto>
                {c.para ? `Acesso de ${c.para}` : 'Função'}: {listarPapeis(c.papeis)}. Convite para {c.email}.
              </Texto>
              {conta ? (
                <>
                  <Botao titulo="Aceitar convite" largo carregando={executando} aoTocar={() => void aceitar()} />
                  <Botao titulo="Agora não" variante="secundario" largo aoTocar={() => void ignorar()} />
                  <Texto variante="legenda" cor="textoSuave" centro>
                    Você está na conta {conta}.
                  </Texto>
                  <Botao
                    titulo="Usar outra conta"
                    variante="discreto"
                    largo
                    aoTocar={() => void guardarDestino(`/convite/${codigo}`).then(() => sairDaConta())}
                  />
                </>
              ) : (
                <>
                  <Botao titulo="Criar minha conta" largo aoTocar={() => void seguir('/criar-conta')} />
                  <Botao titulo="Já tenho conta" variante="secundario" largo aoTocar={() => void seguir('/entrar')} />
                </>
              )}
            </Cartao>
          </TemaAcademia>
        ) : (
          <Mensagem icone={Mail} titulo="Este convite não vale mais" texto="Ele pode ter vencido, sido cancelado ou já usado. Peça um novo à academia." acao={{ titulo: 'Ir para o início', aoTocar: () => void ignorar() }} />
        )
      }
    </Consulta>
  );
}

export default function TelaConvite() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const { usuario } = useSessao();
  const pagina = (conta?: string) => (
    <Pagina estreita titulo="Você recebeu um convite">
      <Detalhe codigo={codigo} conta={conta} />
    </Pagina>
  );
  return usuario ? <Porta>{(a) => pagina(a.conta.email)}</Porta> : pagina();
}
