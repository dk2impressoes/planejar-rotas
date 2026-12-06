// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Ponte com o app Android "Rotas DK²". Lá, o app roda dentro do próprio programa (sem navegador) e algumas coisas
// que o navegador faz sozinho (compartilhar, salvar arquivo, imprimir) passam pelo Android. Fora do app, nada muda.
const ponte = typeof window === 'object' ? window.RotasDK2 : undefined;
export const noAppAndroid = () => !!ponte;

/** Abre a janela de compartilhar do Android (WhatsApp, e-mail...). */
export function compartilharNoAndroid(titulo, texto) {
  ponte.compartilhar(String(titulo || ''), String(texto || ''));
}

/** Compartilha um arquivo de texto (ex.: a viagem em .json) pela janela do Android. */
export async function compartilharArquivoNoAndroid(arquivo, titulo, texto) {
  ponte.compartilharArquivo(arquivo.name, arquivo.type || 'application/octet-stream', await arquivo.text(), String(titulo || ''), String(texto || ''));
}

/** Pergunta onde salvar e grava o arquivo de texto no celular. */
export function salvarNoAndroid(nome, tipo, conteudo) {
  ponte.salvarArquivo(String(nome), String(tipo), String(conteudo));
}

// No app, "Imprimir ou salvar em PDF" abre a impressão do Android (que também salva em PDF).
if (ponte) window.print = () => ponte.imprimir(document.title || 'Rotas DK²');
