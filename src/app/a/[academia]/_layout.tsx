import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AcademiaProvider, useAcademia } from '@/dados/Academia';
import { daEquipe, daFamilia, listarPapeis, urlLogo, type Permissao } from '@/dados/acesso';
import { abreFinanceiro, useAcesso, useRegistrarAcesso } from '@/dados/acesso';
import { useLojaAberta } from '@/dados/loja';
import { useEventos } from '@/dados/eventos';
import { useVideos } from '@/dados/videos';
import { Sino } from '@/telas/Avisos';
import { EnvioChamadas } from '@/telas/EnvioChamadas';
import { Porta } from '@/telas/Porta';
import { TemaAcademia, useFormato, useTema } from '@/tema/Tema';
import { Award, Bell, CalendarDays, ClipboardList, Ellipsis, GraduationCap, HeartHandshake, House, LayoutGrid, LifeBuoy, Megaphone, Settings, ShoppingBag, SquarePlay, Ticket, UserPlus, UserRound, Users, Wallet } from '@/ui/icones';
import { iniciais } from '@/ui/Basicos';
import { Marca } from '@/ui/Marca';
import { Navegacao, type ItemMenu } from '@/ui/Navegacao';
import { Texto } from '@/ui/Texto';

/** Na próxima vez, a tela de abertura do site já vem com a marca da academia. Some ao sair da conta, junto com as outras cópias. */
function LembrarAbertura({ unica }: { unica: boolean }) {
  const { academia } = useAcademia();
  const { cores } = useTema();
  const { id, nome, logo } = academia;
  const { destaque, sobreDestaque } = cores;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    void AsyncStorage.setItem('copia:abertura', JSON.stringify({ id, unica, nome, iniciais: iniciais(nome), logo: urlLogo(logo), cor: destaque, sobre: sobreDestaque })).catch(() => undefined);
  }, [id, unica, nome, logo, destaque, sobreDestaque]);
  return null;
}

