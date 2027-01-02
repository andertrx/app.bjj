import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { useMensagensCobranca, type MensagensCobranca } from '@/dados/atrasados';
import { lerPorcento, mostrarPorcento, useRegrasCobranca, type RegrasCobranca } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

const dias = (v: string) => v.replace(/\D/g, '').slice(0, 2);

function Formulario({ inicial }: { inicial: RegrasCobranca }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [multa, setMulta] = useState(mostrarPorcento(inicial.multa_pct));
  const [juros, setJuros] = useState(mostrarPorcento(inicial.juros_mes_pct));
  const [carencia, setCarencia] = useState(`${inicial.carencia_dias}`);
  const [antes, setAntes] = useState(`${inicial.gerar_antes_dias}`);
  const [bloqueia, setBloqueia] = useState(inicial.bloqueia);
  const [bloqueio, setBloqueio] = useState(`${inicial.bloqueio_dias}`);
  const [junta, setJunta] = useState(inicial.junta_familia);
  const [chave, setChave] = useState(inicial.pix_chave ?? '');
  const [nome, setNome] = useState(inicial.pix_nome ?? '');
  const [erro, setErro] = useState<string>();
  const salvar = () => {
    const m = lerPorcento(multa);
    const j = lerPorcento(juros);
    const dentro = (v: string, de: number, ate: number) => v !== '' && Number(v) >= de && Number(v) <= ate;
    if (m === null || m > 2) return setErro('A multa vai de 0 a 2%.');
    if (j === null || j > 1) return setErro('Os juros vão de 0 a 1% ao mês.');
    if (!dentro(carencia, 0, 30)) return setErro('A carência vai de 0 a 30 dias.');
    if (!dentro(antes, 1, 28)) return setErro('A cobrança sai de 1 a 28 dias antes.');
    if (bloqueia && !dentro(bloqueio, 1, 90)) return setErro('O bloqueio vai de 1 a 90 dias de atraso.');
    if (chave.trim() && chave.trim().length < 5) return setErro('Confira a chave Pix.');
    setErro(undefined);
    void executar(
      () => chamar('salvar_regras_cobranca', { p_academia: academia.id, p: { multa_pct: m, juros_mes_pct: j, carencia_dias: Number(carencia), gerar_antes_dias: Number(antes), bloqueia, bloqueio_dias: Number(bloqueio) || inicial.bloqueio_dias, junta_familia: junta, pix_chave: chave, pix_nome: nome } }),
      { sucesso: 'Regras salvas.', aoErro: setErro },
    );
  };
  return (
    <>
      <Secao titulo="Pix da academia" texto="Aparece para quem paga, junto do botão de enviar comprovante.">
        <Campo rotulo="Chave Pix" valor={chave} aoMudar={setChave} maxLength={140} autoCapitalize="none" autoCorrect={false} />
        <Campo rotulo="Nome de quem recebe" valor={nome} aoMudar={setNome} maxLength={120} ajuda="Ajuda a pessoa a conferir antes de pagar." />
      </Secao>
      <Secao titulo="Geração das mensalidades">
        <Campo rotulo="Gerar quantos dias antes do vencimento" valor={antes} aoMudar={(v) => setAntes(dias(v))} inputMode="numeric" />
        <Cartao>
          <Interruptor titulo="Juntar em uma cobrança só" descricao="Quando a mesma pessoa paga mais de um aluno com vencimento no mesmo dia" ligado={junta} aoMudar={setJunta} />
        </Cartao>
      </Secao>
      <Secao titulo="Atraso" texto="Multa e juros só podem ser cobrados se estiverem no contrato da academia com o aluno.">
        <Campo rotulo="Multa (%)" valor={multa} aoMudar={setMulta} inputMode="decimal" ajuda="Uma vez só. Até 2%." />
        <Campo rotulo="Juros ao mês (%)" valor={juros} aoMudar={setJuros} inputMode="decimal" ajuda="Contados por dia. Até 1% ao mês." />
        <Campo rotulo="Carência (dias)" valor={carencia} aoMudar={(v) => setCarencia(dias(v))} inputMode="numeric" ajuda="Nesse prazo não há multa nem juros. Depois dele, contam desde o vencimento." />
        <Cartao>
          <Interruptor titulo="Bloquear check-in por atraso" descricao="O aluno vê só “fale com a recepção”. O professor ainda pode incluir na chamada" ligado={bloqueia} aoMudar={setBloqueia} />
          {bloqueia && <Campo rotulo="Bloquear depois de quantos dias de atraso" valor={bloqueio} aoMudar={(v) => setBloqueio(dias(v))} inputMode="numeric" />}
        </Cartao>
      </Secao>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar regras" largo carregando={executando} aoTocar={salvar} />
    </>
  );
}

function Mensagens({ inicial }: { inicial: MensagensCobranca }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [m, setM] = useState(inicial);
  const [erro, setErro] = useState<string>();
  const salvar = () => {
    setErro(undefined);
    void executar(() => chamar('salvar_mensagens_cobranca', { p_academia: academia.id, p: m }), { sucesso: 'Mensagens salvas.', aoErro: setErro });
  };
  return (
    <Secao titulo="Mensagens para atrasados" texto="Dá para mudar antes de cada envio. Use {nome}, {academia}, {valor}, {vencimento} e, na promessa, {combinado}. A chave Pix entra sozinha no fim. Vazio, volta o texto original.">
      <Campo rotulo="Cobrança atrasada" valor={m.cobranca} aoMudar={(cobranca) => setM({ ...m, cobranca })} maxLength={600} multiline linhas={6} />
      <Campo rotulo="Promessa que venceu" valor={m.cobranca_promessa} aoMudar={(cobranca_promessa) => setM({ ...m, cobranca_promessa })} maxLength={600} multiline linhas={6} />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar mensagens" variante="secundario" largo carregando={executando} aoTocar={salvar} />
    </Secao>
  );
}

export default function AjustesCobranca() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const regras = useRegrasCobranca(academia.id);
  const mensagens = useMensagensCobranca(academia.id, pode('financeiro.planos'));
  const voltar = `/a/${academia.id}/ajustes`;
  if (!pode('financeiro.planos')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Cobrança" voltarPara={voltar}>
      <Consulta consulta={regras}>{(r) => <Formulario inicial={r} />}</Consulta>
      <Consulta consulta={mensagens} linhas={2}>{(m) => <Mensagens key={JSON.stringify(m)} inicial={m} />}</Consulta>
    </Pagina>
  );
}
