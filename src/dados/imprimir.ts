import * as Print from 'expo-print';
import { Platform } from 'react-native';

/** Abre a impressão do aparelho, que também salva em PDF. Na web usa um quadro à parte, para não imprimir o app. */
export async function imprimir(html: string): Promise<void> {
  if (Platform.OS !== 'web') return void (await Print.printAsync({ html }));
  document.getElementById('impressao')?.remove();
  const quadro = document.createElement('iframe');
  quadro.id = 'impressao';
  quadro.title = 'Impressão';
  quadro.setAttribute('aria-hidden', 'true');
  quadro.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  await new Promise<void>((pronto) => {
    quadro.onload = () => pronto();
    quadro.srcdoc = html;
    document.body.append(quadro);
  });
  quadro.contentWindow?.focus();
  quadro.contentWindow?.print();
}
