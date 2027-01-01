import { useState } from 'react';
import { Linking, Platform, Share, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { descricaoPapel, listarPapeis, nomePapel, useAcesso, type Papel, type Permissao } from '@/dados/acesso';
import { useEquipe, usePermissoes, type Convite, type Pessoa } from '@/dados/consultas';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { emailValido } from '@/dados/validar';
import { useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Copy, MessageCircle, Search, Share2, UserPlus } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Confirmacao, Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { useRouter } from 'expo-router';

const DA_EQUIPE: Papel[] = ['dono', 'gestor', 'recepcao', 'professor'];
const site = () => (Platform.OS === 'web' ? window.location.origin : (process.env.EXPO_PUBLIC_SITE_URL ?? ''));

function EscolhaPapeis({ valor, aoMudar, ehDono }: { valor: Papel[]; aoMudar: (p: Papel[]) => void; ehDono: boolean }) {
  return (
    <View>
      {DA_EQUIPE.filter((p) => ehDono || (p !== 'dono' && p !== 'gestor')).map((p) => (
        <Interruptor key={p} titulo={nomePapel[p]} descricao={descricaoPapel[p]} ligado={valor.includes(p)} aoMudar={(v) => aoMudar(v ? [...valor, p] : valor.filter((x) => x !== p))} />
      ))}
    </View>
  );
}

function NovoConvite({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const { academia, ehDono } = useAcademia();
  const avisar = useAviso();
  const { executar, executando } = useAcao();
  const [email, setEmail] = useState('');
  const [papeis, setPapeis] = useState<Papel[]>(['professor']);
  const [erro, setErro] = useState<string>();
  const [link, setLink] = useState<string | null>(null);

  const fechar = () => {
    aoFechar();
    setEmail('');
    setPapeis(['professor']);
    setErro(undefined);
    setLink(null);
  };
  const criar = async () => {
    if (!emailValido(email)) return setErro('Informe um e-mail válido.');
    if (papeis.length === 0) return setErro('Escolha ao menos uma função.');
    setErro(undefined);
    await executar(
      async () => {
        const codigo = await chamar<string>('criar_convite', { p_academia: academia.id, p_email: email, p_papeis: papeis });
        setLink(`${site()}/convite/${codigo}`);
      },
      { aoErro: setErro },
    );
  };
  const texto = `Você foi convidado para a equipe da ${academia.nome}. Entre com o e-mail ${email.trim().toLowerCase()}: ${link}`;

  return (
    <Folha aberta={aberta} titulo={link ? 'Convite criado' : 'Convidar para a equipe'} aoFechar={fechar}>
      {link ? (
        <>
          <Texto cor="textoSuave">Envie este link para {email.trim().toLowerCase()}. Ele vale por 7 dias e só funciona com esse e-mail. Por segurança, não será mostrado de novo.</Texto>
          <Texto selectable variante="rotulo">
            {link}
          </Texto>
          {Platform.OS === 'web' ? (
            <>
              <Botao
                titulo="Copiar link"
                icone={Copy}
                largo
                aoTocar={() =>
                  navigator.clipboard.writeText(link).then(
                    () => avisar({ texto: 'Link copiado.' }),
                    () => avisar({ texto: 'Não foi possível copiar. Selecione o link e copie.', tom: 'perigo' }),
                  )
                }
              />
              <Botao titulo="Abrir no WhatsApp" icone={MessageCircle} variante="secundario" largo aoTocar={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`)} />
            </>
          ) : (
            <Botao titulo="Enviar link" icone={Share2} largo aoTocar={() => void Share.share({ message: texto })} />
          )}
        </>
      ) : (
        <>
          <Campo rotulo="E-mail da pessoa" valor={email} aoMudar={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} maxLength={254} erro={erro} />
          <View>
            <Texto variante="rotulo">Funções</Texto>
            <EscolhaPapeis valor={papeis} aoMudar={setPapeis} ehDono={ehDono} />
          </View>
          <Botao titulo="Criar convite" largo carregando={executando} aoTocar={() => void criar()} />
        </>
      )}
    </Folha>
  );
}

function FichaPessoa({ pessoa, euMesmo, aoFechar }: { pessoa: Pessoa; euMesmo: boolean; aoFechar: () => void }) {
  const { academia, ehDono, pode } = useAcademia();
  const permissoes = usePermissoes(academia.id);
  const { executar, executando } = useAcao();
  const [papeis, setPapeis] = useState(pessoa.papeis.filter((p) => DA_EQUIPE.includes(p)));
  const [confirmar, setConfirmar] = useState(false);
  const alcanca = ehDono || !pessoa.papeis.some((p) => p === 'dono' || p === 'gestor');
  const mudou = papeis.length !== pessoa.papeis.filter((p) => DA_EQUIPE.includes(p)).length || papeis.some((p) => !pessoa.papeis.includes(p));
  const acesso = (ativo: boolean) => chamar('definir_acesso', { p_vinculo: pessoa.id, p_ativo: ativo });

  const cabiveis = (permissoes.data?.catalogo ?? []).filter(
    (c) =>
      permissoes.data!.padroes.some((d) => d.permissao === c.codigo && pessoa.papeis.includes(d.papel) && d.modo !== 'sempre') &&
      !permissoes.data!.padroes.some((d) => d.permissao === c.codigo && pessoa.papeis.includes(d.papel) && d.modo === 'sempre'),
  );
  const excecao = (p: Permissao) => {
    const e = pessoa.excecoes.find((x) => x.permissao === p);
    return e ? (e.permitido ? 'sim' : 'nao') : 'padrao';
  };

  return (
    <>
      <View>
        <Texto cor="textoSuave">{pessoa.conta.email}</Texto>
        <Texto cor="textoSuave">{listarPapeis(pessoa.papeis)}</Texto>
      </View>
      {!alcanca && <Texto>Só o dono pode alterar donos e gestores.</Texto>}
      {alcanca && pessoa.ativo && (
        <>
          <View>
            <Texto variante="destaque">Funções</Texto>
            <EscolhaPapeis valor={papeis} aoMudar={setPapeis} ehDono={ehDono} />
          </View>
          {mudou && (
            <Botao
              titulo="Salvar funções"
              largo
              desativado={papeis.length === 0}
              carregando={executando}
              aoTocar={() => void executar(() => chamar('definir_papeis', { p_vinculo: pessoa.id, p_papeis: papeis }), { sucesso: 'Funções atualizadas.' }).then((ok) => ok && aoFechar())}
            />
          )}
          {pode('permissoes.gerenciar') && !euMesmo && cabiveis.length > 0 && (
            <View style={{ gap: espaco.md }}>
              <View>
                <Texto variante="destaque">Exceções para esta pessoa</Texto>
                <Texto variante="legenda" cor="textoSuave">
                  Padrão segue o que foi definido para a função.
                </Texto>
              </View>
              {cabiveis.map((c) => (
                <View key={c.codigo} style={{ gap: espaco.xxs }}>
                  <Texto variante="rotulo">{c.titulo}</Texto>
                  <Segmentado
                    rotulo={c.titulo}
                    valor={excecao(c.codigo)}
                    opcoes={[
                      { valor: 'padrao', titulo: 'Padrão' },
                      { valor: 'sim', titulo: 'Liberado' },
                      { valor: 'nao', titulo: 'Bloqueado' },
                    ]}
                    aoMudar={(v) => void executar(() => chamar('definir_permissao_pessoa', { p_vinculo: pessoa.id, p_permissao: c.codigo, p_permitido: v === 'padrao' ? null : v === 'sim' }))}
                  />
                </View>
              ))}
            </View>
          )}
        </>
      )}
      {alcanca && !euMesmo && pessoa.ativo && <Botao titulo="Retirar acesso" variante="perigo" largo aoTocar={() => setConfirmar(true)} />}
      {alcanca && !pessoa.ativo && <Botao titulo="Devolver acesso" largo carregando={executando} aoTocar={() => void executar(() => acesso(true), { sucesso: 'Acesso devolvido.' }).then((ok) => ok && aoFechar())} />}
      <Confirmacao
        aberta={confirmar}
        titulo={`Retirar o acesso de ${pessoa.conta.nome}?`}
        texto="A pessoa deixa de entrar na academia agora mesmo. O histórico dela continua guardado."
        acao="Retirar acesso"
        aoFechar={() => setConfirmar(false)}
        aoConfirmar={() => {
          setConfirmar(false);
          void executar(() => acesso(false), { sucesso: 'Acesso retirado.', desfazer: () => acesso(true) }).then((ok) => ok && aoFechar());
        }}
      />
    </>
  );
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Equipe() {
  const router = useRouter();
  const { academia, pode, ehDono } = useAcademia();
  const celular = useFormato() === 'celular';
  const { data: eu } = useAcesso();
  const equipe = useEquipe(academia.id, pode('equipe.gerenciar'));
  const { executar } = useAcao();
  const [busca, setBusca] = useState('');
  const [convidar, setConvidar] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [cancelar, setCancelar] = useState<Convite | null>(null);

  if (!pode('equipe.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  const pessoa = equipe.data?.pessoas.find((p) => p.id === aberta);

  return (
    <Pagina titulo="Equipe" voltarPara={celular ? `/a/${academia.id}/ajustes` : undefined} acao={<Botao titulo="Convidar" icone={UserPlus} aoTocar={() => setConvidar(true)} />}>
      <Consulta consulta={equipe}>
        {({ pessoas, convites }) => {
          const achadas = pessoas.filter((p) => semAcento(`${p.conta.nome} ${p.conta.email}`).includes(semAcento(busca.trim())));
          return (
            <>
              {convites.length > 0 && (
                <Secao titulo="Convites enviados">
                  <Cartao semPreenchimento>
                    {convites.map((c, i) => (
                      <Item
                        key={c.id}
                        titulo={c.email}
                        detalhe={`${listarPapeis(c.papeis)}. Vale até ${new Date(c.expira_em).toLocaleDateString('pt-BR')}`}
                        fim={ehDono || !c.papeis.some((p) => p === 'dono' || p === 'gestor') ? <Botao titulo="Cancelar" variante="discreto" aoTocar={() => setCancelar(c)} /> : undefined}
                        ultimo={i === convites.length - 1}
                      />
                    ))}
                  </Cartao>
                </Secao>
              )}
              <Secao titulo="Pessoas">
                {pessoas.length > 5 && <Campo tipo="busca" rotulo="Buscar por nome ou e-mail" valor={busca} aoMudar={setBusca} />}
                <Cartao semPreenchimento>
                  {achadas.length === 0 && <Mensagem icone={Search} titulo="Ninguém encontrado" texto="Confira o nome ou o e-mail." />}
                  {achadas.map((p, i) => (
                    <Item
                      key={p.id}
                      titulo={p.conta.id === eu?.conta.id ? `${p.conta.nome} (você)` : p.conta.nome}
                      detalhe={listarPapeis(p.papeis)}
                      inicio={<Avatar nome={p.conta.nome} />}
                      fim={p.ativo ? undefined : <Selo titulo="Sem acesso" />}
                      aoTocar={() => {
                        setAberta(p.id);
                        setVisivel(true);
                      }}
                      ultimo={i === achadas.length - 1}
                    />
                  ))}
                </Cartao>
              </Secao>
            </>
          );
        }}
      </Consulta>
      <NovoConvite aberta={convidar} aoFechar={() => setConvidar(false)} />
      <Folha aberta={visivel && pessoa !== undefined} titulo={pessoa?.conta.nome ?? ''} aoFechar={() => setVisivel(false)}>
        {pessoa && <FichaPessoa key={pessoa.id} pessoa={pessoa} euMesmo={pessoa.conta.id === eu?.conta.id} aoFechar={() => setVisivel(false)} />}
      </Folha>
      <Confirmacao
        aberta={cancelar !== null}
        titulo="Cancelar convite?"
        texto="O link enviado deixa de funcionar. Você pode criar outro quando quiser."
        acao="Cancelar convite"
        aoFechar={() => setCancelar(null)}
        aoConfirmar={() => {
          const id = cancelar?.id;
          setCancelar(null);
          void executar(() => chamar('cancelar_convite', { p_convite: id }), { sucesso: 'Convite cancelado.' });
        }}
      />
    </Pagina>
  );
}
