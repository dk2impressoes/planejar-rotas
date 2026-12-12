// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para mudar o futuro!
// Endereço antigo (dk2impressoes.github.io/planejar-rotas/): leva viagens, pessoas salvas e preferências deste
// aparelho para o endereço novo, dentro do "#" do link (o "#" não vai para nenhum servidor). Sem dados, só redireciona.
// ?ficar=1 não redireciona: mostra o botão para salvar as viagens num arquivo (caso a passagem automática falhe).
import { abrir, migrar, meta, listar } from './js/armazenamento/db.js';
import { exportar } from './js/armazenamento/exportacao.js';
import { ENDERECO_NOVO, linkDaMudanca } from './js/interface/mudanca.js';

const status = document.getElementById('status');
const acoes = document.getElementById('acoes');
// Link que a pessoa abriu aqui (viagem recebida, rota, importar): continua valendo no endereço novo.
const depois = /^#(viagem=|rota=|importar$)/.test(location.hash) ? location.hash : '';
const ficar = new URLSearchParams(location.search).has('ficar');

function botao(texto, acao, secundario = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = texto;
  if (secundario) b.className = 'secundario';
  b.addEventListener('click', acao);
  acoes.append(b);
}
function linkNovo(texto) {
  const a = document.createElement('a');
  a.className = 'botao';
  a.href = ENDERECO_NOVO;
  a.textContent = texto;
  acoes.append(a);
}
async function salvarArquivo(viagens) {
  const url = URL.createObjectURL(new Blob([await exportar(viagens)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `planejar-rotas-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// O app antigo instalado aqui tinha um service worker com cópia do app: ele é desligado para não abrir a versão velha.
navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
if (self.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});

let viagens = [];
let pessoas = [];
let jaMudou = null;
let preferencias = {};
try {
  await abrir();
  await migrar();
  jaMudou = await meta('mudouDeEndereco');
  if (ficar) jaMudou = null; // ?ficar: mostra todas as viagens guardadas aqui
  // Depois da primeira passagem, só vai junto o que mudou aqui desde então (normalmente nada).
  viagens = (await listar('viagens')).filter((v) => !jaMudou || String(v.atualizado_em || '') > jaMudou);
  pessoas = jaMudou ? [] : (await meta('pessoasSalvas')) || [];
  preferencias = { aceite: await meta('aceite'), modo: await meta('modo'), tema: await meta('tema'), telaAnterior: (await meta('telaAnterior')) === true };
} catch { /* sem acesso aos dados: segue para o endereço novo sem eles */ }

if (ficar) {
  status.textContent = viagens.length ? `Há ${viagens.length} viagem(ns) guardada(s) neste aparelho, neste endereço antigo.` : 'Não há viagens guardadas neste endereço antigo.';
  if (viagens.length) botao('1. Salvar minhas viagens num arquivo', () => salvarArquivo(viagens));
  linkNovo(viagens.length ? '2. Abrir o endereço novo' : 'Abrir o endereço novo');
} else if (!viagens.length && !pessoas.length) {
  if (!jaMudou) await meta('mudouDeEndereco', new Date().toISOString()).catch(() => {});
  location.replace(ENDERECO_NOVO + depois);
} else {
  const qtd = viagens.length === 1 ? 'sua viagem' : viagens.length ? `suas ${viagens.length} viagens` : 'suas pessoas salvas';
  status.textContent = `Levando ${qtd} para o endereço novo…`;
  try {
    const link = await linkDaMudanca({ viagens, pessoas, ...preferencias, depois });
    await meta('mudouDeEndereco', new Date().toISOString());
    status.textContent = `Pronto. Abrindo o endereço novo com ${qtd}…`;
    botao('Abrir agora', () => location.replace(link));
    setTimeout(() => location.replace(link), 1500);
  } catch (e) {
    status.className = 'erro';
    status.textContent = `Não deu para levar as viagens sozinho (${e.message}). Elas continuam guardadas aqui.`;
    const p = document.createElement('p');
    p.textContent = '1. Salve as viagens num arquivo. 2. Abra o endereço novo. 3. Lá, em Configurações e ajuda > Salvar, importar ou restaurar, escolha o arquivo.';
    acoes.append(p);
    botao('1. Salvar minhas viagens num arquivo', () => salvarArquivo(viagens));
    linkNovo('2. Abrir o endereço novo');
  }
}
