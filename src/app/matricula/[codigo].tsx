import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { Acesso } from '@/dados/acesso';
import { esquecerDestino, guardarDestino } from '@/dados/destinoPendente';
import { useMatricula, type PaginaMatricula } from '@/dados/matricula';
import { useSessao } from '@/dados/Sessao';
import { sairDaConta } from '@/dados/sair';
import { faixaDeIdade, resumoHorarios } from '@/dados/turmas';
import { FormularioMatricula, type DadosResponsavel } from '@/telas/FormularioMatricula';
import { Porta } from '@/telas/Porta';
import { TemaAcademia, useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { CircleCheck, ClipboardList, MapPin } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

/** Quem ainda não entrou conhece a academia antes de criar a conta. */
function Apresentacao({ codigo, pagina }: { codigo: string; pagina: PaginaMatricula }) {
  const router = useRouter();
  const { cores } = useTema();
  const seguir = async (para: '/criar-conta' | '/entrar') => {
    await guardarDestino(`/matricula/${codigo}`);
    router.push(para);
  };
  return (
    <>
      <Cartao>
        <Texto>Para fazer a matrícula, sua ou de um filho, você cria uma conta com e-mail e senha. Com ela, depois acompanha o pedido e reserva as aulas.</Texto>
        <Botao titulo="Criar conta e continuar" largo aoTocar={() => void seguir('/criar-conta')} />
        <Botao titulo="Já tenho conta" variante="secundario" largo aoTocar={() => void seguir('/entrar')} />
      </Cartao>
      <Secao titulo="Onde">
        <Cartao semPreenchimento>
          {pagina.unidades.map((u, i) => (
            <Item key={u.id} titulo={u.nome} detalhe={u.endereco ?? pagina.cidade} inicio={<MapPin size={22} color={cores.textoSuave} />} ultimo={i === pagina.unidades.length - 1} />
          ))}
        </Cartao>
      </Secao>
      {pagina.turmas.length > 0 && (
        <Secao titulo="Turmas">
          <Cartao semPreenchimento>
            {pagina.turmas.map((t, i) => (
              <Item key={t.id} titulo={t.nome} detalhe={`${resumoHorarios(t.horarios)}${faixaDeIdade(t) ? `. ${faixaDeIdade(t)}` : ''}`} ultimo={i === pagina.turmas.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
    </>
  );
}

function Preencher({ codigo, pagina, conta }: { codigo: string; pagina: PaginaMatricula; conta: Acesso['conta'] }) {
  const router = useRouter();
  const [vez, setVez] = useState(0);
  const [enviado, setEnviado] = useState<string | null>(null);
  const [responsavel, setResponsavel] = useState<DadosResponsavel>();
  // Chegou de volta do cadastro: o link guardado já cumpriu o papel.
  useEffect(() => void esquecerDestino(), []);

  if (enviado)
    return (
      <Cartao>
        <Mensagem icone={CircleCheck} titulo="Matrícula enviada" texto={`A ${pagina.academia} vai analisar o pedido de ${enviado}. A resposta aparece aqui no sistema, na sua conta.`} />
        <Botao
          titulo="Matricular outra pessoa"
          largo
          aoTocar={() => {
            setVez(vez + 1);
            setEnviado(null);
          }}
        />
        <Botao titulo="Concluir" variante="secundario" largo aoTocar={() => router.replace('/inicio')} />
      </Cartao>
    );
  return (
    <>
      <Cartao>
        <Texto variante="destaque">Você está na conta {conta.email}</Texto>
        <Texto cor="textoSuave">A matrícula fica ligada a ela. Se for de outra pessoa adulta, entre com a conta dela.</Texto>
        <Botao titulo="Usar outra conta" variante="secundario" largo aoTocar={() => void guardarDestino(`/matricula/${codigo}`).then(() => sairDaConta())} />
      </Cartao>
      <FormularioMatricula
        key={vez}
        codigo={codigo}
        pagina={pagina}
        conta={conta}
        responsavel={responsavel}
        aoEnviar={(nome, r) => {
          if (r) setResponsavel(r);
          setEnviado(nome);
        }}
      />
    </>
  );
}

function Tela({ conta, usuario }: { conta?: Acesso['conta']; usuario: string | null }) {
  const router = useRouter();
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const pagina = useMatricula(codigo, usuario);
  return (
    <Pagina estreita titulo="Matrícula">
      <Consulta consulta={pagina} linhas={2}>
        {(p) =>
          p ? (
            <TemaAcademia cor={p.cor}>
              <View style={{ gap: espaco.lg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
                  <Marca nome={p.academia} logo={p.logo} tamanho={64} />
                  <View style={{ flex: 1 }}>
                    <Texto variante="subtitulo">{p.academia}</Texto>
                    <Texto cor="textoSuave">{p.cidade}</Texto>
                  </View>
                </View>
                {conta ? <Preencher codigo={codigo} pagina={p} conta={conta} /> : <Apresentacao codigo={codigo} pagina={p} />}
              </View>
            </TemaAcademia>
          ) : (
            <Mensagem icone={ClipboardList} titulo="Matrículas fechadas" texto="Este link não está recebendo matrículas agora. Fale com a academia." acao={{ titulo: 'Ir para o início', aoTocar: () => void esquecerDestino().then(() => router.replace('/inicio')) }} />
          )
        }
      </Consulta>
    </Pagina>
  );
}

export default function Matricula() {
  const { usuario, carregando } = useSessao();
  if (carregando) return null;
  return usuario ? <Porta>{(a) => <Tela conta={a.conta} usuario={usuario} />}</Porta> : <Tela usuario={null} />;
}
