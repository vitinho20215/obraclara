/* ===== Utilidades ===== */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const num = (v, d = 1) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: d });
const pctf = v => num(v, 0) + '%';
const uid = () => Math.random().toString(36).slice(2, 10);
const sum = (a, f) => (a || []).reduce((s, x) => s + (+f(x) || 0), 0);
const soDig = s => String(s || '').replace(/\D/g, '');
const D = s => new Date(s + 'T12:00:00');
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hoje = () => iso(new Date());
const fdata = s => (s ? D(s).toLocaleDateString('pt-BR') : '—');
const fdataCurta = s => (s ? D(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') : '—');
const fmes = s => D(s + '-15').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
const dias = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const addDias = (s, n) => iso(new Date(D(s).getTime() + n * 864e5));

/* ===== Listas de opções ===== */
const CATEGORIAS = ['Material', 'Mão de obra', 'Equipamentos', 'Taxas e projetos', 'Outros'];
const FORMAS_PGTO = ['PIX', 'Transferência', 'Boleto', 'Cartão', 'Dinheiro', 'Cheque'];
const PADROES = [['baixo', 'Simples'], ['normal', 'Médio'], ['alto', 'Alto padrão']];
// Custo de referência por m² (aproximado, base CUB residencial 2026). Não inclui terreno, projetos e taxas.
const CUB_REF = { baixo: 2300, normal: 2900, alto: 3700 };
const SISTEMAS = ['Alvenaria convencional', 'Alvenaria estrutural', 'Steel frame', 'Wood frame', 'Concreto PVC', 'Pré-moldado', 'Outro'];
const TIPOS_PROF = ['Construtor', 'Empreiteiro', 'Engenheiro', 'Arquiteto', 'Mestre de obras', 'Eletricista', 'Encanador', 'Pedreiro', 'Pintor', 'Fornecedor', 'Outro'];
const TIPOS_DIARIO = [['evolucao', 'Evolução', '🧱'], ['visita', 'Visita', '👀'], ['ocorrencia', 'Ocorrência', '⚠️'], ['decisao', 'Decisão', '✅']];
const TIPOS_DOC = ['Projeto', 'Contrato', 'Alvará', 'ART / RRT', 'Matrícula', 'Autorização do condomínio', 'CNO / INSS', 'Habite-se', 'Averbação', 'Nota fiscal', 'Garantia', 'Outro'];

// Tipo de obra: decide quais documentos são exigidos
const TIPOS_OBRA = [
  ['construcao', 'Construção nova', 'Casa ou prédio feito do zero.'],
  ['ampliacao', 'Ampliação', 'Aumenta a área: novo cômodo, garagem ou andar.'],
  ['reforma_grande', 'Reforma grande', 'Mexe em estrutura, paredes, laje, fachada ou instalações.'],
  ['reforma_pequena', 'Reforma pequena', 'Pintura, piso, revestimento ou louças, sem mexer na estrutura.'],
];
const nomeTipoObra = k => (TIPOS_OBRA.find(t => t[0] === k) || [, ''])[1];

// Documentos da obra, na ordem em que costumam acontecer.
// p = exigência por tipo de obra: 'O' obrigatório, 'R' recomendado; ausente = não se aplica.
// cond = só aparece se a obra fica em condomínio ou prédio.
// As regras variam de cidade para cidade: a tela pede para confirmar na prefeitura.
const TODOS_R = { construcao: 'R', ampliacao: 'R', reforma_grande: 'R', reforma_pequena: 'R' };
const DOCS_OBRA = [
  { tipo: 'Matrícula', nome: 'Matrícula do imóvel', explica: 'Prova que o terreno ou imóvel é seu. Peça a certidão atualizada no cartório de registro de imóveis.',
    p: { construcao: 'O', ampliacao: 'O', reforma_grande: 'R' } },
  { tipo: 'Projeto', nome: 'Projeto aprovado na prefeitura', explica: 'Plantas assinadas pelo engenheiro ou arquiteto e aprovadas pela prefeitura.',
    p: { construcao: 'O', ampliacao: 'O', reforma_grande: 'R' } },
  { tipo: 'ART / RRT', nome: 'ART ou RRT do responsável técnico', explica: 'Registro de quem responde tecnicamente pela obra: ART se for engenheiro, RRT se for arquiteto.',
    p: { construcao: 'O', ampliacao: 'O', reforma_grande: 'O', reforma_pequena: 'R' } },
  { tipo: 'Alvará', nome: 'Alvará de construção ou reforma', explica: 'Autorização da prefeitura para começar a obra. Algumas cidades dispensam para reformas.',
    p: { construcao: 'O', ampliacao: 'O', reforma_grande: 'O' } },
  { tipo: 'Autorização do condomínio', nome: 'Autorização do condomínio', cond: true, explica: 'Aprovação do síndico para a obra, com o plano de reforma (norma NBR 16280).',
    p: { construcao: 'O', ampliacao: 'O', reforma_grande: 'O', reforma_pequena: 'O' } },
  { tipo: 'CNO / INSS', nome: 'CNO e certidão do INSS da obra', explica: 'Cadastro da obra na Receita Federal. No fim, a regularização gera a certidão do INSS da obra.',
    p: { construcao: 'O', ampliacao: 'O', reforma_grande: 'R' } },
  { tipo: 'Contrato', nome: 'Contrato com quem executa', explica: 'Combina preço, prazo, o que está incluso e a garantia. Evita discussão depois.', p: TODOS_R },
  { tipo: 'Nota fiscal', nome: 'Notas fiscais de materiais e serviços', explica: 'Comprovam o que foi gasto e valem para a garantia e para a regularização.', p: TODOS_R },
  { tipo: 'Habite-se', nome: 'Habite-se', explica: 'Certidão da prefeitura de que a obra terminou e o imóvel pode ser usado.',
    p: { construcao: 'O', ampliacao: 'O' } },
  { tipo: 'Averbação', nome: 'Averbação na matrícula', explica: 'Registra a construção no cartório. Sem ela a área nova não existe no papel, o que atrapalha vender ou financiar.',
    p: { construcao: 'O', ampliacao: 'O' } },
];

// Lista de documentos desta obra, com a situação de cada um. null = tipo de obra ainda não escolhido.
function docsDaObra(o) {
  const p = o.plano || {}, tipo = p.tipoObra;
  if (!tipo) return null;
  const na = p.docsNA || [];
  return DOCS_OBRA.filter(d => (!d.cond || p.condominio) && d.p[tipo]).map(d => {
    const docs = o.documentos.filter(x => x.tipo === d.tipo);
    // contratos e notas também contam quando foram anexados em Contratos ou no Financeiro
    const fora = d.tipo === 'Contrato' ? o.contratados.filter(c => c.arquivo).length : d.tipo === 'Nota fiscal' ? o.gastos.filter(g => g.arquivo).length : 0;
    return { ...d, nivel: d.p[tipo], na: na.includes(d.tipo), docs, fora, ok: docs.length > 0 || fora > 0 };
  });
}
// Quantos documentos obrigatórios já foram guardados
function resumoDocs(o) {
  const l = docsDaObra(o);
  if (!l) return null;
  const obrig = l.filter(d => d.nivel === 'O' && !d.na);
  return { total: obrig.length, ok: obrig.filter(d => d.ok).length };
}
const UNIDADES = ['un', 'm²', 'm', 'm³', 'kg', 'sc', 'L', 'cx', 'vb'];

// Materiais que a IA consegue conferir contra as medidas do projeto
const MATERIAIS = {
  piso: { nome: 'Piso / porcelanato', un: 'm²' },
  revestimento: { nome: 'Revestimento de parede', un: 'm²' },
  tinta: { nome: 'Tinta', un: 'L' },
  argamassa: { nome: 'Argamassa colante', un: 'sc' },
  rejunte: { nome: 'Rejunte', un: 'kg' },
};

const ETAPAS_PADRAO = [
  ['Serviços preliminares', 4, 3], ['Fundação', 12, 6], ['Estrutura', 17, 8], ['Alvenaria', 11, 6],
  ['Cobertura', 9, 4], ['Instalações elétricas', 8, 6], ['Instalações hidráulicas', 8, 6],
  ['Revestimentos', 11, 6], ['Pisos', 8, 4], ['Pintura', 6, 3], ['Esquadrias e acabamento final', 6, 4],
];
// Cria as etapas padrão dividindo o orçamento e o prazo da obra
function etapasPadrao(orcamento, inicio, prazo) {
  const totSem = sum(ETAPAS_PADRAO, e => e[2]);
  const durTotal = inicio && prazo ? Math.max(30, dias(inicio, prazo)) : totSem * 7;
  let cursor = inicio || hoje();
  return ETAPAS_PADRAO.map(([nome, peso, sem], i) => {
    const dur = Math.round(durTotal * sem / totSem);
    // etapas se sobrepõem um pouco, como numa obra real
    const ini = i === 0 ? cursor : addDias(cursor, -Math.round(dur * 0.3));
    const fim = addDias(ini, dur);
    cursor = fim;
    const custo = Math.round((+orcamento || 0) * peso / 100);
    return { nome, peso, progresso: 0, custoMaterial: Math.round(custo * 0.55), custoMao: custo - Math.round(custo * 0.55), custoPrevisto: custo, ordem: i, inicio: ini, fim };
  });
}

// O que o dono da obra deve conferir em cada etapa
const CHECKLIST_PADRAO = {
  'Serviços preliminares': ['Alvará e ART/RRT emitidos antes do início', 'Terreno limpo e gabarito conferido com o projeto', 'Ligação provisória de água e luz', 'Placa da obra com o responsável técnico'],
  'Fundação': ['Posição e medidas das sapatas/estacas conforme o projeto', 'Ferragem conferida antes da concretagem', 'Impermeabilização das vigas baldrame', 'Nota fiscal do concreto com a resistência (fck) do projeto'],
  'Estrutura': ['Pilares no prumo e alinhados', 'Formas travadas e escoradas antes de concretar', 'Ferragem conferida antes de cada concretagem', 'Cura do concreto (molhar por 7 dias)'],
  'Alvenaria': ['Paredes no prumo e no esquadro', 'Vergas e contravergas em portas e janelas', 'Amarração entre paredes e pilares', 'Vãos de portas e janelas nas medidas do projeto'],
  'Cobertura': ['Inclinação do telhado conforme o projeto', 'Madeiramento tratado e sem trincas', 'Calhas e rufos sem vazamento (teste com água)', 'Telhas alinhadas e fixadas'],
  'Instalações elétricas': ['Tomadas e pontos conforme o projeto', 'Bitola dos fios conforme o projeto', 'Quadro com disjuntores identificados e DR', 'Aterramento instalado'],
  'Instalações hidráulicas': ['Teste de pressão antes de fechar as paredes', 'Caimento dos ralos e do esgoto', 'Registros de cada ambiente funcionando', 'Caixa d’água com tampa e boia'],
  'Revestimentos': ['Impermeabilização das áreas molhadas testada (48 h com água)', 'Peças sem som oco (teste de batida)', 'Juntas alinhadas e rejuntadas', 'Recortes bem acabados em tomadas e registros'],
  'Pisos': ['Contrapiso nivelado e com caimento nas áreas molhadas', 'Peças sem som oco', 'Rodapés instalados', 'Sobra de peças guardada para manutenção'],
  'Pintura': ['Paredes lixadas antes da tinta', 'Cor e marca conforme o combinado', 'Número de demãos conforme o contrato', 'Sem manchas ou escorridos'],
  'Esquadrias e acabamento final': ['Portas e janelas abrindo sem esforço', 'Vedação das janelas (teste com água)', 'Louças e metais sem vazamento', 'Limpeza final, chaves e manuais entregues'],
};

/* ===== Obra de exemplo para demonstração ===== */
function exemplo() {
  const pesos = [5, 12, 18, 12, 10, 8, 8, 12, 7, 5, 3];
  const prog = [100, 100, 90, 70, 30, 25, 25, 5, 0, 0, 0];
  const prev = [12000, 40000, 60000, 38000, 30000, 22000, 20000, 45000, 30000, 18000, 35000];
  const datas = [['2026-08-01', '2026-08-15'], ['2026-08-10', '2026-09-10'], ['2026-09-05', '2026-10-15'], ['2026-10-01', '2026-11-20'],
    ['2026-11-01', '2026-12-10'], ['2026-11-01', '2026-12-20'], ['2026-11-01', '2026-12-20'], ['2026-12-01', '2027-01-15'],
    ['2027-01-05', '2027-02-01'], ['2027-01-20', '2027-02-15'], ['2027-02-01', '2027-02-28']];
  const nomes = ETAPAS_PADRAO.map(e => e[0]);
  const etapas = nomes.map((nome, i) => ({ id: 'e' + i, nome, peso: pesos[i], progresso: prog[i], custoPrevisto: prev[i],
    custoMaterial: Math.round(prev[i] * 0.55), custoMao: prev[i] - Math.round(prev[i] * 0.55), ordem: i, inicio: datas[i][0], fim: datas[i][1] }));
  const g = (data, descricao, categoria, etapa, valor, material, quantidade) =>
    ({ id: uid(), data, descricao, categoria, etapaId: 'e' + etapa, valor, material: material || '', quantidade: quantidade || '', arquivo: '' });
  const amb = (nome, comp, larg, aberturas, revest, acabPiso, acabParede) =>
    ({ id: uid(), nome, comp, larg, pe: 2.8, aberturas, revest, acabPiso, acabParede });
  const pg = (data, valor, forma, descricao, contratadoId) => ({ id: uid(), data, valor, forma, descricao, contratadoId, arquivo: '' });
  const ck = (etapa, i, status, observacao = '') => ({ id: uid(), etapaId: 'e' + etapa, item: CHECKLIST_PADRAO[nomes[etapa]][i], status, observacao, fotos: [], data: status === 'pendente' ? '' : '2026-11-20' });
  const it = (descricao, un, qtd, unit) => ({ descricao, un, qtd, unit });
  const dia = (data, tipo, texto, extra = {}) => ({ id: uid(), data, tipo, texto, fotos: [], status: '', contratadoId: '', prazo: '', ...extra });
  const compra = (item, quantidade, un, etapa, status, extra = {}) => ({ id: uid(), item, quantidade, un, etapaId: 'e' + etapa, status, fornecedor: '', valor: 0, frete: 0, condicoes: '', previsao: '', entregueEm: '', arquivo: '', ...extra });
  return {
    id: 'demo', nome: 'Casa Jardim das Flores',
    endereco: 'Rua das Acácias, 120 — Jardim das Flores', inicio: '2026-08-01', prazo: '2027-02-28',
    orcamento: 400000, taxaAdm: 0, construtor: 'Construtora Exemplo', projetoPdf: '', memorial: '',
    plano: { tipoObra: 'construcao', condominio: false, areaTerreno: 300, areaConstruida: 110, padrao: 'normal', sistema: 'Alvenaria convencional',
      recursosProprios: 250000, financiamento: 150000, banco: 'Caixa', reservaPct: 10 },
    etapas,
    ambientes: [
      amb('Sala', 5, 4, 7, 0, 'Porcelanato 60x60', 'Pintura acrílica'),
      amb('Cozinha', 4, 3.5, 3, 8, 'Porcelanato 60x60', 'Revestimento até 1,5 m'),
      amb('Quarto 1', 4, 3.5, 4, 0, 'Porcelanato 60x60', 'Pintura acrílica'),
      amb('Quarto 2', 3.5, 3, 4, 0, 'Porcelanato 60x60', 'Pintura acrílica'),
      amb('Suíte', 4, 4, 5, 0, 'Porcelanato 60x60', 'Pintura acrílica'),
      amb('Banheiro social', 2.5, 2, 2, 20, 'Porcelanato 60x60', 'Revestimento até o teto'),
      amb('Banheiro suíte', 2.5, 2, 2, 20, 'Porcelanato 60x60', 'Revestimento até o teto'),
      amb('Área de serviço', 3, 2, 2, 10, 'Porcelanato 60x60', 'Revestimento até 1,5 m'),
    ],
    gastos: [
      g('2026-08-03', 'Limpeza do terreno e gabarito', 'Mão de obra', 0, 4800),
      g('2026-08-05', 'Projetos e ART', 'Taxas e projetos', 0, 6500),
      g('2026-08-12', 'Concreto usinado da fundação', 'Material', 1, 9900),
      g('2026-08-14', 'Aço da fundação', 'Material', 1, 8700),
      g('2026-08-20', 'Mão de obra fundação', 'Mão de obra', 1, 14000),
      g('2026-09-05', 'Locação de escavadeira', 'Equipamentos', 1, 3200),
      g('2026-09-10', 'Concreto e aço da estrutura', 'Material', 2, 31000),
      g('2026-09-30', 'Mão de obra estrutura', 'Mão de obra', 2, 26000),
      g('2026-10-02', 'Formas e escoramento', 'Equipamentos', 2, 5400),
      g('2026-10-10', 'Blocos cerâmicos', 'Material', 3, 12600),
      g('2026-10-12', 'Cimento (180 sacos)', 'Material', 3, 6480),
      g('2026-10-25', 'Mão de obra alvenaria', 'Mão de obra', 3, 18000),
      g('2026-11-05', 'Madeiramento do telhado', 'Material', 4, 14500),
      g('2026-11-08', 'Fios e eletrodutos', 'Material', 5, 7800),
      g('2026-11-10', 'Tubos e conexões', 'Material', 6, 6900),
      g('2026-11-18', 'Porcelanato 60x60', 'Material', 8, 11200, 'piso', 140),
      g('2026-11-20', 'Tinta acrílica', 'Material', 9, 1980, 'tinta', 72),
      g('2026-11-25', 'Mão de obra cobertura', 'Mão de obra', 4, 9000),
      g('2026-12-01', 'Mão de obra instalações', 'Mão de obra', 5, 8500),
    ],
    contratados: [
      { id: 'c1', tipo: 'Construtor', nome: 'Construtora Exemplo', servico: 'Obra completa (material e mão de obra)', telefone: '(11) 90000-0000', valorCombinado: 330000, observacao: 'Pagamento mensal conforme medição.', arquivo: '',
        aditivos: [{ data: '2026-10-20', descricao: 'Muro de divisa', valor: 12000 }] },
      { id: 'c2', tipo: 'Eletricista', nome: 'Elétrica Silva', servico: 'Instalações elétricas (mão de obra)', telefone: '(11) 91111-0000', valorCombinado: 18000, observacao: '', arquivo: '', aditivos: [] },
      { id: 'c3', tipo: 'Engenheiro', nome: 'Eng. Paula Reis', servico: 'Projeto estrutural e ART', telefone: '(11) 92222-0000', valorCombinado: 6500, observacao: '', arquivo: '', aditivos: [] },
    ],
    pagamentos: [
      pg('2026-08-01', 60000, 'PIX', 'Entrada', 'c1'),
      pg('2026-08-05', 6500, 'PIX', 'Projeto estrutural e ART', 'c3'),
      pg('2026-09-01', 50000, 'Transferência', 'Parcela 2', 'c1'),
      pg('2026-10-01', 50000, 'Transferência', 'Parcela 3', 'c1'),
      pg('2026-11-01', 50000, 'PIX', 'Parcela 4', 'c1'),
      pg('2026-11-10', 6000, 'PIX', '1ª parcela elétrica', 'c2'),
      pg('2026-12-01', 30000, 'PIX', 'Parcela 5', 'c1'),
    ],
    contas: [
      { id: uid(), descricao: '2ª parcela elétrica', favorecido: 'Elétrica Silva', contratadoId: 'c2', valor: 6000, vencimento: addDias(hoje(), -3), linhaDigitavel: '', arquivo: '', status: 'aberto', pagoEm: '' },
      { id: uid(), descricao: 'Parcela 6', favorecido: 'Construtora Exemplo', contratadoId: 'c1', valor: 50000, vencimento: addDias(hoje(), 4), linhaDigitavel: '', arquivo: '', status: 'aberto', pagoEm: '' },
      { id: uid(), descricao: 'Esquadrias de alumínio (sinal)', favorecido: 'Vidraçaria Central', contratadoId: '', valor: 8500, vencimento: addDias(hoje(), 20), linhaDigitavel: '', arquivo: '', status: 'aberto', pagoEm: '' },
      { id: uid(), descricao: 'Parcela 7', favorecido: 'Construtora Exemplo', contratadoId: 'c1', valor: 50000, vencimento: addDias(hoje(), 34), linhaDigitavel: '', arquivo: '', status: 'aberto', pagoEm: '' },
    ],
    checklist: [
      ck(0, 0, 'ok'), ck(0, 1, 'ok'), ck(0, 2, 'ok'), ck(0, 3, 'ok'),
      ck(1, 0, 'ok'), ck(1, 1, 'ok'), ck(1, 2, 'ok'), ck(1, 3, 'ok'),
      ck(2, 0, 'ok'), ck(2, 1, 'ok'), ck(2, 2, 'ok'), ck(2, 3, 'pendente'),
      ck(3, 0, 'problema', 'Fissura na parede da cozinha perto da janela.'), ck(3, 1, 'ok'), ck(3, 2, 'pendente'), ck(3, 3, 'pendente'),
    ],
    compras: [
      compra('Porcelanato 60x60', 100, 'm²', 8, 'entregue', { fornecedor: 'Casa do Piso', valor: 11200, previsao: '2026-11-18', entregueEm: '2026-11-18', condicoes: '3x sem juros' }),
      compra('Telhas cerâmicas', 2800, 'un', 4, 'comprado', { fornecedor: 'Cerâmica Boa Vista', valor: 6400, frete: 350, previsao: addDias(hoje(), -2), condicoes: 'À vista' }),
      compra('Revestimento de parede', 64, 'm²', 7, 'comprado', { fornecedor: 'Casa do Piso', valor: 4500, previsao: addDias(hoje(), 6), condicoes: '2x' }),
      compra('Argamassa colante AC-III', 40, 'sc', 7, 'cotar'),
      compra('Louças e metais', 1, 'vb', 10, 'cotar'),
    ],
    documentos: [
      { id: uid(), tipo: 'Contrato', nome: 'Contrato com a Construtora Exemplo', data: '2026-07-25', arquivo: '', observacao: '' },
      { id: uid(), tipo: 'Matrícula', nome: 'Matrícula do terreno', data: '2026-06-10', arquivo: '', observacao: '' },
      { id: uid(), tipo: 'Projeto', nome: 'Projeto arquitetônico aprovado', data: '2026-07-10', arquivo: '', observacao: '' },
      { id: uid(), tipo: 'Alvará', nome: 'Alvará de construção', data: '2026-07-20', arquivo: '', observacao: '' },
      { id: uid(), tipo: 'ART / RRT', nome: 'ART da engenheira responsável', data: '2026-07-22', arquivo: '', observacao: '' },
    ],
    orcamentos: [
      { id: uid(), fornecedor: 'Revestir Pisos', servico: 'Pisos e revestimentos', data: '2026-11-28', prazoDias: 35, valor: 0, frete: 0, condicoes: '30% de entrada + 3 parcelas', arquivo: '', observacao: '', status: 'recebido',
        itens: [it('Porcelanato piso 60x60 assentado', 'm²', 98, 165), it('Revestimento de parede assentado', 'm²', 62, 150), it('Rodapé porcelanato', 'm', 108, 28)] },
      { id: uid(), fornecedor: 'Casa & Piso', servico: 'Pisos e revestimentos', data: '2026-11-30', prazoDias: 25, valor: 0, frete: 600, condicoes: '50% de entrada + 50% no fim', arquivo: '', observacao: '', status: 'recebido',
        itens: [it('Porcelanato piso 60x60 assentado', 'm²', 130, 150), it('Revestimento de parede assentado', 'm²', 85, 140), it('Rodapé porcelanato', 'm', 150, 25)] },
      { id: uid(), fornecedor: 'Acabamentos JR', servico: 'Pisos e revestimentos', data: '2026-12-02', prazoDias: 40, valor: 0, frete: 0, condicoes: 'Pagamento por medição', arquivo: '', observacao: '', status: 'recebido',
        itens: [it('Porcelanato piso 60x60 assentado', 'm²', 96, 170), it('Revestimento de parede assentado', 'm²', 63, 155), it('Rodapé porcelanato', 'm', 110, 30)] },
    ],
    diario: [
      dia('2026-12-01', 'visita', 'Eletrodutos sendo passados nas paredes. Telhado com madeiramento 30% montado.'),
      dia('2026-11-20', 'decisao', 'Decidimos trocar o piso da área externa por porcelanato antiderrapante. O construtor vai mandar o valor do aditivo.'),
      dia('2026-11-18', 'evolucao', 'Chegou o porcelanato. Conferi a nota: 100 m².'),
      dia('2026-10-25', 'ocorrencia', 'Fissura na parede da cozinha, saindo do canto da janela. Pedir verga e reparo antes do reboco.', { status: 'aberta', contratadoId: 'c1', prazo: addDias(hoje(), -2) }),
      dia('2026-10-10', 'ocorrencia', 'Entulho acumulado na calçada. Vizinho reclamou.', { status: 'resolvida', contratadoId: 'c1', prazo: '2026-10-15' }),
      dia('2026-09-30', 'evolucao', 'Concretagem da laje concluída.'),
    ],
    historico: [
      ['2026-08-01', 0], ['2026-08-15', 4], ['2026-09-01', 10], ['2026-09-15', 17], ['2026-10-01', 24],
      ['2026-10-15', 30], ['2026-11-01', 37], ['2026-11-15', 43], ['2026-12-01', 49.2],
    ].map(([data, pct]) => ({ data, pct })),
  };
}

// Resposta simulada da IA (modo demonstração): medidas de um projeto e itens de um orçamento
function iaSimulada(tipo) {
  if (tipo === 'projeto') return {
    simulado: true,
    observacoes: 'Simulação: no modo demonstração a IA não lê o PDF de verdade.',
    ambientes: [
      { nome: 'Sala de estar', comp: 5.2, larg: 4, pe: 2.8, aberturas: 6.5, revest: 0, acabPiso: 'Porcelanato 80x80', acabParede: 'Pintura' },
      { nome: 'Cozinha', comp: 3.8, larg: 3, pe: 2.8, aberturas: 3, revest: 9, acabPiso: 'Porcelanato 60x60', acabParede: 'Revestimento 1,5 m' },
      { nome: 'Banheiro', comp: 2.4, larg: 1.8, pe: 2.6, aberturas: 1.8, revest: 18, acabPiso: 'Porcelanato 60x60', acabParede: 'Revestimento até o teto' },
    ],
  };
  return {
    simulado: true,
    observacoes: 'Simulação: no modo demonstração a IA não lê o PDF de verdade.',
    fornecedor: 'Empreiteiro (exemplo)', valorTotal: 0,
    itens: [
      { descricao: 'Porcelanato piso assentado', un: 'm²', qtd: 110, unit: 160 },
      { descricao: 'Pintura de paredes e teto', un: 'm²', qtd: 420, unit: 22 },
    ],
  };
}
