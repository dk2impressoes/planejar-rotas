// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// "Enviar sugestão de melhoria": a pessoa escreve a sugestão e envia para a DK² Impressões 3D
// pelo e-mail (sempre) ou pelo WhatsApp (quando WHATSAPP_SUGESTOES estiver preenchido).
// Formato do WhatsApp: só dígitos, com 55 e DDD. Exemplo: '5511912345678'.
import { el, botao } from './dom.js';

export const CONTATO_NOME = 'DK² Impressões 3D';
export const EMAIL_SUGESTOES = 'dk2impressoes3d@gmail.com';
export const WHATSAPP_SUGESTOES = '';

const whatsappValido = (n) => /^55\d{10,11}$/.test(n);
export const sugestoesAtivas = () => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(EMAIL_SUGESTOES) || whatsappValido(WHATSAPP_SUGESTOES);

const mensagem = (texto, versao) => `💡 Sugestão para o Planejar Rotas (versão ${versao}):\n${String(texto || '').trim()}`;

/** Link do WhatsApp com a sugestão e a versão do app. */
export function linkSugestao(texto, versao, numero = WHATSAPP_SUGESTOES) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem(texto, versao))}`;
}

/** Link de e-mail (abre o aplicativo de e-mail da pessoa) com assunto e texto prontos. */
export function emailSugestao(texto, versao, email = EMAIL_SUGESTOES) {
  const assunto = `Sugestão para o Planejar Rotas (versão ${versao})`;
  return `mailto:${email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(mensagem(texto, versao).replace(/^💡 /, ''))}`;
}

/** Janela para escrever a sugestão e enviar. */
export function abrirSugestao(versao) {
  const texto = el('textarea', { id: 'texto-sugestao', rows: 5, maxlength: 1500, placeholder: 'Exemplo: seria bom poder…' });
  const aviso = el('p', { class: 'ajuda', role: 'status' });
  const pronto = () => {
    if (texto.value.trim()) return true;
    aviso.textContent = 'Escreva a sugestão antes de enviar.';
    texto.focus();
    return false;
  };
  const janela = el('dialog', { class: 'aviso-versao nao-imprimir', 'aria-labelledby': 'titulo-sugestao' },
    el('h2', { id: 'titulo-sugestao' }, '💡 Enviar sugestão de melhoria'),
    el('p', {}, `Conte o que poderia ficar melhor no app. A mensagem vai para a ${CONTATO_NOME}, e você confere antes de enviar.`),
    el('div', { class: 'campo' }, el('label', { for: texto.id }, 'Qual é a sua sugestão?'), texto),
    EMAIL_SUGESTOES ? botao('✉️ Enviar por e-mail', () => {
      if (!pronto()) return;
      location.href = emailSugestao(texto.value, versao);
      janela.close();
    }, { classe: 'largo' }) : null,
    whatsappValido(WHATSAPP_SUGESTOES) ? botao('💬 Enviar pelo WhatsApp', () => {
      if (!pronto()) return;
      window.open(linkSugestao(texto.value, versao), '_blank', 'noopener');
      janela.close();
    }, { classe: 'largo secundario' }) : null,
    aviso,
    EMAIL_SUGESTOES ? el('p', { class: 'ajuda' }, `Se o e-mail não abrir, escreva para ${EMAIL_SUGESTOES}.`) : null,
    el('p', { class: 'ajuda' }, 'Não envie dados pessoais nem de documentos.'),
    botao('Fechar', () => janela.close(), { classe: 'secundario' }));
  janela.addEventListener('close', () => janela.remove(), { once: true });
  document.body.append(janela);
  janela.showModal();
  texto.focus();
}
