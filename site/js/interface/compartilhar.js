// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
import { exportar, conferirImportacao, LIMITE_BYTES } from '../armazenamento/exportacao.js';
import { pontosDaRota, novaViagem } from '../dominio/viagem.js';
import { urlGoogleMaps } from './revisao.js';
import { isoParaBr } from './datas.js';
import { noAppAndroid, compartilharNoAndroid, compartilharArquivoNoAndroid } from './nativo.js';

// Endereços onde o app está publicado. Os links de viagem apontam para o endereço em uso, para a viagem
// abrir onde ficam as outras (cada endereço guarda as suas). Fora deles (programa do Windows, testes), o primeiro da lista
// é o oficial (o domínio do Grupo DK², desde a mudança de endereço).
export const ENDERECOS_PUBLICADOS = ['https://grupodk2.com.br/rotas/app/', 'https://dk2impressoes.github.io/planejar-rotas/'];
const enderecoAtual = typeof location === 'object' ? location.origin + location.pathname.replace(/[^/]*$/, '') : '';
export const SITE_APP = ENDERECOS_PUBLICADOS.includes(enderecoAtual) ? enderecoAtual : ENDERECOS_PUBLICADOS[0];
export const PREFIXO_ROTA = '#rota=';
export const PREFIXO_VIAGEM = '#viagem=';
export const LINK_IMPORTAR = SITE_APP + '#importar';
const LIMITE_LINK_VIAGEM = 6000;
const MAX_LINK = 24000;
const nomeLugar = (l) => l?.rotulo || l?.nome || (l?.cidade && l.uf ? l.cidade + '/' + l.uf : 'Local');
const dataValida = (v) => typeof v === 'string' && /^(?:\d{4}-\d{2}-\d{2})?$/.test(v);
const horaValida = (v) => typeof v === 'string' && /^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/.test(v);
const coordenada = (n, limite) => Number.isFinite(n) && Math.abs(n) <= limite;

export function textoDaRota(v) {
  const titulo = (v.nome || nomeLugar(v.origem) + ' → ' + nomeLugar(v.destino)).slice(0, 120);
  const trechos = [];
  for (const sentido of ['ida', 'volta']) {
    const pontos = pontosDaRota(v, sentido);
    if (pontos.length > 32 || pontos.some((p) => !p || !coordenada(p.lat, 90) || !coordenada(p.lon, 180))) return { titulo, texto: '', url: '' };
    const { data = '', hora = '' } = v.datas?.[sentido] || {};
    const lugares = pontos.map((p, i) => {
      const parada = i > 0 && i < pontos.length - 1 ? v.paradas[sentido][i - 1] : null;
      const ponto = [nomeLugar(p).slice(0, 300), +p.lat.toFixed(6), +p.lon.toFixed(6)];
      if (parada) {
        const saida = parada.saidaAgendada;
        ponto.push(parada.tipo === 'Pernoite' ? 1 : 0, saida?.data || '', saida?.hora || '',
          Number.isFinite(Number(parada.duracaoMin)) && parada.duracaoMin !== null && parada.duracaoMin !== '' ? Number(parada.duracaoMin) : null);
      }
      return ponto;
    });
    trechos.push([sentido, data, hora, lugares]);
  }
  // O leitor já publicado aceita os mesmos campos e ignora os detalhes adicionais da parada.
  const trechosDoLink = trechos.map(([sentido, data, hora, lugares]) =>
    [sentido, data, hora, lugares.map(([nome, ...resto]) => [nome.slice(0, 120), ...resto])]);
  const bytes = new TextEncoder().encode(JSON.stringify([1, titulo, trechosDoLink]));
  const codigo = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const url = codigo.length <= MAX_LINK ? SITE_APP + PREFIXO_ROTA + codigo : '';
  return { titulo, url, texto: [
    '🧭 ' + titulo,
    ...(url ? ['Abrir roteiro no Planejar Rotas:', url] : []),
    ...trechos.map(([s, data, hora, pontos]) => (s === 'ida' ? 'Ida' : 'Volta')
      + (data ? ' (' + isoParaBr(data) + (hora ? ' às ' + hora : '') + ')' : '')
      + ': ' + pontos.map(([nome, lat, lon, tipo, dia, horaSaida, minutos]) => nome
        + (tipo === 1 ? ' (pernoite' + (dia ? ', saída ' + isoParaBr(dia) + (horaSaida ? ' às ' + horaSaida : '') : '') + ')'
          : Number.isFinite(minutos) ? ' (parada de ' + minutos + ' min)' : '')).join(' → ')),
  ].join('\n') };
}

