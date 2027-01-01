import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import type { Acesso } from '@/dados/familia';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { emailValido } from '@/dados/validar';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Compartilhar, site } from './Compartilhar';

/** Conteúdo da folha: cria o link de acesso de um aluno ou responsável, ou retira o acesso. */
export function ConvidarPessoa({ pessoa, nome, acesso, email: inicial, aoFechar }: { pessoa: string; nome: string; acesso: Acesso; email?: string | null; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [email, setEmail] = useState(inicial ?? '');
  const [erro, setErro] = useState<string>();
  const [link, setLink] = useState<string | null>(null);
  const [retirar, setRetirar] = useState(false);
  const mail = email.trim().toLowerCase();

  if (link)
    return (
      <>
        <Texto cor="textoSuave">Envie este link para {mail}. Ele vale por 7 dias e só funciona com esse e-mail. Por segurança, não será mostrado de novo.</Texto>
        <Compartilhar link={link} texto={`${nome}, este é o seu acesso à ${academia.nome}. Entre com o e-mail ${mail}: ${link}`} />
      </>
    );
  if (acesso === 'ativo')
    return (
      <>
        <Texto>{nome} já entra no sistema com a própria conta.</Texto>
        <Botao titulo="Retirar acesso" variante="perigo" largo carregando={executando} aoTocar={() => setRetirar(true)} />
        <Confirmacao
          aberta={retirar}
          titulo={`Retirar o acesso de ${nome}?`}
          texto="A pessoa deixa de ver a academia agora. O cadastro continua guardado, e dá para convidar de novo."
          acao="Retirar acesso"
          aoFechar={() => setRetirar(false)}
          aoConfirmar={() => {
            setRetirar(false);
            void executar(() => chamar('retirar_acesso_pessoa', { p_pessoa: pessoa }), { sucesso: 'Acesso retirado.' }).then((ok) => ok && aoFechar());
          }}
        />
      </>
    );
  return (
    <>
      {acesso === 'convidado' && <Texto>Já existe um convite valendo. Ao criar outro, o anterior deixa de funcionar.</Texto>}
      <Campo rotulo={`E-mail de ${nome}`} valor={email} aoMudar={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} maxLength={254} erro={erro} />
      <Botao
        titulo="Criar link de acesso"
        largo
        carregando={executando}
        aoTocar={() => {
          if (!emailValido(email)) return setErro('Informe um e-mail válido.');
          setErro(undefined);
          void executar(async () => setLink(`${site()}/convite/${await chamar<string>('convidar_pessoa', { p_pessoa: pessoa, p_email: mail })}`), { aoErro: setErro });
        }}
      />
    </>
  );
}
