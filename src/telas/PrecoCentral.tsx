import { useState } from 'react';
import { View } from 'react-native';

import { lerDinheiro, mascaraDinheiro, reais } from '@/dados/financeiro';
import { conferirFaixas, faixaDe, nomeFaixa, pendencia, type AcademiaPreco, type LinhaFaixa, type Precos } from '@/dados/precos';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mostrarData, somarDias } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

/** Faixas, valores e período grátis. Vale para todas as academias sem valor combinado. */
export function TabelaPrecos({ precos, aoSalvar }: { precos: Precos; aoSalvar: () => void }) {
  const { executar, executando } = useAcao();
  const [linhas, setLinhas] = useState<LinhaFaixa[]>(precos.faixas.map((f) => ({ de: `${f.de}`, valor: f.valor })));
  const [dias, setDias] = useState(`${precos.dias_teste}`);
  const [erro, setErro] = useState<string>();
  const mudar = (i: number, l: Partial<LinhaFaixa>) => setLinhas(linhas.map((x, n) => (n === i ? { ...x, ...l } : x)));
  const salvar = async () => {
    const problema = conferirFaixas(linhas) ?? (dias === '' ? 'Informe os dias do período grátis.' : null);
    setErro(problema ?? undefined);
    if (problema) return;
    const ok = await executar(() => chamar('central_salvar_precos', { p_faixas: linhas.map((l, i) => ({ de: i === 0 ? 0 : Number(l.de), valor: l.valor })), p_dias_teste: Number(dias) }), { sucesso: 'Tabela salva.', aoErro: setErro });
    if (ok) aoSalvar();
  };
  return (
    <>
      <Texto cor="textoSuave">O preço novo vale na hora para todas as academias, menos as que têm valor combinado. Avise seus clientes antes de mudar.</Texto>
      {linhas.map((l, i) => (
        <View key={i} style={{ gap: espaco.xs }}>
          <View style={{ flexDirection: 'row', gap: espaco.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>{i === 0 ? <Campo rotulo="A partir de (alunos)" valor="0" aoMudar={() => {}} editable={false} /> : <Campo rotulo="A partir de (alunos)" aria-label={`Faixa ${i + 1}: a partir de quantos alunos`} valor={l.de} aoMudar={(v) => mudar(i, { de: v.replace(/\D/g, '') })} inputMode="numeric" maxLength={6} />}</View>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Por mês (R$)" aria-label={`Faixa ${i + 1}: valor por mês`} valor={mascaraDinheiro(`${l.valor}`)} aoMudar={(v) => mudar(i, { valor: lerDinheiro(mascaraDinheiro(v)) })} inputMode="numeric" placeholder="0,00" />
            </View>
          </View>
          {i > 0 && <Botao titulo={`Retirar faixa ${i + 1}`} variante="discreto" aoTocar={() => setLinhas(linhas.filter((_, n) => n !== i))} />}
        </View>
      ))}
      {linhas.length < 12 && <Botao titulo="Incluir faixa" variante="secundario" largo aoTocar={() => setLinhas([...linhas, { de: '', valor: linhas[linhas.length - 1].valor }])} />}
      <Campo rotulo="Dias grátis para academia nova" valor={dias} aoMudar={(v) => setDias(v.replace(/\D/g, ''))} inputMode="numeric" maxLength={3} ajuda="Quem já está no período grátis mantém a data dele." />
      <Erro texto={erro} />
      <Botao titulo="Salvar tabela" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

type Modo = 'tabela' | 'combinado' | 'isenta';

/** Período grátis e preço de uma academia. */
export function PrecoDaAcademia({ a, precos, aoFechar }: { a: AcademiaPreco; precos: Precos; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [modo, setModo] = useState<Modo>(!a.combinado ? 'tabela' : a.combinado.valor === 0 ? 'isenta' : 'combinado');
  const [teste, setTeste] = useState(mostrarData(a.teste_ate));
  const [valor, setValor] = useState(a.combinado?.valor ?? 0);
  const [ate, setAte] = useState(a.combinado?.ate ? mostrarData(a.combinado.ate) : '');
  const [motivo, setMotivo] = useState(a.combinado?.motivo ?? '');
  const [erro, setErro] = useState<string>();
  const tabela = precos.faixas[faixaDe(precos.faixas, a.em_teste ? a.alunos : a.base)].valor;
  const salvar = async () => {
    const fimTeste = lerData(teste);
    const prazo = ate ? lerData(ate) : null;
    if (!fimTeste) return setErro('Data do período grátis: use dia/mês/ano.');
    if (modo === 'combinado' && valor === 0) return setErro('Informe o valor combinado.');
    if (modo !== 'tabela' && ate && !prazo) return setErro('Prazo: use dia/mês/ano.');
    setErro(undefined);
    const ok = await executar(
      () => chamar('central_salvar_assinatura', { p_academia: a.id, p_teste_ate: fimTeste, ...(modo === 'tabela' ? {} : { p_combinado: modo === 'isenta' ? 0 : valor, p_ate: prazo, p_motivo: motivo }) }),
      { sucesso: 'Preço salvo.', aoErro: setErro },
    );
    if (ok) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Grátis até" valor={teste} aoMudar={(v) => setTeste(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      {a.em_teste && <Botao titulo="Encerrar o período grátis agora" variante="discreto" aoTocar={() => setTeste(mostrarData(somarDias(hojeIso(), -1)))} />}
      <Segmentado rotulo="Preço" opcoes={[{ valor: 'tabela', titulo: 'Da tabela' }, { valor: 'combinado', titulo: 'Combinado' }, { valor: 'isenta', titulo: 'Isenta' }]} valor={modo} aoMudar={(v) => setModo(v as Modo)} />
      {modo === 'tabela' && <Texto cor="textoSuave">{`Hoje, ${reais(tabela)} por mês. Muda sozinho com a quantidade de alunos.`}</Texto>}
      {modo === 'combinado' && (
        <>
          <Campo rotulo="Valor por mês (R$)" valor={mascaraDinheiro(`${valor}`)} aoMudar={(v) => setValor(lerDinheiro(mascaraDinheiro(v)))} inputMode="numeric" placeholder="0,00" />
          <Botao
            titulo="Usar plano anual"
            variante="secundario"
            aoTocar={() => {
              setErro(undefined);
              setValor(Math.round((tabela * 10) / 12));
              setAte(mostrarData(somarDias(hojeIso(), 365)));
              setMotivo('Plano anual, com 2 meses de desconto');
            }}
          />
          <Texto variante="legenda" cor="textoSuave">{`Plano anual: paga 10 meses e usa 12. São ${reais(tabela * 10)} de uma vez, que aqui contam como ${reais(Math.round((tabela * 10) / 12))} por mês.`}</Texto>
        </>
      )}
      {modo !== 'tabela' && (
        <>
          <Campo rotulo="Vale até (opcional)" valor={ate} aoMudar={(v) => setAte(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" ajuda="Depois, volta ao preço da tabela." />
          <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} maxLength={120} ajuda="Só você vê." />
        </>
      )}
      <Erro texto={erro} />
      <Botao titulo="Salvar preço" largo carregando={executando} aoTocar={() => void salvar()} />
      <Botao titulo="Voltar" variante="discreto" largo aoTocar={aoFechar} />
    </>
  );
}

/** Aviso e botão para anotar que a cobrança de fora já está certa. */
export function CobrancaPendente({ a }: { a: AcademiaPreco }) {
  const { executar, executando } = useAcao();
  const falta = pendencia(a);
  if (!falta) return null;
  return (
    <View style={{ gap: espaco.sm }}>
      <Texto>{`${falta}, no seu Asaas.`}</Texto>
      <Botao titulo={a.valor === 0 ? 'Já encerrei a cobrança' : `Já cobro ${reais(a.valor)}`} largo carregando={executando} aoTocar={() => void executar(() => chamar('central_conferir_cobranca', { p_academia: a.id, p_valor: a.valor }), { sucesso: 'Anotado.' })} />
    </View>
  );
}

export const faixaAtual = (p: Precos, a: AcademiaPreco) => nomeFaixa(p.faixas, faixaDe(p.faixas, a.em_teste ? a.alunos : a.base));