export default function AreaAcademia() {
  const { academia: id } = useLocalSearchParams<{ academia: string }>();
  const formato = useFormato();
  const celular = formato === 'celular';
  const meu = useAcesso().data?.academias.find((a) => a.id === id && a.situacao === 'ativa');
  const lojaAberta = useLojaAberta(id, Boolean(meu && daFamilia(meu.papeis)));
  useRegistrarAcesso(id, Boolean(meu));
  const temEventos = (useEventos(id, Boolean(meu)).data?.length ?? 0) > 0;
  const temVideos = (useVideos(id, Boolean(meu)).data?.videos.length ?? 0) > 0;
  return (
    <Porta>
      {(acesso) => {
        const academia = acesso.academias.find((a) => a.id === id && a.situacao === 'ativa');
        if (!academia) return <Redirect href="/inicio" />;
        const base = `/a/${id}`;
        const pode = (p: Permissao) => academia.permissoes.includes(p);
        const equipe = pode('equipe.gerenciar') ? [{ href: `${base}/equipe`, titulo: 'Equipe', icone: Users, lado: true }] : [];
        const turmas = { href: `${base}/turmas`, titulo: 'Turmas', icone: LayoutGrid, lado: true };
        const graduacao = { href: `${base}/graduacao`, titulo: 'Graduação', icone: Award };
        const financeiro = { href: `${base}/financeiro`, titulo: 'Financeiro', icone: Wallet };
        const veFinanceiro = abreFinanceiro(pode);
        const conta = { href: `${base}/conta`, titulo: 'Conta', icone: UserRound, tambem: [`${base}/notificacoes`] };
        const familia = daFamilia(academia.papeis) ? [{ href: `${base}/familia`, titulo: 'Minha área', icone: HeartHandshake, lado: true }] : [];
        const avisos = { href: `${base}/avisos`, titulo: 'Avisos', icone: Bell };
        const comunicados = pode('comunicados.enviar') ? [{ href: `${base}/comunicados`, titulo: 'Comunicados', icone: Megaphone, lado: true }] : [];
        const retencao = pode('retencao.ver') ? [{ href: `${base}/retencao`, titulo: 'Em risco', icone: LifeBuoy, lado: true }] : [];
        const interessados = pode('interessados.gerenciar') ? [{ href: `${base}/interessados`, titulo: 'Interessados', icone: UserPlus, lado: true }] : [];
        const matriculas = pode('alunos.editar') ? [{ href: `${base}/matriculas`, titulo: 'Matrículas', icone: ClipboardList, lado: true }] : [];
        const loja = pode('loja.vender') || pode('loja.gerenciar') ? [{ href: `${base}/vendas`, titulo: 'Loja', icone: ShoppingBag, lado: true, tambem: daFamilia(academia.papeis) ? undefined : [`${base}/loja`] }] : [];
        const videos = temVideos || pode('videos.publicar') ? [{ href: `${base}/videos`, titulo: 'Vídeos', icone: SquarePlay, lado: true }] : [];
        const eventos = temEventos || pode('eventos.publicar') ? [{ href: `${base}/eventos`, titulo: 'Eventos', icone: Ticket, lado: true }] : [];
        const daCasa: ItemMenu[] = [
          { href: base, titulo: 'Início', icone: House, exato: true, tambem: [`${base}/familia`, ...(celular ? [avisos.href, `${base}/videos`, `${base}/eventos`] : [])] },
          { href: `${base}/agenda`, titulo: 'Agenda', icone: CalendarDays, tambem: [`${base}/ler-qr`] },
          { href: `${base}/pagamentos`, titulo: 'Pagamentos', icone: Wallet },
          ...(lojaAberta ? [{ href: `${base}/loja`, titulo: 'Loja', icone: ShoppingBag }] : []),
          ...(celular ? [conta] : [...eventos, ...videos]),
        ];
        const aba = veFinanceiro ? financeiro : pode('graduacao.registrar') ? graduacao : turmas;
        const itens: ItemMenu[] = !daEquipe(academia.papeis) ? daCasa : [
          { href: base, titulo: 'Início', icone: House, exato: true, tambem: celular ? [avisos.href] : undefined },
          { href: `${base}/agenda`, titulo: 'Agenda', icone: CalendarDays, tambem: [`${base}/chamada`, `${base}/presencas`] },
          ...(pode('alunos.ver') || academia.papeis.includes('professor') ? [{ href: `${base}/alunos`, titulo: 'Alunos', icone: GraduationCap, tambem: celular ? [`${base}/matriculas`] : undefined }] : []),
          // No celular cabem poucas abas: o resto fica em Mais.
          ...(celular
            ? [aba, { href: `${base}/ajustes`, titulo: 'Mais', icone: Ellipsis, tambem: [turmas, graduacao, financeiro].map((x) => x.href).filter((h) => h !== aba.href).concat(`${base}/eventos`, `${base}/videos`, `${base}/vendas`, `${base}/loja`, `${base}/retencao`, `${base}/interessados`, `${base}/comunicados`, `${base}/equipe`, `${base}/familia`, `${base}/pagamentos`, conta.href) }]
            : [...interessados, ...matriculas, turmas, ...(pode('graduacao.ver') ? [graduacao] : []), ...(veFinanceiro ? [financeiro] : []), ...loja, ...eventos, ...videos, ...retencao, ...comunicados, ...equipe, ...familia, { href: `${base}/ajustes`, titulo: 'Ajustes', icone: Settings, lado: true }]),
        ];
        return (
          <AcademiaProvider academia={academia}>
            <TemaAcademia cor={academia.cor}>
              <Navegacao
                itens={itens}
                topo={
                  <>
                    <Marca nome={academia.nome} logo={academia.logo} tamanho={44} />
                    {formato === 'computador' && (
                      <Texto variante="destaque" numberOfLines={2} style={{ flexShrink: 1, lineHeight: 18 }}>
                        {academia.nome}
                      </Texto>
                    )}
                  </>
                }
                ferramentas={<Sino />}
                pessoa={{ nome: acesso.conta.nome, detalhe: listarPapeis(academia.papeis), href: conta.href, tambem: [...conta.tambem] }}>
                <LembrarAbertura unica={acesso.academias.length === 1 && !acesso.admin} />
                <EnvioChamadas />
                <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
              </Navegacao>
            </TemaAcademia>
          </AcademiaProvider>
        );
      }}
    </Porta>
  );
}
