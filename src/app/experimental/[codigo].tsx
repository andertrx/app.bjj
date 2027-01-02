import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { nomeOrigem, useExperimental, type Origem, type PaginaExperimental } from '@/dados/interessados';
import { chamar } from '@/dados/supabase';
import { faixaDeIdade, resumoHorarios } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { mascaraTelefone, telefoneValido } from '@/dados/validar';
import { lista, Opcoes } from '@/telas/Contato';
import { TemaAcademia, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { CalendarDays, CircleCheck, MapPin } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

type Quem = 'eu' | 'crianca';

function Formulario({ codigo, p, aoEnviar }: { codigo: string; p: PaginaExperimental; aoEnviar: (nome: string) => void }) {
  const router = useRouter();
  const { executar, executando } = useAcao();
  const [d, setD] = useState<{ quem?: Quem; nome: string; telefone: string; origem?: Origem; turma: string }>({ nome: '', telefone: '', turma: '' });
  const [erro, setErro] = useState<string>();
  const mudar = (parte: Partial<typeof d>) => setD({ ...d, ...parte });
  const turma = p.turmas.find((t) => t.id === d.turma);
  const enviar = async () => {
    if (!d.quem) return setErro('Diga para quem é a aula.');
    if (d.nome.trim().length < 2) return setErro('Informe o seu nome.');
    if (!telefoneValido(d.telefone)) return setErro('Informe o WhatsApp com DDD.');
    if (!d.origem) return setErro('Diga como conheceu a academia.');
    setErro(undefined);
    const dados = { nome: d.nome, telefone: d.telefone, origem: d.origem, turma: d.turma, crianca: d.quem === 'crianca' };
    if (await executar(() => chamar('pedir_experimental', { p_codigo: codigo, p: dados }), { aoErro: setErro })) aoEnviar(d.nome.trim().split(' ')[0]);
  };
  return (
    <Cartao>
      <Opcoes<Quem>
        titulo="Para quem é a aula"
        opcoes={[
          { valor: 'eu', titulo: 'Para mim' },
          { valor: 'crianca', titulo: 'Para uma criança ou adolescente' },
        ]}
        valor={d.quem}
        aoMudar={(quem) => mudar({ quem })}
      />
      <Texto variante="legenda" cor="textoSuave">
        {d.quem === 'crianca' ? 'Coloque o seu nome e o seu WhatsApp, não os da criança.' : 'Tem menos de 18 anos? Peça ao seu responsável para preencher.'}
      </Texto>
      <Campo rotulo="Seu nome" valor={d.nome} aoMudar={(nome) => mudar({ nome })} maxLength={120} autoComplete="name" />
      <Campo rotulo="Seu WhatsApp" valor={d.telefone} aoMudar={(v) => mudar({ telefone: mascaraTelefone(v) })} inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" />
      <Opcoes<Origem> titulo="Como conheceu a academia" opcoes={lista({ ...nomeOrigem, indicacao: 'Alguém indicou', passou: 'Passei na frente' })} valor={d.origem} aoMudar={(origem) => mudar({ origem })} />
      {p.turmas.length > 0 && (
        <>
          <Opcoes titulo="Turma que interessa (opcional)" opcoes={[{ valor: '', titulo: 'Ainda não sei' }, ...p.turmas.map((t) => ({ valor: t.id, titulo: t.nome }))]} valor={d.turma} aoMudar={(v) => mudar({ turma: v })} />
          {turma && (
            <Texto variante="legenda" cor="textoSuave">
              {[resumoHorarios(turma.horarios), faixaDeIdade(turma)].filter(Boolean).join('. ')}
            </Texto>
          )}
        </>
      )}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Pedir aula experimental" largo carregando={executando} aoTocar={() => void enviar()} />
      <Texto variante="legenda" cor="textoSuave">
        {`Seu nome e WhatsApp vão para a ${p.academia}, só para combinar a aula com você. Se você não virar aluno, são apagados em até um ano depois do último contato. Para apagar antes, é só pedir à academia.`}
      </Texto>
      <Botao titulo="Política de privacidade" variante="discreto" largo aoTocar={() => router.push('/documentos/privacidade' as Href)} />
    </Cartao>
  );
}

function Conteudo({ codigo, p }: { codigo: string; p: PaginaExperimental }) {
  const { cores } = useTema();
  const [enviado, setEnviado] = useState<string | null>(null);
  return (
    <View style={{ gap: espaco.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <Marca nome={p.academia} logo={p.logo} tamanho={64} />
        <View style={{ flex: 1 }}>
          <Texto variante="subtitulo">{p.academia}</Texto>
          <Texto cor="textoSuave">{p.cidade}</Texto>
        </View>
      </View>
      {enviado ? (
        <Cartao>
          <Mensagem icone={CircleCheck} titulo={`Recebemos, ${enviado}!`} texto={`A ${p.academia} vai chamar você no WhatsApp para combinar o dia. A aula só fica marcada depois dessa conversa.`} acao={{ titulo: 'Enviar outro pedido', aoTocar: () => setEnviado(null) }} />
        </Cartao>
      ) : (
        <Formulario codigo={codigo} p={p} aoEnviar={setEnviado} />
      )}
      <Secao titulo="Onde">
        <Cartao semPreenchimento>
          {p.unidades.map((u, i) => (
            <Item key={u.id} titulo={u.nome} detalhe={u.endereco ?? p.cidade} inicio={<MapPin size={22} color={cores.textoSuave} />} ultimo={i === p.unidades.length - 1} />
          ))}
        </Cartao>
      </Secao>
    </View>
  );
}

/** Aberto a qualquer pessoa, sem login. */
export default function AulaExperimental() {
  const router = useRouter();
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const pagina = useExperimental(codigo);
  return (
    <Pagina estreita titulo="Aula experimental">
      <Consulta consulta={pagina} linhas={2}>
        {(p) =>
          p ? (
            <TemaAcademia cor={p.cor}>
              <Conteudo codigo={codigo} p={p} />
            </TemaAcademia>
          ) : (
            <Mensagem icone={CalendarDays} titulo="Formulário fechado" texto="Este link não está recebendo pedidos agora. Fale com a academia." acao={{ titulo: 'Ir para o início', aoTocar: () => router.replace('/inicio') }} />
          )
        }
      </Consulta>
    </Pagina>
  );
}
