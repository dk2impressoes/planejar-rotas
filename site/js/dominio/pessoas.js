// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para programar o futuro.
// Pessoas salvas: quem costuma viajar, para não digitar de novo a cada viagem.
// Ficam só neste aparelho (IndexedDB, chave "pessoasSalvas"). Nunca guardam documento, CPF ou foto.
import { novoId, novoViajante } from './viagem.js';

const CAMPOS = ['nome', 'nascimento', 'faixa', 'condutor'];

const porNome = (a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' });

/** Lista sempre em ordem alfabética. */
export function ordenar(lista) {
  return [...(lista || [])].sort(porNome);
}

/** Copia para a lista os dados de um viajante (cria ou atualiza pelo salvaId). Devolve { lista, salvaId }. */
export function salvarPessoa(lista, viajante) {
  const salvaId = viajante.salvaId || novoId();
  const dados = { id: salvaId };
  for (const k of CAMPOS) dados[k] = viajante[k] ?? (k === 'condutor' ? false : '');
  dados.nome = String(dados.nome || '').trim();
  const outras = (lista || []).filter((p) => p.id !== salvaId);
  return { lista: ordenar([...outras, dados]), salvaId };
}

/** Tira uma pessoa da lista de salvas (as viagens já feitas não mudam). */
export function esquecerPessoa(lista, salvaId) {
  return (lista || []).filter((p) => p.id !== salvaId);
}

/** Viajante novo, preenchido com os dados de uma pessoa salva. */
export function viajanteDeSalva(salva) {
  const v = novoViajante();
  for (const k of CAMPOS) if (salva[k] !== undefined) v[k] = salva[k];
  v.salvaId = salva.id;
  return v;
}

/** Pessoas salvas que ainda não estão nesta viagem, em ordem alfabética. */
export function salvasDisponiveis(lista, viajantes) {
  const usados = new Set((viajantes || []).map((p) => p.salvaId).filter(Boolean));
  return ordenar(lista).filter((p) => !usados.has(p.id) && p.nome);
}
