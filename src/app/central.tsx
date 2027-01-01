import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import type { Situacao } from '@/dados/acesso';
import { desde, filtrar, useClientes, useResumoCentral, type FiltroCentral } from '@/dados/central';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { formatarCnpj, mascaraTelefone } from '@/dados/validar';
import { Porta } from '@/telas/Porta';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo, type Tom } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Building2, Mail, MessageCircle } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const selo: Record<Situacao, [string, Tom]> = { ativa: ['Ativa', 'sucesso'], suspensa: ['Suspensa', 'alerta'], encerrada: ['Encerrada', 'neutro'] };
const filtros: [FiltroCentral, string][] = [['ativa', 'Ativas'], ['parada', 'Sem uso há 30 dias'], ['suspensa', 'Suspensas'], ['encerrada', 'Encerradas']];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Nome à esquerda, valor à direita. */
function Linhas({ itens }: { itens: [string, string][] }) {
  const { cores } = useTema();
  return (
    <View>
      {itens.map(([nome, valor], i) => (
        <View key={nome} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espaco.md, paddingVertical: espaco.xs, borderTopWidth: i === 0 ? 0 : 1, borderColor: cores.borda }}>
          <Texto cor="textoSuave">{nome}</Texto>
          <Texto variante="destaque" style={{ marginLeft: 'auto' }}>{valor}</Texto>
        </View>
      ))}
    </View>
  );
}

function Central() {
  const clientes = useClientes();
  const resumo = useResumoCentral();
  const { executar, executando } = useAcao();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroCentral | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const aberta = clientes.data?.find((a) => a.id === id);
  const mudar = (suspender: boolean) => chamar('central_mudar_situacao', { p_academia: id, p_suspender: suspender });

  return (
    <Pagina titulo="Central" texto="Seus clientes e quanto eles usam o sistema. Nomes, saúde e pagamentos dos alunos ficam só com cada academia." voltarPara="/">
      <Secao titulo="Uso do sistema" texto="Só academias ativas. As de demonstração ficam de fora.">
        <Cartao>
          <Consulta consulta={resumo} linhas={2}>
            {(r) => (
              <Linhas
                itens={[
                  ['Academias clientes', `${r.academias}`],
                  ['Novas nos últimos 30 dias', `${r.novas}`],
                  ['Pessoas com acesso', `${r.pessoas}`],
                  ['Entraram nos últimos 30 dias', `${r.ativas}`],
                  ['Entraram hoje', `${r.hoje}`],
                  ['Alunos ativos', `${r.alunos}`],
                ]}
              />
            )}
          </Consulta>
        </Cartao>
      </Secao>
      <Secao titulo="Clientes">
        <Consulta consulta={clientes}>
          {(lista) => {
            const achadas = filtrar(lista, busca, filtro);
            return (
              <>
                <Campo tipo="busca" rotulo="Buscar por academia, cidade ou dono" valor={busca} aoMudar={setBusca} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {filtros.map(([f, titulo]) => (
                    <Filtro key={f} titulo={titulo} quantidade={filtrar(lista, '', f).length} ativo={filtro === f} aoMudar={(v) => setFiltro(v ? f : null)} />
                  ))}
                </View>
                <Texto variante="rotulo" cor="textoSuave" role="status">
                  {plural(achadas.length, 'academia', 'academias')}
                </Texto>
                <Cartao semPreenchimento>
                  {achadas.length === 0 && <Mensagem icone={Building2} titulo="Nenhuma academia aqui" texto={lista.length === 0 ? 'Quando alguém criar uma academia, ela aparece nesta lista.' : 'Mude a busca ou o filtro.'} />}
                  {achadas.map((a, i) => (
                    <Item
                      key={a.id}
                      titulo={a.nome}
                      detalhe={`${a.donos[0]?.nome ?? 'Sem dono'}, ${a.cidade}. ${plural(a.alunos, 'aluno ativo', 'alunos ativos')}. Último acesso: ${desde(a.ultimo_acesso)}`}
                      fim={a.demonstracao ? <Selo titulo="Demonstração" tom="info" /> : <Selo titulo={selo[a.situacao][0]} tom={selo[a.situacao][1]} />}
                      aoTocar={() => {
                        setId(a.id);
                        setVisivel(true);
                      }}
                      ultimo={i === achadas.length - 1}
                    />
                  ))}
                </Cartao>
              </>
            );
          }}
        </Consulta>
      </Secao>
      <Folha aberta={visivel} titulo={aberta?.nome ?? ''} aoFechar={() => setVisivel(false)}>
        {aberta && (
          <>
            <View style={{ flexDirection: 'row', gap: espaco.xs }}>
              <Selo titulo={selo[aberta.situacao][0]} tom={selo[aberta.situacao][1]} />
              {aberta.demonstracao && <Selo titulo="Demonstração" tom="info" />}
            </View>
            <Linhas
              itens={[
                ...aberta.donos.flatMap((d): [string, string][] => [[aberta.donos.length > 1 ? `Dono: ${d.nome}` : 'Dono', aberta.donos.length > 1 ? d.email : d.nome], ...(aberta.donos.length > 1 ? [] : [['E-mail', d.email] as [string, string]])]),
                ['Telefone', aberta.telefone ? mascaraTelefone(aberta.telefone) : 'Não informado'],
                ['CNPJ', aberta.cnpj ? formatarCnpj(aberta.cnpj) : 'Não informado'],
                ['Cidade', aberta.cidade],
                ['Cliente desde', new Date(aberta.criado_em).toLocaleDateString('pt-BR')],
                ['Pessoas com acesso', `${aberta.pessoas}`],
                ['Entraram nos últimos 30 dias', `${aberta.ativas}`],
                ['Último acesso', desde(aberta.ultimo_acesso)],
                ['Alunos ativos', `${aberta.alunos}`],
                ['Equipe', `${aberta.equipe}`],
                ['Unidades', `${aberta.unidades}`],
              ]}
            />
            {aberta.telefone && <Botao titulo="Chamar no WhatsApp" icone={MessageCircle} variante="secundario" largo aoTocar={() => void Linking.openURL(`https://wa.me/55${aberta.telefone}`)} />}
            {aberta.donos[0] && <Botao titulo="Enviar e-mail" icone={Mail} variante="secundario" largo aoTocar={() => void Linking.openURL(`mailto:${aberta.donos.map((d) => d.email).join(',')}`)} />}
            {aberta.situacao === 'ativa' && <Botao titulo="Suspender academia" variante="perigo" largo aoTocar={() => setConfirmar(true)} />}
            {aberta.situacao === 'suspensa' && <Botao titulo="Reativar academia" largo carregando={executando} aoTocar={() => void executar(() => mudar(false), { sucesso: 'Academia reativada.' }).then((ok) => ok && setVisivel(false))} />}
          </>
        )}
        <Confirmacao
          aberta={confirmar}
          titulo={`Suspender ${aberta?.nome ?? ''}?`}
          texto="Toda a equipe perde o acesso agora. Nada é apagado, e você pode reativar quando quiser."
          acao="Suspender"
          aoFechar={() => setConfirmar(false)}
          aoConfirmar={() => {
            setConfirmar(false);
            void executar(() => mudar(true), { sucesso: 'Academia suspensa.', desfazer: () => mudar(false) }).then((ok) => ok && setVisivel(false));
          }}
        />
      </Folha>
    </Pagina>
  );
}

export default function TelaCentral() {
  return <Porta>{(acesso) => (acesso.admin ? <Central /> : <Redirect href="/" />)}</Porta>;
}
