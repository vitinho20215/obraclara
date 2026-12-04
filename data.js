/* ===== Utilidades ===== */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v, d = 1) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: d });
const pctf = v => num(v, 1) + '%';
const uid = () => Math.random().toString(36).slice(2, 10);
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const D = s => new Date(s + 'T12:00:00');
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hoje = () => iso(new Date());
const fdata = s => (s ? D(s).toLocaleDateString('pt-BR') : '—');
const dias = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const addDias = (s, n) => iso(new Date(D(s).getTime() + n * 864e5));

const CATEGORIAS = ['Material', 'Mão de obra', 'Equipamentos', 'Taxas e projetos', 'Outros'];
const FORMAS_PGTO = ['PIX', 'Transferência', 'Boleto', 'Cartão', 'Dinheiro', 'Cheque'];

// Materiais que a IA consegue conferir contra as medidas do projeto
const MATERIAIS = {
  piso: { nome: 'Piso / porcelanato', un: 'm²' },
  revestimento: { nome: 'Revestimento de parede', un: 'm²' },
  tinta: { nome: 'Tinta', un: 'L' },
  argamassa: { nome: 'Argamassa colante', un: 'sacos 20kg' },
  rejunte: { nome: 'Rejunte', un: 'kg' },
};

const ETAPAS_PADRAO = [
  ['Serviços preliminares', 4], ['Fundação', 12], ['Estrutura', 17], ['Alvenaria', 11],
  ['Cobertura', 9], ['Instalações elétricas', 8], ['Instalações hidráulicas', 8],
  ['Revestimentos', 11], ['Pisos', 8], ['Pintura', 6], ['Esquadrias e acabamento final', 6],
];

// Código de acesso que o construtor envia ao cliente (difícil de adivinhar)
function gerarCodigo(nome) {
  const base = (nome || 'OBRA').normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'OBRA';
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return base + '-' + [...crypto.getRandomValues(new Uint32Array(6))].map(x => abc[x % abc.length]).join('');
}
function etapasPadrao(orcamento) {
  return ETAPAS_PADRAO.map(([nome, peso], i) => ({ nome, peso, progresso: 0, custoPrevisto: Math.round((+orcamento || 0) * peso / 100), ordem: i }));
}

/* ===== Obra de exemplo para demonstração ===== */
function exemplo() {
  const pesos = [5, 12, 18, 12, 10, 8, 8, 12, 7, 5, 3];
  const prog = [100, 100, 90, 70, 30, 25, 25, 5, 0, 0, 0];
  const prev = [12000, 40000, 60000, 38000, 30000, 22000, 20000, 45000, 30000, 18000, 35000];
  const nomes = ['Serviços preliminares', 'Fundação', 'Estrutura', 'Alvenaria', 'Cobertura', 'Instalações elétricas',
    'Instalações hidráulicas', 'Revestimentos', 'Pisos', 'Pintura', 'Esquadrias e acabamento final'];
  const etapas = nomes.map((nome, i) => ({ id: 'e' + i, nome, peso: pesos[i], progresso: prog[i], custoPrevisto: prev[i], ordem: i }));
  const g = (data, descricao, categoria, etapa, valor, material, quantidade) =>
    ({ id: uid(), data, descricao, categoria, etapaId: 'e' + etapa, valor, material: material || '', quantidade: quantidade || '' });
  const amb = (nome, comp, larg, aberturas, revest, acabPiso, acabParede) =>
    ({ id: uid(), nome, comp, larg, pe: 2.8, aberturas, revest, acabPiso, acabParede });
  return {
    id: 'demo', codigo: 'CASA-2026', nome: 'Casa Jardim das Flores', cliente: 'Ana Souza',
    endereco: 'Rua das Acácias, 120 — Jardim das Flores', inicio: '2026-08-01', prazo: '2027-02-28',
    orcamento: 350000, taxaAdm: 10, construtor: 'Construtora Exemplo',
    memorial: 'Casa térrea de 3 quartos (1 suíte), estrutura em concreto armado, alvenaria de bloco cerâmico, telhado cerâmico.',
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
      g('2026-08-12', 'Concreto usinado fundação (18 m³)', 'Material', 1, 9900),
      g('2026-08-14', 'Aço CA-50 fundação', 'Material', 1, 8700),
      g('2026-08-20', 'Mão de obra fundação', 'Mão de obra', 1, 14000),
      g('2026-09-05', 'Locação de escavadeira', 'Equipamentos', 1, 3200),
      g('2026-09-10', 'Concreto e aço da estrutura', 'Material', 2, 31000),
      g('2026-09-30', 'Mão de obra estrutura', 'Mão de obra', 2, 26000),
      g('2026-10-02', 'Formas e escoramento (locação)', 'Equipamentos', 2, 5400),
      g('2026-10-10', 'Blocos cerâmicos (9.000 un)', 'Material', 3, 12600),
      g('2026-10-12', 'Cimento (180 sacos)', 'Material', 3, 6480),
      g('2026-10-25', 'Mão de obra alvenaria', 'Mão de obra', 3, 18000),
      g('2026-11-05', 'Madeiramento do telhado', 'Material', 4, 14500),
      g('2026-11-08', 'Fios e eletrodutos', 'Material', 5, 7800),
      g('2026-11-10', 'Tubos e conexões', 'Material', 6, 6900),
      g('2026-11-18', 'Porcelanato 60x60', 'Material', 8, 11200, 'piso', 140),
      g('2026-11-20', 'Tinta acrílica premium', 'Material', 9, 1980, 'tinta', 72),
      g('2026-11-25', 'Mão de obra cobertura', 'Mão de obra', 4, 9000),
      g('2026-12-01', 'Mão de obra instalações', 'Mão de obra', 5, 8500),
    ],
    pagamentos: [
      { id: uid(), data: '2026-08-01', valor: 60000, forma: 'PIX', descricao: 'Entrada' },
      { id: uid(), data: '2026-09-01', valor: 50000, forma: 'Transferência', descricao: 'Parcela 2' },
      { id: uid(), data: '2026-10-01', valor: 50000, forma: 'Transferência', descricao: 'Parcela 3' },
      { id: uid(), data: '2026-11-01', valor: 50000, forma: 'PIX', descricao: 'Parcela 4' },
      { id: uid(), data: '2026-12-01', valor: 30000, forma: 'PIX', descricao: 'Parcela 5' },
    ],
    diario: [
      { id: uid(), data: '2026-12-01', texto: 'Iniciada a passagem de eletrodutos nas paredes. Telhado com madeiramento 30% montado.' },
      { id: uid(), data: '2026-11-18', texto: 'Recebido o porcelanato da sala, quartos e áreas molhadas.' },
      { id: uid(), data: '2026-10-25', texto: 'Alvenaria do pavimento térreo quase finalizada. Faltam as platibandas.' },
      { id: uid(), data: '2026-09-30', texto: 'Concretagem da laje concluída.' },
    ],
    historico: [
      ['2026-08-01', 0], ['2026-08-15', 4], ['2026-09-01', 10], ['2026-09-15', 17], ['2026-10-01', 24],
      ['2026-10-15', 30], ['2026-11-01', 37], ['2026-11-15', 43], ['2026-12-01', 49.2],
    ].map(([data, pct]) => ({ data, pct })),
  };
}

