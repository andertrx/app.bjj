import { useQuery } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { View } from 'react-native';

import { daEquipe, listarPapeis, type Acesso } from '@/dados/acesso';
import { lerArea } from '@/dados/area';
import { nomeEsporte } from '@/dados/esportes';
import { lerDestino } from '@/dados/destinoPendente';
import { Pedidos } from '@/telas/Pedidos';
import { Porta } from '@/telas/Porta';
import { TemaAcademia, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Abertura } from '@/ui/Abertura';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Building2, GraduationCap, Mail, ShieldCheck, UserRound, type Icone as TipoIcone } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

function Destino({ acesso }: { acesso: Acesso }) {
  const router = useRouter();
  const { cores } = useTema();
  const destino = useQuery({ queryKey: ['destino-pendente'], queryFn: lerDestino, gcTime: 0, staleTime: 0 });
  const area = useQuery({ queryKey: ['area-de-entrada'], queryFn: lerArea, gcTime: 0, staleTime: 0 });
  const { academias, admin, conta, pedidos } = acesso;

  if (destino.isPending || area.isPending) return <Abertura />;
  if (destino.data) return <Redirect href={destino.data} />;
  if (academias.length === 1 && !admin && academias[0].situacao === 'ativa') return <Redirect href={`/a/${academias[0].id}`} />;

  const perfil = <BotaoIcone icone={UserRound} rotulo="Minha conta" aoTocar={() => router.push('/conta')} />;
  const primeiro = conta.nome.split(' ')[0];

  const variosEsportes = new Set(academias.map((a) => a.esporte)).size > 1;

  // Quem mandou matrícula é aluno ou responsável: só o andamento dela interessa aqui.
  if (academias.length === 0 && !admin && pedidos.length > 0)
    return (
      <Pagina estreita titulo={`Olá, ${primeiro}`} texto={pedidos.some((p) => p.situacao === 'pendente') ? 'Recebemos sua matrícula. Quando a academia aprovar, as aulas e os pagamentos aparecem aqui.' : undefined} acao={perfil}>
        <Pedidos pedidos={pedidos} />
      </Pagina>
    );

  if (academias.length === 0 && !admin && area.data === 'aluno')
    return (
      <Pagina estreita titulo={`Olá, ${primeiro}`} texto="Falta ligar sua conta à academia." acao={perfil}>
        <Cartao>
          <Apresentacao icone={GraduationCap} titulo="Peça o link da sua academia" texto={`A recepção envia o link de matrícula ou um convite para ${conta.email}. Ao abrir o link, suas aulas aparecem aqui.`} />
        </Cartao>
      </Pagina>
    );

  if (academias.length === 0 && !admin)
    return (
      <Pagina estreita titulo={`Olá, ${primeiro}`} texto="Como você quer começar?" acao={perfil}>
        <Cartao>
          <Apresentacao icone={GraduationCap} titulo="Sou aluno ou responsável" texto="Abra o link de matrícula da sua academia. Se já treina lá, peça à recepção o seu acesso." />
        </Cartao>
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
                detalhe={a.situacao === 'suspensa' ? 'Acesso suspenso. Fale com o suporte.' : [variosEsportes && a.esporte && nomeEsporte[a.esporte], listarPapeis(a.papeis)].filter(Boolean).join('. ')}
                inicio={<Marca nome={a.nome} logo={a.logo} tamanho={44} />}
                fim={a.situacao === 'suspensa' ? <Selo titulo="Suspensa" tom="alerta" /> : undefined}
                aoTocar={a.situacao === 'ativa' ? () => router.push(`/a/${a.id}`) : undefined}
                ultimo={i === academias.length - 1}
              />
            </TemaAcademia>
          ))}
        </Cartao>
      )}
      <Pedidos pedidos={pedidos} />
      {(admin || academias.some((a) => daEquipe(a.papeis))) && (
        <Botao titulo={academias.length > 0 ? 'Criar outra academia' : 'Criar uma academia'} variante="secundario" largo aoTocar={() => router.push('/criar-academia')} />
      )}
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
