import { Redirect } from 'expo-router';

/** No site, o "/" é a página de venda (pasta site/). No celular e no desenvolvimento, cai direto no app. */
export default function Raiz() {
  return <Redirect href="/inicio" />;
}