/* ===== Dados de exemplo do construtor e orçamentos (modo demonstração) ===== */
function empresaExemplo() {
  return {
    nome: 'Construtora Exemplo Ltda', documento: '00.000.000/0001-00', telefone: '(11) 90000-0000',
    email: 'contato@example.com', endereco: 'Av. Exemplo, 1000 — São Paulo/SP',
    banco: 'Banco Exemplo (000)', agencia: '0001', conta: '12345-6', tipoConta: 'Corrente',
    titular: 'Construtora Exemplo Ltda', titularDoc: '00.000.000/0001-00',
    pixTipo: 'email', pixChave: 'pix@example.com', pixNome: 'Construtora Exemplo', pixCidade: 'Sao Paulo',
    validadePadrao: 15, taxaAdmPadrao: 10,
    condicoesPadrao: 'Entrada de 20% na assinatura do contrato e o restante em parcelas mensais conforme o andamento da obra.',
    observacoesPadrao: 'Não inclui projetos de prefeitura, ligações definitivas de água e energia e móveis planejados.',
  };
}

function orcamentosExemplo(construtorId) {
  const it = (grupo, descricao, un, qtd, unit) => ({ grupo, descricao, un, qtd, unit });
  const e = empresaExemplo();
  return [
    {
      id: 'orc-demo-1', construtorId, numero: '2026-002', status: 'enviado', obraId: '',
      criadoEm: '2026-11-25T10:00:00Z', data: '2026-11-25', validade: 15, prazoExecucao: 30,
      cliente: 'Carlos Lima', clienteTelefone: '(11) 98888-0000', clienteEmail: '',
      titulo: 'Reforma do banheiro social', endereco: 'Rua dos Ipês, 45 — Centro',
      itens: [
        it('Demolição', 'Retirada de revestimentos e louças', 'vb', 1, 1800),
        it('Instalações hidráulicas', 'Troca de tubulação de água fria e esgoto', 'vb', 1, 2400),
        it('Revestimentos', 'Porcelanato parede 30x60 (material + mão de obra)', 'm²', 22, 165),
        it('Pisos', 'Porcelanato piso 60x60 (material + mão de obra)', 'm²', 5, 180),
        it('Acabamento', 'Louças, metais e box de vidro', 'vb', 1, 4200),
      ],
      taxaAdm: 10, desconto: 500, condicoes: '50% de entrada e 50% na entrega.', observacoes: e.observacoesPadrao,
    },
    {
      id: 'orc-demo-2', construtorId, numero: '2026-001', status: 'aprovado', obraId: 'demo',
      criadoEm: '2026-07-10T10:00:00Z', data: '2026-07-10', validade: 15, prazoExecucao: 210,
      cliente: 'Ana Souza', clienteTelefone: '', clienteEmail: '',
      titulo: 'Casa Jardim das Flores', endereco: 'Rua das Acácias, 120 — Jardim das Flores',
      itens: [
        it('Serviços preliminares', 'Limpeza, gabarito, projetos e ART', 'vb', 1, 12000),
        it('Fundação', 'Fundação em sapatas e vigas baldrame', 'vb', 1, 40000),
        it('Estrutura', 'Pilares, vigas e laje em concreto armado', 'vb', 1, 60000),
        it('Alvenaria', 'Alvenaria em bloco cerâmico', 'm²', 380, 100),
        it('Cobertura', 'Madeiramento e telhado cerâmico', 'm²', 120, 250),
        it('Instalações', 'Elétrica e hidráulica completas', 'vb', 1, 42000),
        it('Acabamentos', 'Revestimentos, pisos, pintura e esquadrias', 'vb', 1, 128000),
      ],
      taxaAdm: 10, desconto: 0, condicoes: e.condicoesPadrao, observacoes: e.observacoesPadrao,
    },
  ];
}
