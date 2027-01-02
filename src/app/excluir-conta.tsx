import { useRouter } from 'expo-router';
import { Linking } from 'react-native';

import { identidade } from '@/dados/identidade';
import { TextoLegal } from '@/telas/TextoLegal';
import { Botao } from '@/ui/Botao';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

const assunto = encodeURIComponent('Excluir minha conta');

/** Aberta a qualquer pessoa, com ou sem o app instalado. É o endereço que as lojas pedem. */
export default function ExcluirConta() {
  const router = useRouter();
  const { app, empresa, email } = identidade;
  return (
    <Pagina titulo="Excluir conta e dados" texto={app ? `Como apagar sua conta no ${app}${empresa ? `, de ${empresa}` : ''}.` : 'Como apagar sua conta e seus dados.'} voltarPara="/inicio">
      <Secao titulo="Pelo app ou por este site">
        <TextoLegal texto={'- Entre na sua conta.\n- Abra Minha conta e toque em Excluir minha conta.\n- Digite EXCLUIR para confirmar. A exclusão acontece na hora.'} />
        <Botao titulo="Entrar para excluir" aoTocar={() => router.push('/conta')} />
      </Secao>
      <Secao titulo="Sem acesso à conta">
        {email ? (
          <>
            <Texto>Escreva do mesmo e-mail da conta para {email}. Respondemos em até 15 dias.</Texto>
            <Botao titulo="Escrever o pedido" variante="secundario" aoTocar={() => void Linking.openURL(`mailto:${email}?subject=${assunto}`)} />
          </>
        ) : (
          <Texto>O e-mail para pedidos ainda será informado aqui. Enquanto isso, recupere a senha em Entrar, Esqueci minha senha.</Texto>
        )}
      </Secao>
      <Secao titulo="O que é apagado">
        <TextoLegal texto={'- Seu nome, e-mail, senha e aceites.\n- Seu acesso a todas as academias.\n- Seus avisos, suas escolhas de notificação e os celulares ligados à conta.'} />
      </Secao>
      <Secao titulo="O que continua">
        <TextoLegal
          texto={
            '- A ficha de aluno fica com a academia. Para apagar também, abra a ficha e toque em Pedir exclusão antes de excluir a conta. Documentos, saúde, contato e foto são apagados.\n- Pagamentos e recibos ficam pelo prazo que a lei exige.\n- As cópias de segurança são trocadas por novas em até 30 dias.'
          }
        />
      </Secao>
    </Pagina>
  );
}
