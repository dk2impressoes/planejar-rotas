// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Mudança de endereço: o app saiu de dk2impressoes.github.io/planejar-rotas/ e foi para grupodk2.com.br/rotas/app/.
// Cada endereço guarda as próprias viagens (o navegador separa os dados por site). No endereço antigo, o app junta
// viagens, pessoas salvas e preferências num pacote comprimido que vai no "#" do link do endereço novo. O "#" não é
// enviado a nenhum servidor: os dados passam só de uma aba para a outra, dentro do aparelho.
import { exportar, conferirImportacao } from '../armazenamento/exportacao.js';
import { parseSeguro } from '../servicos/esquema.js';

export const ENDERECO_ANTIGO = 'https://dk2impressoes.github.io/planejar-rotas/';
export const ENDERECO_NOVO = 'https://grupodk2.com.br/rotas/app/';
export const PREFIXO_MUDANCA = '#mudanca=';
// Abrir o endereço antigo com ?ficar não leva para o novo (para salvar o arquivo das viagens se algo der errado).
export const ENDERECO_ANTIGO_FICAR = ENDERECO_ANTIGO + '?ficar=1';
const LIMITE_LINK = 1_500_000; // caracteres; os navegadores aceitam links de até cerca de 2 MB
const MAX_PESSOAS = 300;

const enderecoDaPagina = () => location.origin + location.pathname.replace(/[^/]*$/, '');

/** Está no endereço antigo e deve passar para o novo? (?mudanca-teste simula isso só no computador de testes). */
export function deveMudar() {
  const params = new URLSearchParams(location.search);
  if (params.has('ficar')) return false;
  if (location.hostname === 'localhost' && params.has('mudanca-teste')) return true;
  return enderecoDaPagina() === ENDERECO_ANTIGO;
}

// ---------- compressão (gzip) + base64url ----------
async function comprimir(texto) {
  const fluxo = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(fluxo).arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function descomprimir(b64) {
  if (!/^[A-Za-z0-9_-]+$/.test(b64)) throw new Error('link incompleto');
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(fluxo).text();
}

/**
 * Monta o link do endereço novo com tudo o que está neste aparelho.
 * Se ficar grande demais, tira os desenhos dos caminhos (o app recalcula no endereço novo).
 */
export async function linkDaMudanca({ viagens, pessoas, aceite, modo, tema, telaAnterior, depois }) {
  const montar = async (lista) => {
    const pacote = { formato: 'planejar-rotas-mudanca', versao: 1, exportacao: await exportar(lista), pessoas, aceite, modo, tema, telaAnterior, depois };
    return ENDERECO_NOVO + PREFIXO_MUDANCA + await comprimir(JSON.stringify(pacote));
  };
  let link = await montar(viagens);
  if (link.length > LIMITE_LINK) link = await montar(viagens.map((v) => ({ ...v, rotas: {} })));
  if (link.length > LIMITE_LINK) throw new Error('as viagens são grandes demais para passar pelo link');
  return link;
}

const texto = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Lê e confere o pacote que veio do endereço antigo. Não grava nada. */
export async function lerMudanca(hash) {
  const p = parseSeguro(await descomprimir(hash.slice(PREFIXO_MUDANCA.length)));
  if (!p || p.formato !== 'planejar-rotas-mudanca' || typeof p.exportacao !== 'string') throw new Error('pacote desconhecido');
  const { viagens } = await conferirImportacao(p.exportacao);
  const pessoas = (Array.isArray(p.pessoas) ? p.pessoas : []).slice(0, MAX_PESSOAS)
    .filter((x) => x && typeof x === 'object' && typeof x.id === 'string')
    .map((x) => ({ id: texto(x.id, 60), nome: texto(x.nome, 80), nascimento: texto(x.nascimento, 10), faixa: texto(x.faixa, 30), condutor: x.condutor === true }));
  const aceite = p.aceite && typeof p.aceite.versao === 'string' ? { versao: texto(p.aceite.versao, 20), aceito_em: texto(p.aceite.aceito_em, 40) } : null;
  return {
    viagens, pessoas, aceite,
    modo: ['online', 'offline'].includes(p.modo) ? p.modo : null,
    tema: ['site', 'novo'].includes(p.tema) ? p.tema : null,
    telaAnterior: p.telaAnterior === true,
    // Link que a pessoa abriu no endereço antigo (viagem recebida, rota): continua valendo no novo.
    depois: typeof p.depois === 'string' && /^#(viagem=|rota=|importar$)/.test(p.depois) ? p.depois : '',
  };
}

/** Junta as viagens: entra a que não existe aqui ou a que foi mexida por último. */
export function viagensParaGravar(recebidas, existentes) {
  const porId = new Map(existentes.map((v) => [v.id, v]));
  return recebidas.filter((v) => {
    const aqui = porId.get(v.id);
    return !aqui || String(v.atualizado_em || '') > String(aqui.atualizado_em || '');
  });
}

/** Junta as pessoas salvas pelo id, sem repetir. */
export function juntarPessoas(daqui, recebidas) {
  const ids = new Set((daqui || []).map((p) => p.id));
  return [...(daqui || []), ...recebidas.filter((p) => !ids.has(p.id))];
}
