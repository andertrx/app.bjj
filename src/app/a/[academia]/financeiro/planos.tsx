import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { descreverDesconto, lerDinheiro, lerPorcento, mascaraDinheiro, mostrarPorcento, nomePeriodo, reais, usePlanos, type Desconto, type Plano } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Plus } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

function EditarPlano({ p, aoFechar }: { p: Plano | null; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState(p?.nome ?? '');
  const [valor, setValor] = useState(p ? mascaraDinheiro(`${p.valor}`) : '');
  const [meses, setMeses] = useState(`${p?.meses ?? 1}`);
  const [limite, setLimite] = useState(p?.limite_semana ? `${p.limite_semana}` : '');
  const [ativo, setAtivo] = useState(p?.ativo ?? true);
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    const centavos = lerDinheiro(valor);
    const n = limite ? Number(limite) : null;
    if (nome.trim().length < 2) return setErro('Dê um nome ao plano.');
    if (centavos < 100) return setErro('Informe um valor a partir de R$ 1,00.');
    if (n !== null && (n < 1 || n > 14)) return setErro('O limite vai de 1 a 14 treinos por semana.');
    setErro(undefined);
    if (await executar(() => chamar('salvar_plano', { p_academia: academia.id, p_plano: p?.id ?? null, p: { nome, valor: centavos, meses: Number(meses), limite_semana: n, ativo } }), { sucesso: 'Plano salvo.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Nome do plano" valor={nome} aoMudar={setNome} maxLength={60} placeholder="Ex.: Mensal livre" />
      <Campo rotulo="Valor (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" placeholder="0,00" />
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo">Cobrado a cada</Texto>
        <Segmentado
          rotulo="Cobrado a cada"
          opcoes={[
            { valor: '1', titulo: 'Mês' },
            { valor: '3', titulo: '3 meses' },
            { valor: '6', titulo: '6 meses' },
            { valor: '12', titulo: 'Ano' },
          ]}
          valor={meses}
          aoMudar={setMeses}
        />
      </View>
      <Campo rotulo="Treinos por semana (opcional)" valor={limite} aoMudar={(v) => setLimite(v.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" ajuda="Vazio: treino livre. O limite vale no check-in de quem tem este plano." />
      {p && <Interruptor titulo="Plano à venda" descricao="Desligado, ninguém novo entra. Quem já tem continua" ligado={ativo} aoMudar={setAtivo} />}
      {p && p.alunos > 0 && <Texto cor="textoSuave">O novo valor vale só para novos contratos. Quem já tem o plano continua pagando o combinado, até você mudar na ficha. O limite de treinos muda para todos.</Texto>}
      <Erro texto={erro} />
      <Botao titulo="Salvar plano" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function EditarDesconto({ d, aoFechar }: { d: Desconto | null; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState(d?.nome ?? '');
  const [tipo, setTipo] = useState<Desconto['tipo']>(d?.tipo ?? 'percentual');
  const [valor, setValor] = useState(d ? (d.tipo === 'percentual' ? mostrarPorcento(d.valor / 100) : mascaraDinheiro(`${d.valor}`)) : '');
  const [familia, setFamilia] = useState(d?.regra === 'familia');
  const [ativo, setAtivo] = useState(d?.ativo ?? true);
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    const pct = lerPorcento(valor);
    const n = tipo === 'percentual' ? Math.round((pct ?? 0) * 100) : lerDinheiro(valor);
    if (nome.trim().length < 2) return setErro('Dê um nome ao desconto.');
    if (n < 1 || (tipo === 'percentual' && n > 10000)) return setErro(tipo === 'percentual' ? 'Informe de 0,01 a 100.' : 'Informe o valor do desconto.');
    setErro(undefined);
    if (await executar(() => chamar('salvar_desconto', { p_academia: academia.id, p_desconto: d?.id ?? null, p: { nome, tipo, valor: n, regra: familia ? 'familia' : 'manual', ativo } }), { sucesso: 'Desconto salvo.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Nome do desconto" valor={nome} aoMudar={setNome} maxLength={60} placeholder="Ex.: Bolsa atleta" />
      <Segmentado
        rotulo="Tipo de desconto"
        opcoes={[
          { valor: 'percentual', titulo: 'Porcentagem' },
          { valor: 'valor', titulo: 'Valor fixo' },
        ]}
        valor={tipo}
        aoMudar={(t) => {
          setTipo(t);
          setValor('');
        }}
      />
      <Campo rotulo={tipo === 'percentual' ? 'Desconto (%)' : 'Desconto (R$)'} valor={valor} aoMudar={(v) => setValor(tipo === 'percentual' ? v.replace(/[^\d,.]/g, '') : mascaraDinheiro(v))} inputMode="decimal" ajuda={tipo === 'percentual' ? 'Com 100%, a cobrança não é gerada.' : undefined} />
      <Interruptor titulo="Aplicar sozinho a irmãos e parentes" descricao="Vale a partir do segundo aluno pago pela mesma pessoa. O de maior valor paga inteiro" ligado={familia} aoMudar={setFamilia} />
      {d && <Interruptor titulo="Desconto disponível" descricao={familia ? 'Desligado, deixa de valer nas próximas cobranças' : 'Desligado, não entra em novos contratos. Quem já tem continua'} ligado={ativo} aoMudar={setAtivo} />}
      {d && <Texto cor="textoSuave">A mudança vale nas próximas cobranças, não nas que já foram geradas.</Texto>}
      <Erro texto={erro} />
      <Botao titulo="Salvar desconto" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

export default function Planos() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const voltar = `/a/${academia.id}/financeiro`;
  const consulta = usePlanos(academia.id);
  const [folha, setFolha] = useState<{ tipo: 'plano'; p: Plano | null } | { tipo: 'desconto'; d: Desconto | null } | null>(null);
  const edita = pode('financeiro.planos');
  const fechar = () => setFolha(null);
  if (!edita && !pode('financeiro.contratos') && !pode('cobrancas.ver')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina titulo="Planos e descontos" voltarPara={voltar}>
      <Consulta consulta={consulta} linhas={4}>
        {({ planos, descontos }) => (
          <>
            <Secao titulo="Planos">
              <Cartao semPreenchimento>
                {planos.length === 0 && (
                  <View style={{ padding: espaco.md }}>
                    <Texto cor="textoSuave">Nenhum plano ainda. Crie o primeiro e aplique na ficha de cada aluno.</Texto>
                  </View>
                )}
                {planos.map((p, i) => (
                  <Item
                    key={p.id}
                    titulo={p.nome}
                    detalhe={`${reais(p.valor)} ${nomePeriodo[p.meses]}. ${p.limite_semana ? `${p.limite_semana}x por semana` : 'Treino livre'}. ${p.alunos === 1 ? '1 aluno' : `${p.alunos} alunos`}`}
                    fim={p.ativo ? undefined : <Selo titulo="Fora de venda" />}
                    aoTocar={edita ? () => setFolha({ tipo: 'plano', p }) : undefined}
                    ultimo={i === planos.length - 1}
                  />
                ))}
              </Cartao>
              {edita && <Botao titulo="Novo plano" icone={Plus} variante="secundario" aoTocar={() => setFolha({ tipo: 'plano', p: null })} />}
            </Secao>
            <Secao titulo="Descontos">
              <Cartao semPreenchimento>
                {descontos.length === 0 && (
                  <View style={{ padding: espaco.md }}>
                    <Texto cor="textoSuave">Nenhum desconto. Use para bolsas, convênios e irmãos.</Texto>
                  </View>
                )}
                {descontos.map((d, i) => (
                  <Item key={d.id} titulo={d.nome} detalhe={`${descreverDesconto(d)}. ${d.regra === 'familia' ? 'Aplicado sozinho a partir do segundo aluno pago pela mesma pessoa' : 'Aplicado na ficha do aluno'}`} fim={d.ativo ? undefined : <Selo titulo="Desligado" />} aoTocar={edita ? () => setFolha({ tipo: 'desconto', d }) : undefined} ultimo={i === descontos.length - 1} />
                ))}
              </Cartao>
              {edita && <Botao titulo="Novo desconto" icone={Plus} variante="secundario" aoTocar={() => setFolha({ tipo: 'desconto', d: null })} />}
            </Secao>
          </>
        )}
      </Consulta>
      {edita && <Botao titulo="Multa, juros, bloqueio e Pix" variante="discreto" aoTocar={() => router.push(`/a/${academia.id}/ajustes/cobranca` as Href)} />}
      <Folha aberta={folha !== null} titulo={folha?.tipo === 'plano' ? (folha.p ? 'Editar plano' : 'Novo plano') : folha?.d ? 'Editar desconto' : 'Novo desconto'} aoFechar={fechar}>
        {folha?.tipo === 'plano' && <EditarPlano p={folha.p} aoFechar={fechar} />}
        {folha?.tipo === 'desconto' && <EditarDesconto d={folha.d} aoFechar={fechar} />}
      </Folha>
    </Pagina>
  );
}
