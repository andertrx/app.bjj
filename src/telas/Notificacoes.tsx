import { useQuery } from '@tanstack/react-query';
import { Linking } from 'react-native';
import { useState } from 'react';

import { dataDe } from '@/dados/avisos';
import { nomeGrupo, usePreferencias, type Canal, type Preferencias } from '@/dados/lembretes';
import { desligarPush, ligarPush, situacaoPush } from '@/dados/push';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Trash2 } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor } from '@/ui/Selecao';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Escolhas({ canal, grupos }: { canal: Canal; grupos: Preferencias['grupos'] }) {
  const { executar } = useAcao();
  // Mostra a escolha na hora e volta atrás se não der para salvar.
  const [mudadas, setMudadas] = useState<Record<string, boolean>>({});
  return (
    <Cartao>
      {grupos.map((g) => (
        <Interruptor
          key={g.grupo}
          titulo={nomeGrupo[g.grupo].titulo}
          descricao={nomeGrupo[g.grupo].detalhe}
          ligado={mudadas[g.grupo] ?? g[canal]}
          aoMudar={(ligado) => {
            setMudadas((m) => ({ ...m, [g.grupo]: ligado }));
            void executar(() => chamar('salvar_preferencia', { p_grupo: g.grupo, p_canal: canal, p_ligado: ligado })).then((ok) => {
              if (!ok) setMudadas((m) => ({ ...m, [g.grupo]: !ligado }));
            });
          }}
        />
      ))}
    </Cartao>
  );
}

function EsteCelular({ servidor }: { servidor: boolean }) {
  const situacao = useQuery({ queryKey: ['push'], staleTime: 0, queryFn: situacaoPush });
  const { executar, executando } = useAcao();
  const s = situacao.data;
  if (s === undefined) return null;
  if (s === 'navegador') return <Texto cor="textoSuave">As notificações tocam no aplicativo do celular. No navegador, veja os avisos pelo sino.</Texto>;
  if (s === 'indisponivel' || !servidor) return <Texto cor="textoSuave">As notificações no celular ainda não estão ligadas neste aplicativo. Suas escolhas já ficam guardadas.</Texto>;
  if (s === 'ligado') return <Botao titulo="Desligar neste celular" variante="secundario" largo carregando={executando} aoTocar={() => void executar(desligarPush, { sucesso: 'Este celular não recebe mais notificações.' })} />;
  if (s === 'negado')
    return (
      <>
        <Texto cor="textoSuave">As notificações estão bloqueadas nos ajustes do celular. Libere por lá e volte aqui.</Texto>
        <Botao titulo="Abrir ajustes do celular" variante="secundario" largo aoTocar={() => void Linking.openSettings()} />
      </>
    );
  return <Botao titulo="Ligar neste celular" largo carregando={executando} aoTocar={() => void executar(ligarPush)} />;
}

function Conteudo({ p }: { p: Preferencias }) {
  const { executar } = useAcao();
  const [tirar, setTirar] = useState<Preferencias['aparelhos'][number] | null>(null);
  return (
    <>
      <Secao titulo="Por e-mail" texto={p.email ? `Para ${p.endereco}` : 'O envio de e-mails ainda não está ligado neste sistema. Suas escolhas já ficam guardadas.'}>
        <Escolhas canal="email" grupos={p.grupos} />
      </Secao>
      <Secao titulo="Notificação no celular">
        <EsteCelular servidor={p.push} />
        <Escolhas canal="push" grupos={p.grupos} />
      </Secao>
      {p.aparelhos.length > 0 && (
        <Secao titulo="Celulares que recebem">
          <Cartao semPreenchimento>
            {p.aparelhos.map((a, i) => (
              <Item key={a.id} titulo={a.nome} detalhe={`Usado em ${dataDe(a.visto_em)}`} fim={<BotaoIcone icone={Trash2} rotulo={`Remover ${a.nome}`} aoTocar={() => setTirar(a)} />} ultimo={i === p.aparelhos.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
      <Confirmacao
        aberta={tirar !== null}
        titulo={`Remover ${tirar?.nome ?? ''}?`}
        texto="Ele deixa de receber notificações desta conta. Dá para ligar de novo pelo próprio celular."
        acao="Remover celular"
        aoFechar={() => setTirar(null)}
        aoConfirmar={() => {
          const id = tirar?.id;
          setTirar(null);
          void executar(() => chamar('esquecer_aparelho', { p_id: id }), { sucesso: 'Celular removido.' });
        }}
      />
    </>
  );
}

export function Notificacoes({ voltarPara }: { voltarPara: string }) {
  const preferencias = usePreferencias();
  return (
    <Pagina estreita titulo="Notificações" texto="Escolha o que chega até você. Tudo continua aparecendo nos avisos do app." voltarPara={voltarPara}>
      <Consulta consulta={preferencias}>{(p) => <Conteudo p={p} />}</Consulta>
    </Pagina>
  );
}