export function lerRotaCompartilhada(hash) {
  if (!hash.startsWith(PREFIXO_ROTA)) return null;
  const codigo = hash.slice(PREFIXO_ROTA.length);
  if (codigo.length > MAX_LINK || !/^[a-zA-Z0-9_-]+$/.test(codigo)) return null;
  try {
    const bytes = Uint8Array.from(atob(codigo.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const [versao, titulo, trechos] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (![1, 2].includes(versao) || typeof titulo !== 'string' || titulo.length > 120 || !Array.isArray(trechos) || !trechos.length || trechos.length > 2) return null;
    const sentidos = new Set();
    const rotas = trechos.map(([sentido, data, hora, pontos]) => {
      if (!['ida', 'volta'].includes(sentido) || sentidos.has(sentido) || !dataValida(data) || !horaValida(hora)
          || !Array.isArray(pontos) || pontos.length < 2 || pontos.length > 32) throw new Error('Roteiro inválido');
      sentidos.add(sentido);
      const lugares = pontos.map(([nome, lat, lon, tipo, dataSaida, horaSaida, duracao], i) => {
        if (typeof nome !== 'string' || nome.length > 300 || !coordenada(lat, 90) || !coordenada(lon, 180)) throw new Error('Local inválido');
        const parada = i > 0 && i < pontos.length - 1
          ? { tipo: tipo === 1 ? 'Pernoite' : 'Parada', data: dataValida(dataSaida) ? dataSaida : '',
            hora: horaValida(horaSaida) ? horaSaida : '', duracao: Number.isFinite(duracao) && duracao >= 0 ? duracao : null }
          : null;
        return { nome, lat, lon, parada };
      });
      return { sentido, data, hora, lugares, mapa: urlGoogleMaps(lugares) };
    });
    return { titulo, rotas };
  } catch {
    return null;
  }
}

function base64Url(bytes) {
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function linkViagemCompleta(arquivo) {
  if (typeof CompressionStream !== 'function') return '';
  const stream = arquivo.stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length > LIMITE_LINK_VIAGEM) return '';
  const codigo = base64Url(bytes);
  return codigo.length <= LIMITE_LINK_VIAGEM ? SITE_APP + PREFIXO_VIAGEM + codigo : '';
}

export async function lerViagemCompartilhada(hash) {
  const codigo = hash.startsWith(PREFIXO_VIAGEM) ? hash.slice(PREFIXO_VIAGEM.length) : '';
  if (!codigo || codigo.length > LIMITE_LINK_VIAGEM || !/^[a-zA-Z0-9_-]+$/.test(codigo)) throw new Error('O link da viagem está incompleto ou inválido.');
  if (typeof DecompressionStream !== 'function') throw new Error('Este navegador precisa ser atualizado para abrir o link.');
  const bytes = Uint8Array.from(atob(codigo.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
  const leitor = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decodificador = new TextDecoder('utf-8', { fatal: true });
  let tamanho = 0;
  let texto = '';
  while (true) {
    const { done, value } = await leitor.read();
    if (done) break;
    tamanho += value.length;
    if (tamanho > LIMITE_BYTES) {
      await leitor.cancel();
      throw new Error('A viagem ultrapassa o limite de importação.');
    }
    texto += decodificador.decode(value, { stream: true });
  }
  const { viagens } = await conferirImportacao(texto + decodificador.decode());
  if (viagens.length !== 1) throw new Error('Este link deve conter apenas uma viagem.');
  return viagens[0];
}

/** A cópia completa usa o mesmo formato com verificação de integridade por hash da importação do app. */
export async function compartilharViagemCompleta(v) {
  const conteudo = await exportar([v]);
  const arquivo = new File([conteudo], 'viagem-planejar-rotas.json', { type: 'application/json' });
  if (arquivo.size > LIMITE_BYTES) return 'arquivo-grande';
  const url = await linkViagemCompleta(arquivo);
  if (url) {
    const resultado = await compartilharTexto('Viagem completa', 'Toque para abrir e importar a viagem no Planejar Rotas:\n' + url);
    if (resultado !== 'indisponivel') return resultado;
  }
  return compartilharArquivo(arquivo, 'Viagem completa', 'Abra o link e escolha o arquivo recebido para importar a viagem:\n' + LINK_IMPORTAR);
}

async function compartilharArquivo(arquivo, titulo, texto) {
  if (noAppAndroid()) {
    await compartilharArquivoNoAndroid(arquivo, titulo, texto);
    return 'compartilhado';
  }
  if (navigator.share && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ title: titulo, text: texto, files: [arquivo] });
      return 'compartilhado';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado';
    }
  }
  const endereco = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = endereco;
  link.download = arquivo.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 5000);
  return 'baixado';
}

export async function compartilharRota(v) {
  const { titulo, texto, url } = textoDaRota(v);
  if (!texto) return 'rota-invalida';
  if (!url) {
    const arquivo = new File([texto], 'rotas-e-paradas.txt', { type: 'text/plain' });
    const resultado = await compartilharArquivo(arquivo, titulo, 'Rotas e paradas da viagem');
    return resultado === 'baixado' ? 'baixado-roteiro' : resultado;
  }
  return compartilharTexto(titulo, texto);
}

