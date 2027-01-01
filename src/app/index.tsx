import { useQuery } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { View } from 'react-native';

import { listarPapeis, type Acesso } from '@/dados/acesso';
import { lerConvite } from '@/dados/convitePendente';
import { Porta } from '@/telas/Porta';
import { TemaAcademia, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Building2, Mail, ShieldCheck, UserRound, type Icone as TipoIcone } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

function Destino({ acesso }: { acesso: Acesso }) {
  const router = useRouter();
  const { cores } = useTema();
  const convite = useQuery({ queryKey: ['convite-pendente'], queryFn: lerConvite, gcTime: 0, staleTime: 0 });
  const { academias, admin, conta } = acesso;

  if (convite.isPending) return null;
  if (convite.data) return <Redirect href={`/convite/${convite.data}`} />;
  if (academias.length === 1 && !admin && academias[0].situacao === 'ativa') return <Redirect href={`/a/${academias[0].id}`} />;

  const perfil = <BotaoIcone icone={UserRound} rotulo="Minha conta" aoTocar={() => router.push('/conta')} />;
  const primeiro = conta.nome.split(' ')[0];

  if (academias.length === 0 && !admin)
    return (
      <Pagina estreita titulo={`Olá, ${primeiro}`} texto="Como você quer começar?" acao={perfil}>
        <Cartao>
          <Apresentacao icone={Building2} titulo="Tenho uma academia" texto="Cadastre a academia e convide sua equipe. Leva menos de um minuto." />
          <Botao titulo="Criar minha academia" largo aoTocar={() => router.push('/criar-academia')} />
        </Cartao>
        <Cartao>
          <Apresentacao icone={Mail} titulo="Trabalho em uma academia" texto={`Peça ao dono um convite para ${conta.email} e abra o link que ele enviar.`} />
        </Cartao>
      </Pagina>
    );

  return (
    <Pagina estreita titulo={`Olá, ${primeiro}`} texto={academias.length > 0 ? 'Escolha onde entrar.' : undefined} acao={perfil}>
      {admin && (
        <Cartao semPreenchimento>
          <Item titulo="Central" detalhe="Todas as academias do sistema" inicio={<ShieldCheck size={26} color={cores.destaqueTexto} style={{ marginHorizontal: 9 }} />} aoTocar={() => router.push('/central')} ultimo />
        </Cartao>
      )}
      {academias.length > 0 && (
        <Cartao semPreenchimento>
          {academias.map((a, i) => (
            <TemaAcademia key={a.id} cor={a.cor}>
              <Item
                titulo={a.nome}
                detalhe={a.situacao === 'suspensa' ? 'Acesso suspenso. Fale com o suporte.' : listarPapeis(a.papeis)}
                inicio={<Marca nome={a.nome} logo={a.logo} tamanho={44} />}
                fim={a.situacao === 'suspensa' ? <Selo titulo="Suspensa" tom="alerta" /> : undefined}
                aoTocar={a.situacao === 'ativa' ? () => router.push(`/a/${a.id}`) : undefined}
                ultimo={i === academias.length - 1}
              />
            </TemaAcademia>
          ))}
        </Cartao>
      )}
      <Botao titulo="Criar outra academia" variante="secundario" largo aoTocar={() => router.push('/criar-academia')} />
    </Pagina>
  );
}

function Apresentacao({ icone: Icone, titulo, texto }: { icone: TipoIcone; titulo: string; texto: string }) {
  const { cores } = useTema();
  return (
    <View style={{ flexDirection: 'row', gap: espaco.md }}>
      <Icone size={26} color={cores.destaqueTexto} />
      <View style={{ flex: 1 }}>
        <Texto variante="destaque">{titulo}</Texto>
        <Texto cor="textoSuave">{texto}</Texto>
      </View>
    </View>
  );
}

export default function Inicio() {
  return <Porta>{(acesso) => <Destino acesso={acesso} />}</Porta>;
}
