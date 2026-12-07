// © 2026 Grupo DK² — Planejar Rotas com Checklist. Forjada para mudar seu futuro!
// Novidades de cada versão do app. A mais nova fica em primeiro lugar e deve ter a mesma versão de VERSAO_APP
// (offline/preparacao.js): é ela que aparece como primeira tela depois de uma atualização.
// Regra: todas as atualizações do mesmo dia somam na MESMA nota e mantêm o MESMO número de versão.
// Num dia novo de atualizações, suba VERSAO_APP (offline/preparacao.js) e comece uma nota nova, do zero, no topo.
// Quem já viu a nota do dia vê de novo quando entram itens novos nela (ver novidadesPendentes).
export const NOVIDADES = [
  {
    versao: '13.12.0',
    data: '2026-12-06',
    itens: [
      '💬 WhatsApp no computador: ao compartilhar uma viagem, o app abre o WhatsApp Web com a mensagem pronta. É só escolher o contato e enviar.',
      '✉️ Novo e-mail de contato para sugestões: contatogrupodk2@gmail.com.',
      '📱 App Rotas DK² para Android e Windows: o app inteiro vai dentro do programa, abre sem navegador e se atualiza sozinho. Baixe em Configurações e ajuda > Instalar aplicativo.',
      '✨ Novo lema do Grupo DK² na abertura e no rodapé: “Forjada para mudar seu futuro!”',
    ],
  },
  {
    versao: '13.11.0',
    data: '2026-12-05',
    itens: [
      '📐 Telas no centro: os Termos de Uso, Minhas viagens e as outras telas agora ficam no meio da página no computador, alinhadas com o título.',
    ],
  },
  {
    versao: '13.10.0',
    data: '2026-12-04',
    itens: [
      '🌐 Novo endereço: o app agora fica em grupodk2.com.br/rotas/app/, no site do Grupo DK².',
      '🔗 Links de viagem no endereço certo: a viagem enviada pelo WhatsApp abre no mesmo endereço em que você usa o app.',
      '📱 App para Android (teste): o arquivo para instalar no celular foi refeito. Quem tinha o anterior precisa desinstalar antes; as viagens continuam no Chrome.',
      '💻 Programa do Windows na janela própria: abre sem barra de endereço e recebe os links de viagem. Quem usava o anterior recebe o passo a passo para trazer as viagens.',
      '🏠 Botão para o site do Grupo DK² no Menu: no navegador, volta ao site; no app do celular e no programa do Windows, abre o site sem sair do app.',
      '📐 Menu alinhado na tela do celular.',
      '🚚 Endereço novo de vez: quem abrir o endereço antigo (dk2impressoes.github.io) é levado sozinho para grupodk2.com.br/rotas/app/, e as viagens, as pessoas salvas e as preferências vão junto, sem precisar salvar arquivo.',
      '⬅ Botão laranja "Site do Grupo DK²" no canto de cima, à esquerda, no navegador: um toque e você volta ao site.',
      '⚡ Atualiza sozinho: quando sai uma versão nova, o app troca sem perguntar, num momento em que você não está digitando. Depois, mostra o que mudou.',
    ],
  },
  {
    versao: '13.9.0',
    data: '2026-12-03',
    itens: [
      '🔄 Resumo sempre em dia: ao criar uma viagem, o custo, a distância e o tempo aparecem sozinhos no resumo assim que o caminho termina de ser calculado. Antes, ele podia ficar parado em "Calculando o caminho…" até você sair e voltar.',
      '📩 Viagem recebida entra sozinha: ao tocar no link de uma viagem, ela já fica salva em "Minhas viagens" e abre no resumo, sem perguntar. Abrir o mesmo link de novo não duplica a viagem. Se não quiser, toque em "Não quero esta viagem".',
      '📡 Dados sempre novos: com o app aberto há tempo no celular, ele volta a buscar preços, pedágios e feriados quando você volta para ele (a cada 30 minutos, no máximo) e recalcula a viagem na hora, sem fechar e abrir.',
      '⚡ Versão nova sem esperar: quando uma versão nova do app já foi baixada, ela entra sozinha assim que você sai do app. Na volta, já está atualizado.',
    ],
  },
  {
    versao: '13.8.0',
    data: '2026-12-02',
    itens: [
      '🗂️ Nova tela para todos: ela saiu do teste e agora é a tela do app. A viagem começa por "Para onde" e "Quando" e depois mostra o resumo: custo total, custo por pessoa, distância, tempo dirigindo e a hora de chegada. Cada assunto (caminho, veículo e combustível, paradas, pessoas, o que levar, outros gastos) abre num botão próprio e, ao concluir, você volta ao resumo. Prefere a anterior? Em Configurações e ajuda, ligue "Usar a tela anterior (opcional)". Suas viagens continuam iguais.',
      '🧩 Nova tela em todo o app: Veículo e combustível (tipo de veículo, carro alugado, combustível e consumo, tanque e rodízio), cada parada e cada pessoa também abrem numa tela curta própria, e todas as telas ganham um visual mais leve. "Concluir" sempre volta para a tela anterior.',
      '🧾 Outros gastos: na nova tela, informe estacionamento, hospedagem, ingressos e passeios e outros gastos. Eles entram no custo total.',
      '🧳 O que levar: a lista de todos agora se chama "Para aproveitar melhor a viagem", com itens que os guias de viagem de carro mais recomendam (água e lanches separados, com 1 por pessoa). A lista de cada pessoa ganhou óculos de sol. Qualquer item pode ser excluído na lixeira, até os sugeridos, e o botão "Acrescentar os itens sugeridos" traz de volta o que faltar. Os itens aparecem em ordem alfabética.',
      '🔧 Revisão do carro: na nova tela, com veículo próprio, aparece um lembrete (não obrigatório) para conferir pneus, estepe, óleo, água, macaco e triângulo. Com carro alugado, ele não aparece.',
      '⛽ Consumo e tanque já preenchidos nas viagens novas (10 km por litro e 45 litros). Corrija se souber os números do seu carro.',
      '❔ Toda ajuda no "?": as explicações que ficavam escritas embaixo dos campos agora abrem no "?", que fica sempre alinhado à direita. Tocou fora, o balão some.',
      '⚙️ Configurações e ajuda: organizadas em grupos (Aparência, Dados e conexão, Aplicativo, Ajuda e suporte, Sobre), com um "?" em cada opção. Ali também ficam "Enviar sugestão de melhoria", "Novidades da versão" e "Sobre e avisos legais". O Guia (hospedagem, passeios e compras, em breve) fica no Menu e em Configurações e ajuda.',
      '🎨 Cores do app: escolha entre as cores atuais do site e as cores novas, em Configurações e ajuda.',
      '💻 Programa do Windows refeito: agora é um programa só, que instala, atualiza e abre o app sem usar comandos escondidos do Windows. O arquivo .zip com scripts saiu do site. Quem preferir pode instalar direto pelo Edge ou pelo Chrome, sem baixar nada.',
      '🔀 Mais de um caminho: quando o serviço de mapas principal não responde (acontece mais no celular), o serviço reserva agora também oferece caminhos alternativos para escolher.',
      '🛣️ Mais caminhos para escolher: quando o serviço principal mostra um caminho só, o app consulta também o reserva. Viagens já salvas com um caminho só procuram outros ao abrir o passo "Para onde", sem trocar o que está em uso.',
      '📐 Telas ajustadas para celular pequeno, tablet e computador: listas alinhadas, botões que não quebram no meio da palavra e menos títulos repetidos.',
      '🎂 Idade na hora: ao digitar a data de nascimento de uma pessoa, a idade que ela terá no dia da viagem aparece logo ao lado da data.',
      '📶 Abre mesmo com sinal fraco: o app usa o que já está salvo no aparelho e busca os dados novos enquanto você usa.',
      '🛡️ Viagens mais protegidas: o app pede ao navegador para não apagar suas viagens quando faltar espaço. O navegador pode recusar, então continue salvando cópias.',
    ],
  },
  {
    versao: '13.7.0',
    data: '2026-12-01',
    itens: [
      '🛣️ Dois jeitos de planejar: ao começar uma viagem, escolha "Só percurso e pedágio" (4 passos, com distância, tempo e pedágios) ou "Completo, com sugestões". As viagens que você já tinha continuam completas.',
      '🔀 Escolha do caminho: no passo "De onde sai e para onde vai" e no resumo, o app mostra as opções de caminho da ida e da volta com distância, tempo e pedágios; com paradas, trecho por trecho. O botão "Buscar os caminhos de novo" explica para que serve e avisa o que encontrou.',
      '✏️ Editar pelo resumo: depois de mudar o que precisa, toque em "Concluir edição e voltar ao resumo", sem passar por todas as telas.',
      '👥 Pessoas salvas: cadastre quem costuma viajar em "Pessoas salvas" (no Menu e na tela "Minhas viagens") ou marque "Salvar esta pessoa" ao planejar. Na próxima viagem, é só tocar no nome para incluir.',
      '🚐 Novo tipo de veículo: Utilitário (caminhonete, van ou furgão). Com rodas traseiras simples, paga pedágio como carro; com rodas duplas, o app avisa que a tarifa é de veículo comercial.',
      '🏍️ Pedágio de moto: onde a base não tem a tarifa da moto, o app estima metade do valor do carro e marca como "estimado".',
      '🚘 Carro de aluguel: diga se o veículo é alugado e escolha a categoria. Toque em "Cotar na…" para cotar na locadora com a sua conta e informe o valor total; sem cotação, o app usa uma diária de referência pesquisada.',
      '🚦 Rodízio de São Paulo: o aviso só aparece quando o final da sua placa cai no rodízio no dia e horário em que você passa pela área, e dá para tocar em "Ignorar aviso".',
      '📤 Compartilhar: escolha o que enviar (datas, paradas, veículo, pessoas, o que levar). Quem recebe abre a viagem direto no app e decide se quer salvar ou só ver.',
      '💡 Enviar sugestão de melhoria: no Menu e na tela "Sobre", escreva sua ideia e envie para a DK² Impressões 3D.',
      '💲 Valores em reais: digite só os números e os centavos se completam sozinhos (629 vira 6,29).',
      '❔ Explicações: o balão aberto pelo "?" fecha sozinho ao tocar fora dele.',
      '⛽ Preços dos combustíveis: a busca automática na ANP ficou mais resistente a quedas do site do governo.',
      '🔔 Esta tela de novidades aparece sempre que o app recebe melhorias.',
    ],
  },
];

/** Marca de uma nota: muda quando a nota do dia ganha itens novos. */
export const assinaturaNota = (n) => (n ? `${n.versao}|${n.data}|${n.itens.length}` : '');

/** Compara versões "13.2.0": negativo se a < b, zero se iguais, positivo se a > b. */
export function compararVersoes(a, b) {
  const pa = String(a || '0').split('.').map(Number), pb = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Novidades das versões depois da última que a pessoa viu (sem registro: todas). */
export function novidadesDesde(versaoVista, versaoAtual) {
  return NOVIDADES.filter((n) => compararVersoes(n.versao, versaoAtual) <= 0
    && (!versaoVista || compararVersoes(n.versao, versaoVista) > 0));
}

/**
 * Notas a mostrar depois de uma atualização: as de versões mais novas que a última vista
 * e a nota do dia atual, se ela ganhou itens desde a última vez (mesmo sem mudar a versão).
 */
export function novidadesPendentes(versaoVista, assinaturaVista, versaoAtual) {
  return NOVIDADES.filter((n, i) => compararVersoes(n.versao, versaoAtual) <= 0
    && (!versaoVista || compararVersoes(n.versao, versaoVista) > 0 || (i === 0 && assinaturaNota(n) !== assinaturaVista)));
}