// No computador, a janela de compartilhar do Windows não mostra o WhatsApp Web. Lá o app abre o WhatsApp Web
// com a mensagem pronta (e também copia o texto, caso a pessoa prefira colar em outro lugar).
export const noComputador = () => typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches
  && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
export const linkWhatsAppWeb = (texto) => 'https://web.whatsapp.com/send?text=' + encodeURIComponent(texto);
// Último link do WhatsApp Web preparado (vira um link na janela, caso o navegador bloqueie a aba nova).
export let ultimoLinkWhatsApp = '';

async function compartilharTexto(titulo, texto) {
  if (noAppAndroid()) {
    compartilharNoAndroid(titulo, texto);
    return 'compartilhado';
  }
  if (noComputador()) {
    ultimoLinkWhatsApp = linkWhatsAppWeb(texto);
    try { await navigator.clipboard.writeText(texto); } catch { /* sem cópia, o WhatsApp Web já leva o texto */ }
    window.open(ultimoLinkWhatsApp, '_blank', 'noopener');
    return 'whatsapp-web';
  }
  if (navigator.share) {
    try {
      await navigator.share({ title: titulo, text: texto });
      return 'compartilhado';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado';
    }
  }
  try {
    await navigator.clipboard.writeText(texto);
    return 'copiado';
  } catch {
    return 'indisponivel';
  }
}

// ---------- Compartilhar escolhendo o que vai ----------
// Itens que a pessoa escolhe enviar (ordem alfabética). Origem, destino e o modo da viagem vão sempre.
export const ITENS_COMPARTILHAR = Object.freeze([
  { id: 'veiculo', texto: 'Combustível e veículo', ajuda: 'Tipo de veículo, consumo, tanque, aluguel e abastecimentos.', padrao: false },
  { id: 'datas', texto: 'Datas e horários', ajuda: 'Dia e hora da ida e da volta.', padrao: true },
  { id: 'listas', texto: 'O que levar', ajuda: 'Listas de itens para levar.', padrao: false },
  { id: 'paradas', texto: 'Paradas e pernoites', ajuda: 'Paradas no caminho, com horários e custos de alimentação.', padrao: true },
  { id: 'pessoas', texto: 'Pessoas e documentos', ajuda: 'Nomes, nascimentos e documentos marcados. Envie só a quem deve ver esses dados.', padrao: false },
]);

/**
 * Cópia da viagem só com os itens escolhidos. O caminho calculado não vai (quem recebe recalcula),
 * para o link ficar curto; preparo para uso sem internet e avisos ignorados também ficam de fora.
 */
export function viagemParaCompartilhar(v, itens) {
  const quer = new Set(itens);
  const nova = novaViagem(v.modo);
  const c = structuredClone(v);
  c.rotas = { ida: null, volta: null };
  c.historicoRotas = [];
  c.lugaresSugeridos = {};
  c.preparacao = nova.preparacao;
  delete c.rodizioIgnorado;
  if (!quer.has('datas')) c.datas = nova.datas;
  if (!quer.has('paradas')) { c.paradas = nova.paradas; c.manual = nova.manual; }
  if (!quer.has('veiculo')) { c.veiculo = nova.veiculo; c.abastecimentosReais = []; }
  if (!quer.has('pessoas')) {
    c.viajantes = []; c.documentosConfirmados = {}; c.separacao = nova.separacao;
    c.listas = (c.listas || []).filter((l) => l.escopo !== 'individual');
  }
  c.viajantes = (c.viajantes || []).map(({ salvaId, ...p }) => p); // a lista de pessoas salvas é de cada aparelho
  if (!quer.has('listas')) { c.listas = nova.listas; delete c.escolhaLista; }
  c.tela = 6;
  return c;
}

/** Envia o link que abre a viagem direto no app (ou o arquivo, se ficar grande demais para link). */
export async function compartilharEscolhidos(v, itens) {
  const conteudo = await exportar([viagemParaCompartilhar(v, itens)]);
  const arquivo = new File([conteudo], 'viagem-planejar-rotas.json', { type: 'application/json' });
  if (arquivo.size > LIMITE_BYTES) return 'arquivo-grande';
  const url = await linkViagemCompleta(arquivo);
  const titulo = v.nome || `${nomeLugar(v.origem)} → ${nomeLugar(v.destino)}`;
  if (url) {
    const resultado = await compartilharTexto(titulo, `🧭 ${titulo}\nToque para abrir a viagem no Planejar Rotas:\n${url}`);
    if (resultado !== 'indisponivel') return resultado;
  }
  return compartilharArquivo(arquivo, titulo, 'Abra o link e escolha o arquivo recebido para ver a viagem:\n' + LINK_IMPORTAR);
}
