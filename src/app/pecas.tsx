import { Plus, Trash2 } from '@/ui/icones';
import { useState } from 'react';
import { View } from 'react-native';

import { alunos } from '@/galeria/demonstracao';
import { Pagina, Secao } from '@/galeria/Pagina';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Confirmacao, Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const emailValido = (e: string) => /^\S+@\S+\.\S+$/.test(e);

export default function Pecas() {
  const avisar = useAviso();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [lembrete, setLembrete] = useState(true);
  const [filtros, setFiltros] = useState<string[]>(['Ativos']);
  const [folha, setFolha] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [lista, setLista] = useState(alunos.slice(0, 3));

  const salvar = () => {
    setTentou(true);
    if (!emailValido(email) || senha.length < 8) return;
    setSalvando(true);
    setTimeout(() => {
      setSalvando(false);
      avisar({ texto: 'Tudo certo. Este é o aviso de sucesso.' });
    }, 900);
  };

  return (
    <Pagina titulo="Peças" texto="Tudo aqui funciona. Toque, digite e navegue pelo teclado para sentir as respostas.">
      <Secao titulo="Botões">
        <Cartao>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
            <Botao titulo="Abrir folha" icone={Plus} aoTocar={() => setFolha(true)} />
            <Botao titulo="Mostrar aviso" variante="secundario" aoTocar={() => avisar({ texto: 'Alteração salva.' })} />
            <Botao titulo="Mostrar falha" variante="discreto" aoTocar={() => avisar({ texto: 'Não foi possível salvar. Tente de novo.', tom: 'perigo' })} />
            <Botao titulo="Remover da lista" variante="perigo" icone={Trash2} desativado={lista.length === 0} aoTocar={() => setConfirmar(true)} />
          </View>
        </Cartao>
      </Secao>

      <Secao titulo="Formulário" texto="Toque em Salvar com os campos vazios para ver os erros.">
        <Cartao>
          <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} placeholder="nome@exemplo.com" inputMode="email" autoCapitalize="none" autoComplete="email" erro={tentou && !emailValido(email) ? 'Informe um e-mail válido.' : undefined} />
          <Campo rotulo="Senha" tipo="senha" valor={senha} aoMudar={setSenha} autoComplete="new-password" ajuda="Pelo menos 8 caracteres." erro={tentou && senha.length < 8 ? 'A senha precisa ter pelo menos 8 caracteres.' : undefined} />
          <Interruptor titulo="Lembrar de treinar" descricao="Um aviso duas horas antes da aula" ligado={lembrete} aoMudar={setLembrete} />
          <Botao titulo="Salvar" largo carregando={salvando} aoTocar={salvar} />
        </Cartao>
      </Secao>

      <Secao titulo="Filtros e situações">
        <Cartao>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {['Ativos', 'Trancados', 'Aptos a graduar', 'Em atraso'].map((f) => (
              <Filtro key={f} titulo={f} ativo={filtros.includes(f)} aoMudar={(v) => setFiltros(v ? [...filtros, f] : filtros.filter((x) => x !== f))} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            <Selo titulo="Em dia" tom="sucesso" />
            <Selo titulo="Vence hoje" tom="alerta" />
            <Selo titulo="Em atraso" tom="perigo" />
            <Selo titulo="Em análise" tom="info" />
            <Selo titulo="Trancado" />
          </View>
        </Cartao>
      </Secao>

      <Secao titulo="Lista">
        <Cartao semPreenchimento>
          {lista.length === 0 ? (
            <View style={{ padding: espaco.lg, gap: espaco.sm }}>
              <Texto cor="textoSuave">A lista ficou vazia.</Texto>
              <Botao titulo="Restaurar" variante="secundario" aoTocar={() => setLista(alunos.slice(0, 3))} />
            </View>
          ) : (
            lista.map((a, i) => <Item key={a.id} titulo={a.nome} detalhe={a.frequencia} inicio={<Avatar nome={a.nome} corFaixa={a.faixa.cor} />} fim={<Selo titulo="Em dia" tom="sucesso" />} ultimo={i === lista.length - 1} />)
          )}
        </Cartao>
      </Secao>

      <Folha aberta={folha} titulo="Folha" aoFechar={() => setFolha(false)}>
        <Texto cor="textoSuave">No celular ela sobe de baixo. No computador abre no centro. Fecha tocando fora, no X ou com a tecla Esc.</Texto>
        <Botao titulo="Entendi" largo aoTocar={() => setFolha(false)} />
      </Folha>
      <Confirmacao
        aberta={confirmar}
        titulo={`Remover ${lista[lista.length - 1]?.nome.split(' ')[0] ?? ''}?`}
        texto="A pessoa sai desta lista de demonstração. Você poderá desfazer logo em seguida."
        acao="Remover"
        aoFechar={() => setConfirmar(false)}
        aoConfirmar={() => {
          const antes = lista;
          setLista(lista.slice(0, -1));
          setConfirmar(false);
          avisar({ texto: `${antes[antes.length - 1].nome} saiu da lista.`, desfazer: () => setLista(antes) });
        }}
      />
    </Pagina>
  );
}
