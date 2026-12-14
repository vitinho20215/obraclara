/* =====================================================================
   Formulários (abertos em janela). Cada um diz:
   titulo, campos, e opcionalmente transformar / validar / salvar / depois.
   Sem "salvar", grava direto na lista indicada em "lista".
   ===================================================================== */
const optsEtapas = o => o.etapas.map(e => [e.id, e.nome]);
const optsProf = o => o.contratados.map(c => [c.id, c.nome]);
const addMeses = (s, n) => { const d = D(s); const dia = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() !== dia) d.setDate(0); return iso(d); };

function checklistDe(o, etapas) {
  return etapas.flatMap(e => (CHECKLIST_PADRAO[e.nome] || []).filter(it => !o.checklist.some(c => c.etapaId === e.id && c.item === it))
    .map(item => ({ etapaId: e.id, item, status: 'pendente', observacao: '', fotos: [], data: '' })));
}

const FORMS = {
  /* ----- 01 Planejamento ----- */
  obra: {
    montar: o => ({
      titulo: o ? 'Dados da obra' : 'Nova obra',
      campos: [
        { n: 'nome', l: 'Nome da obra', req: true, val: o && o.nome, ph: 'Ex.: Minha casa' },
        { n: 'endereco', l: 'Endereço', cheio: true, val: o && o.endereco },
        { n: 'inicio', l: 'Início', t: 'data', req: true, val: o ? o.inicio : hoje() },
        { n: 'prazo', l: 'Entrega prevista', t: 'data', req: true, val: o && o.prazo },
        ...(o ? [] : [
          { n: 'tipoObra', l: 'Tipo de obra', t: 'select', opts: TIPOS_OBRA.map(t => [t[0], t[1]]), req: true, dica: 'Define quais documentos a obra precisa.' },
          { n: 'orcamento', l: 'Quanto pretende investir (R$)', t: 'moeda', dica: 'Pode ajustar depois.' },
          { n: 'padrao', l: 'Já criar as etapas de uma obra comum, com datas e o que conferir em cada uma', t: 'check', val: true, cheio: true },
        ]),
      ],
      validar: d => d.prazo && d.inicio && d.prazo <= d.inicio ? 'A entrega precisa ser depois do início.' : '',
    }),
    async salvar(o, d) {
      const campos = { nome: d.nome, endereco: d.endereco, inicio: d.inicio, prazo: d.prazo };
      if (o) { await store.salvarObra(o.id, campos); return o.id; }
      const id = await store.criarObra({ ...campos, orcamento: +d.orcamento || 0, taxaAdm: 0, plano: { reservaPct: 10, tipoObra: d.tipoObra } }, d.padrao);
      if (d.padrao) { await store.recarregar(); const n = obra(id); if (n) await store.inserirVarios(id, 'checklist', checklistDe(n, n.etapas)); }
      return id;
    },
    irPara: (id, o) => o ? '' : `obra/${id}/planejamento`,
  },
  plano: {
    montar: o => {
      const p = o.plano || {};
      return {
        titulo: 'Terreno e construção',
        campos: [
          { n: 'tipoObra', l: 'Tipo de obra', t: 'select', opts: TIPOS_OBRA.map(t => [t[0], t[1]]), val: p.tipoObra, dica: 'Define quais documentos a obra precisa.' },
          { n: 'condominio', l: 'A obra fica em condomínio ou prédio', t: 'check', val: p.condominio },
          { n: 'areaTerreno', l: 'Área do terreno (m²)', t: 'num', val: p.areaTerreno },
          { n: 'areaConstruida', l: 'Área a construir (m²)', t: 'num', val: p.areaConstruida },
          { n: 'padrao', l: 'Padrão de acabamento', t: 'select', opts: PADROES, val: p.padrao, dica: 'Simples, médio ou alto: muda o custo por m².' },
          { n: 'sistema', l: 'Sistema construtivo', t: 'select', opts: SISTEMAS, val: p.sistema, dica: 'Na dúvida, "Alvenaria convencional" (tijolo e concreto).' },
        ],
      };
    },
    salvar: (o, d) => store.salvarObra(o.id, { plano: { ...o.plano, ...d } }),
    msg: 'Planejamento salvo',
  },
  recursos: {
    montar: o => {
      const p = o.plano || {};
      return {
        titulo: 'Recursos para a obra',
        campos: [
          { n: 'recursosProprios', l: 'Recursos próprios (R$)', t: 'moeda', val: p.recursosProprios },
          { n: 'financiamento', l: 'Financiamento (R$)', t: 'moeda', val: p.financiamento },
          { n: 'banco', l: 'Banco do financiamento', val: p.banco, cheio: true },
          { n: 'usarLimite', l: 'Usar a soma como limite de investimento', t: 'check', val: true, cheio: true },
        ],
      };
    },
    salvar(o, d) {
      const { usarLimite, ...r } = d, soma = (+r.recursosProprios || 0) + (+r.financiamento || 0);
      return store.salvarObra(o.id, { plano: { ...o.plano, ...r }, ...(usarLimite && soma ? { orcamento: soma } : {}) });
    },
    msg: 'Recursos salvos',
  },
  projeto: {
    montar: () => ({
      titulo: 'Projeto em PDF',
      intro: 'Envie a planta com as medidas (até 10 MB). Depois clique em "Ler medidas com a IA".',
      campos: [{ n: 'arquivo', l: 'Arquivo do projeto', t: 'arquivo', accept: 'application/pdf', req: false }],
      botao: 'Enviar',
    }),
    async salvar(o, d, item, form) {
      const arq = form.querySelector('input[name=arquivo]').files[0];
      if (!arq || arq.type !== 'application/pdf') throw new Error('Escolha o projeto em PDF.');
      const antigo = o.projetoPdf;
      const caminho = await enviarArquivoDoForm(form, o.id, 'projeto');
      await store.salvarObra(o.id, { projetoPdf: caminho });
      if (antigo) await store.removerArquivos([antigo]);
    },
    msg: 'Projeto enviado',
  },
  ambiente: {
    lista: 'ambientes',
    montar: () => ({
      titulo: 'Cômodo',
      campos: [
        { n: 'nome', l: 'Nome', req: true, ph: 'Ex.: Sala', cheio: true },
        { n: 'comp', l: 'Comprimento (m)', t: 'num', req: true },
        { n: 'larg', l: 'Largura (m)', t: 'num', req: true },
        { n: 'pe', l: 'Pé-direito (m)', t: 'num', val: 2.8, dica: 'Altura do chão ao teto.' },
        { n: 'aberturas', l: 'Portas e janelas (m²)', t: 'num', val: 0 },
        { n: 'revest', l: 'Parede com revestimento (m²)', t: 'num', val: 0, dica: 'Azulejo em banheiro, cozinha…' },
        { n: 'acabPiso', l: 'Piso', ph: 'Ex.: Porcelanato 60x60' },
        { n: 'acabParede', l: 'Parede', ph: 'Ex.: Pintura' },
      ],
    }),
  },

  /* ----- 02 Orçamento ----- */
  limite: {
    montar: o => {
      const p = o.plano || {};
      return {
        titulo: 'Limite e reserva',
        campos: [
          { n: 'orcamento', l: 'Limite de investimento (R$)', t: 'moeda', req: true, val: o.orcamento, dica: 'O máximo que você pode gastar na obra.' },
          { n: 'reservaPct', l: 'Reserva para imprevistos (%)', t: 'num', val: p.reservaPct ?? 10, dica: 'O recomendado é entre 10% e 15%.' },
          { n: 'valorM2', l: 'Custo por m² da estimativa (R$)', t: 'moeda', val: p.valorM2, dica: `Vazio = referência do padrão (${brl0(CUB_REF[p.padrao] || CUB_REF.normal)}/m²).`, cheio: true },
        ],
      };
    },
    salvar: (o, d) => store.salvarObra(o.id, { orcamento: +d.orcamento || 0, plano: { ...o.plano, reservaPct: d.reservaPct === '' ? 10 : d.reservaPct, valorM2: d.valorM2 } }),
  },
  etapa: {
    lista: 'etapas',
    montar: o => ({
      titulo: 'Etapa',
      campos: [
        { n: 'nome', l: 'Nome da etapa', req: true, cheio: true },
        { n: 'inicio', l: 'Começa em', t: 'data' },
        { n: 'fim', l: 'Termina em', t: 'data' },
        { n: 'custoMaterial', l: 'Custo de material (R$)', t: 'moeda' },
        { n: 'custoMao', l: 'Custo de mão de obra (R$)', t: 'moeda' },
        { n: 'peso', l: 'Peso no andamento geral', t: 'num', val: 5, dica: 'Quanto maior, mais esta etapa conta no % da obra.' },
      ],
      padrao: { progresso: 0, ordem: o.etapas.length },
      validar: d => d.inicio && d.fim && d.fim < d.inicio ? 'O fim precisa ser depois do início.' : '',
    }),
    transformar: d => ({ ...d, peso: +d.peso || 1, custoMaterial: +d.custoMaterial || 0, custoMao: +d.custoMao || 0, custoPrevisto: (+d.custoMaterial || 0) + (+d.custoMao || 0) }),
    async depois(o, d, item) { await store.salvarHistorico(o.id, hoje(), Math.round(progressoGeral({ etapas: item ? o.etapas.map(e => e.id === item.id ? { ...e, ...d } : e) : [...o.etapas, { ...d, progresso: 0 }] }) * 10) / 10); },
  },

  /* ----- 03 Financeiro ----- */
  conta: {
    lista: 'contas',
    montar: (o, item) => ({
      titulo: item ? 'Conta a pagar' : 'Nova conta a pagar',
      campos: [
        { n: 'linhaDigitavel', l: 'Código do boleto', dica: 'Cole os números: valor e vencimento se preenchem sozinhos.', cheio: true, attrs: 'inputmode="numeric" autocomplete="off"' },
        { n: 'descricao', l: 'Descrição', req: true, ph: 'Ex.: Parcela 6', cheio: true },
        { n: 'valor', l: 'Valor (R$)', t: 'moeda', req: true },
        { n: 'vencimento', l: 'Vencimento', t: 'data', req: true },
        { n: 'contratadoId', l: 'Para quem', t: 'select', opts: optsProf(o), vazio: 'Outro' },
        { n: 'favorecido', l: 'Ou nome de quem recebe', ph: 'Loja, fornecedor…' },
        ...(item ? [] : [{ n: 'parcelas', l: 'Número de parcelas', t: 'num', val: 1, min: 1, step: 1, dica: 'Mais de 1 cria uma conta por mês.' }]),
        { n: 'arquivo', l: 'Boleto (PDF ou foto)', t: 'arquivo' },
      ],
      padrao: { status: 'aberto', pagoEm: '' },
      pasta: 'contas',
      aoAbrir(el) {
        const inp = el.querySelector('#f-linhaDigitavel'), d = el.querySelector('#f-linhaDigitavel-d');
        inp.addEventListener('input', () => {
          const an = analisarLinha(inp.value);
          if (!an.ok) { d.innerHTML = an.erro ? `<span class="erro-campo">${esc(an.erro)}</span>` : 'Cole os números: valor e vencimento se preenchem sozinhos.'; return; }
          d.innerHTML = `<span class="ok-campo">✓ Código conferido</span>`;
          if (an.valor) el.querySelector('#f-valor').value = an.valor.toFixed(2);
          if (an.vencimento) el.querySelector('#f-vencimento').value = an.vencimento;
        });
      },
      validar: d => d.linhaDigitavel && !analisarLinha(d.linhaDigitavel).ok ? 'O código do boleto não confere. Corrija ou apague.' : '',
    }),
    transformar: d => ({ ...d, linhaDigitavel: soDig(d.linhaDigitavel) }),
    async salvar(o, d, item, form) {
      const { parcelas, ...c } = d;
      if (!c.favorecido) c.favorecido = nomeContratado(o, c.contratadoId);
      const n = Math.max(1, Math.min(60, Math.round(+parcelas || 1)));
      if (item || n === 1) return salvarPadrao(o, c, item, form, this.montar(o, item), FORMS.conta);
      const arq = await enviarArquivoDoForm(form, o.id, 'contas');
      await store.inserirVarios(o.id, 'contas', Array.from({ length: n }, (_, i) => ({ ...c, descricao: `${c.descricao} (${i + 1}/${n})`, vencimento: addMeses(c.vencimento, i),
        linhaDigitavel: i ? '' : c.linhaDigitavel, arquivo: i ? '' : arq, status: 'aberto', pagoEm: '' })));
    },
  },
  pagarConta: {
    lista: 'contas',
    montar: (o, c) => ({
      titulo: `Pagar ${brl(c.valor)}`,
      intro: `${esc(c.descricao)}${c.favorecido ? ' · ' + esc(c.favorecido) : ''}. O pagamento entra no histórico${c.contratadoId ? ' do profissional' : ''}.`,
      campos: [
        { n: 'data', l: 'Data do pagamento', t: 'data', req: true, val: hoje() },
        { n: 'forma', l: 'Forma', t: 'select', opts: FORMAS_PGTO, vazio: false, val: c.linhaDigitavel ? 'Boleto' : 'PIX' },
        { n: 'arquivo', l: 'Comprovante', t: 'arquivo' },
      ],
      botao: 'Confirmar pagamento', excluir: false,
    }),
    async salvar(o, d, c, form) {
      const arq = await enviarArquivoDoForm(form, o.id, 'comprovantes');
      await store.alterar(o.id, 'contas', c.id, { status: 'pago', pagoEm: d.data });
      await store.inserir(o.id, 'pagamentos', { data: d.data, valor: +c.valor, forma: d.forma, descricao: c.descricao, contratadoId: c.contratadoId || '', arquivo: arq });
    },
    msg: 'Conta paga',
  },
  gasto: {
    lista: 'gastos',
    montar: o => ({
      titulo: 'Despesa',
      campos: [
        { n: 'descricao', l: 'O que foi', req: true, ph: 'Ex.: 50 sacos de cimento', cheio: true },
        { n: 'valor', l: 'Valor (R$)', t: 'moeda', req: true },
        { n: 'data', l: 'Data', t: 'data', req: true, val: hoje() },
        { n: 'categoria', l: 'Categoria', t: 'select', opts: CATEGORIAS, vazio: false, val: 'Material' },
        { n: 'etapaId', l: 'Etapa', t: 'select', opts: optsEtapas(o) },
        { n: 'material', l: 'Material (para conferir com o projeto)', t: 'select', opts: Object.entries(MATERIAIS).map(([k, m]) => [k, m.nome]), vazio: 'Outro' },
        { n: 'quantidade', l: 'Quantidade comprada', t: 'num' },
        { n: 'arquivo', l: 'Nota fiscal ou recibo', t: 'arquivo' },
      ],
      pasta: 'notas',
    }),
  },
  pagamento: {
    lista: 'pagamentos',
    montar: (o, item, x) => ({
      titulo: 'Pagamento feito',
      campos: [
        { n: 'valor', l: 'Valor (R$)', t: 'moeda', req: true },
        { n: 'data', l: 'Data', t: 'data', req: true, val: hoje() },
        { n: 'contratadoId', l: 'Para quem', t: 'select', opts: optsProf(o), vazio: 'Outro', val: x.contratado },
        { n: 'forma', l: 'Forma', t: 'select', opts: FORMAS_PGTO, vazio: false, val: 'PIX' },
        { n: 'descricao', l: 'Descrição', ph: 'Ex.: Parcela 3', cheio: true },
        { n: 'arquivo', l: 'Comprovante', t: 'arquivo' },
      ],
      pasta: 'comprovantes',
    }),
  },

  /* ----- 04 Cronograma ----- */
  avanco: {
    montar: (o, item, x) => {
      const e = o.etapas.find(k => k.id === x.etapa);
      return {
        titulo: `Avanço: ${esc(e.nome)}`,
        intro: 'Anexe fotos que mostrem o que já está pronto. A data e a hora da confirmação ficam registradas e não podem ser alteradas.',
        campos: [
          { n: 'pct', l: 'Quanto desta etapa está pronto (%)', t: 'num', req: true, step: 1, val: x.pct !== undefined ? x.pct : e.progresso, attrs: 'max="100"' },
          { n: 'fotos', l: 'Fotos que comprovam o avanço', t: 'fotos', obrig: true },
          { n: 'observacao', l: 'Observação', t: 'area', ph: 'Ex.: paredes do térreo levantadas; falta a cozinha.' },
        ],
        botao: 'Confirmar avanço',
        validar: d => d.pct < 0 || d.pct > 100 ? 'O percentual precisa ficar entre 0 e 100.' : !fotosEscolhidas.length ? 'Anexe pelo menos uma foto que comprove o avanço.' : '',
      };
    },
    async salvar(o, d, item, form, x) {
      const pct = Math.round(+d.pct);
      const fotos = await enviarFotos(o.id, 'avancos');
      try {
        await store.inserir(o.id, 'avancos', { etapaId: x.etapa, pct, fotos, observacao: d.observacao, confirmadoEm: new Date().toISOString() });
      } catch (err) { await store.removerArquivos(fotos); throw err; }
      await store.alterar(o.id, 'etapas', x.etapa, { progresso: pct });
      await store.salvarHistorico(o.id, hoje(), Math.round(progressoGeral({ etapas: o.etapas.map(k => k.id === x.etapa ? { ...k, progresso: pct } : k) }) * 10) / 10);
      etapaAberta = x.etapa; abaEtapa[x.etapa] = 'fotos';
    },
    msg: 'Avanço confirmado com fotos',
  },
  ckItem: {
    montar: (o, item, x) => ({ titulo: `O que conferir: ${esc(nomeEtapa(o, x.etapa))}`, campos: [{ n: 'item', l: 'Item', req: true, cheio: true, ph: 'Ex.: Tomadas na altura combinada' }] }),
    salvar: (o, d, item, f, x) => store.inserir(o.id, 'checklist', { etapaId: x.etapa, item: d.item, status: 'pendente', observacao: '', fotos: [], data: '' }),
  },
  ckProblema: {
    montar: (o, item, x) => {
      const c = o.checklist.find(k => k.id === x.ck);
      return {
        titulo: 'Registrar problema',
        intro: 'Vira uma ocorrência no Diário da obra, para você acompanhar até ser resolvida.',
        campos: [
          { n: 'texto', l: 'O que está errado', t: 'area', req: true, val: `${nomeEtapa(o, c.etapaId)}: ${c.item}. ` },
          { n: 'contratadoId', l: 'Quem deve resolver', t: 'select', opts: optsProf(o) },
          { n: 'prazo', l: 'Prazo para resolver', t: 'data', val: addDias(hoje(), 7) },
          { n: 'fotos', l: 'Fotos', t: 'fotos' },
        ],
      };
    },
    async salvar(o, d, item, form, x) {
      const fotos = await enviarFotos(o.id, 'diario');
      await store.alterar(o.id, 'checklist', x.ck, { status: 'problema', observacao: d.texto, data: hoje() });
      await store.inserir(o.id, 'diario', { data: hoje(), tipo: 'ocorrencia', texto: d.texto, fotos, status: 'aberta', contratadoId: d.contratadoId, prazo: d.prazo });
    },
    msg: 'Problema registrado no Diário',
  },

  /* ----- 05 Compras e cotações ----- */
  compra: {
    lista: 'compras',
    montar: (o, item) => ({
      titulo: 'Material',
      campos: [
        { n: 'item', l: 'Material', req: true, cheio: true, ph: 'Ex.: Cimento CP-II' },
        { n: 'quantidade', l: 'Quantidade', t: 'num', req: true },
        { n: 'un', l: 'Unidade', t: 'select', opts: UNIDADES, vazio: false, val: 'un' },
        { n: 'etapaId', l: 'Para qual etapa', t: 'select', opts: optsEtapas(o), cheio: true },
        ...(item && item.status !== 'cotar' ? [
          { n: 'fornecedor', l: 'Fornecedor' }, { n: 'valor', l: 'Valor (R$)', t: 'moeda' }, { n: 'frete', l: 'Frete (R$)', t: 'moeda' },
          { n: 'previsao', l: 'Previsão de entrega', t: 'data' }, { n: 'condicoes', l: 'Condições de pagamento', cheio: true },
          { n: 'status', l: 'Situação', t: 'select', opts: [['cotar', 'A cotar'], ['comprado', 'Comprado'], ['entregue', 'Entregue']], vazio: false },
        ] : []),
      ],
      padrao: { status: 'cotar', fornecedor: '', valor: 0, frete: 0, condicoes: '', previsao: '', entregueEm: '', arquivo: '' },
    }),
  },
  comprar: {
    lista: 'compras',
    montar: (o, x) => ({
      titulo: `Comprei: ${esc(x.item)}`,
      campos: [
        { n: 'fornecedor', l: 'Fornecedor', req: true, cheio: true },
        { n: 'valor', l: 'Valor dos materiais (R$)', t: 'moeda', req: true },
        { n: 'frete', l: 'Frete (R$)', t: 'moeda' },
        { n: 'previsao', l: 'Previsão de entrega', t: 'data', val: addDias(hoje(), 7) },
        { n: 'condicoes', l: 'Condições de pagamento', ph: 'Ex.: 3x sem juros' },
        { n: 'arquivo', l: 'Nota fiscal', t: 'arquivo' },
        { n: 'lancar', l: 'Lançar também nas despesas do Financeiro', t: 'check', val: true, cheio: true },
      ],
      excluir: false, pasta: 'notas', botao: 'Salvar compra',
    }),
    transformar: d => ({ ...d, status: 'comprado' }),
    async salvar(o, d, x, form) {
      const { lancar, ...c } = d;
      await salvarPadrao(o, c, x, form, this.montar(o, x), FORMS.comprar);
      if (lancar) await store.inserir(o.id, 'gastos', { data: hoje(), descricao: `${x.item} (${c.fornecedor})`, categoria: 'Material', etapaId: x.etapaId, valor: (+c.valor || 0) + (+c.frete || 0), material: '', quantidade: '', arquivo: '' });
    },
    msg: 'Compra registrada',
  },
  cotacao: {
    lista: 'orcamentos',
    montar: (o, x) => {
      const itens = x && x.itens && x.itens.length ? x.itens : [{ descricao: '', un: 'm²', qtd: '', unit: '' }];
      return {
        titulo: x ? 'Cotação' : 'Nova cotação', largo: true,
        intro: 'Envie o PDF e clique em "Ler com a IA", ou preencha os itens à mão.',
        campos: [
          { n: 'arquivo', l: 'PDF da proposta', t: 'arquivo', accept: 'application/pdf' },
          { t: 'html', html: `<button type="button" class="btn sec sm" data-act="cot-ia">✦ Ler o PDF com a IA</button> <span class="dica-campo" id="cot-ia-st" aria-live="polite"></span>` },
          { n: 'fornecedor', l: 'Fornecedor ou empreiteiro', req: true },
          { n: 'servico', l: 'Serviço ou material', ph: 'Ex.: Pisos e revestimentos' },
          { n: 'prazoDias', l: 'Prazo (dias)', t: 'num', step: 1 },
          { n: 'frete', l: 'Frete (R$)', t: 'moeda' },
          { n: 'condicoes', l: 'Condições de pagamento', cheio: true },
          { t: 'html', html: `<span class="rotulo">Itens</span><div class="scroll"><table class="itens-tab"><thead><tr><th>Descrição</th><th>Unid.</th><th class="r">Qtd.</th><th class="r">Preço un. (R$)</th><th><span class="sr-only">Remover</span></th></tr></thead>
            <tbody id="cot-itens">${itens.map(linhaItem).join('')}</tbody></table></div><button type="button" class="btn sec sm" data-act="cot-item-add" style="margin-top:.5rem">+ Item</button>` },
          { n: 'valor', l: 'Valor total (R$)', t: 'moeda', dica: 'Só se a proposta não tiver itens separados.' },
          { n: 'data', l: 'Data da proposta', t: 'data', val: hoje() },
        ],
        pasta: 'orcamentos',
      };
    },
    async salvar(o, d, x, form, extra) {
      const itens = [...form.querySelectorAll('#cot-itens tr')].map(tr => ({
        descricao: tr.querySelector('[data-c=d]').value.trim(), un: tr.querySelector('[data-c=u]').value, qtd: +tr.querySelector('[data-c=q]').value || 0, unit: +tr.querySelector('[data-c=p]').value || 0,
      })).filter(i => i.descricao);
      if (!itens.length && !(+d.valor > 0)) throw new Error('Informe os itens ou o valor total.');
      const campos = { ...d, prazoDias: +d.prazoDias || 0, valor: +d.valor || 0, frete: +d.frete || 0, itens };
      if (extra.arquivoIA && !form.querySelector('input[name=arquivo]').files[0]) campos.arquivo = extra.arquivoIA;
      const id = await salvarPadrao(o, campos, x, form, { ...this.montar(o, x), padrao: { status: 'recebido', observacao: '' } }, FORMS.cotacao);
      extra.salvo = true;
      return id;
    },
  },
  conferencia: {
    lista: 'orcamentos',
    montar: (o, x) => {
      const c = conferirOrcamento(o, x);
      const st = { acima: ['⚠️ Acima do projeto', 'bad'], ok: ['✓ De acordo', 'ok'], abaixo: ['Abaixo do projeto', 'warn'], 'sem-ref': ['Sem referência', ''] };
      return {
        titulo: `Itens: ${esc(x.fornecedor)}`, largo: true, somenteLer: true,
        campos: [{ t: 'html', html: (c.itens.length ? `<ul class="lista">${c.itens.map(i => `<li><span class="princ"><span class="tit">${esc(i.descricao)}</span>
          <span class="sub">${num(i.qtd, 2)} ${esc(i.un)} × ${brl(i.unit)}${i.necessario ? ` · projeto pede ~${num(i.necessario, 1)} ${esc(i.un)}` : ''}</span></span>
          ${tag(st[i.status][0], st[i.status][1])}<span class="val">${brl0(i.total)}${i.status === 'acima' ? `<small>≈ ${brl0(i.valorExcedente)} a mais</small>` : ''}</span></li>`).join('')}</ul>`
          : '<p class="muted">Esta cotação não tem itens separados, só o valor total.</p>') +
          `${+x.frete ? `<p>Frete: ${brl0(x.frete)}</p>` : ''}<div class="total"><span>Total</span><span>${brl0(c.total)}</span></div>
          ${c.temProjeto ? '<p class="pequeno muted" style="margin-top:.75rem">Comparação com as medidas do projeto, aceitando até 10% de perda. Itens "abaixo do projeto" podem virar cobrança extra depois: pergunte ao fornecedor.</p>' : ''}
          ${x.arquivo ? linkArq(x.arquivo, 'Abrir PDF da proposta') : ''}` }],
      };
    },
  },

  /* ----- 06 Contratos e profissionais ----- */
  contratado: {
    lista: 'contratados',
    montar: () => ({
      titulo: 'Profissional',
      campos: [
        { n: 'tipo', l: 'Tipo', t: 'select', opts: TIPOS_PROF, req: true },
        { n: 'nome', l: 'Nome ou empresa', req: true },
        { n: 'servico', l: 'Serviço contratado', cheio: true, ph: 'Ex.: Instalações elétricas (mão de obra)' },
        { n: 'valorCombinado', l: 'Valor contratado (R$)', t: 'moeda', req: true },
        { n: 'telefone', l: 'Telefone', t: 'tel' },
        { n: 'observacao', l: 'Combinados importantes', t: 'area', ph: 'Forma de pagamento, garantia, o que não está incluso…' },
        { n: 'arquivo', l: 'Contrato (PDF ou foto)', t: 'arquivo' },
      ],
      padrao: { aditivos: [] },
      pasta: 'contratos',
    }),
  },
  aditivo: {
    montar: (o, item, x) => ({
      titulo: `Aditivo: ${esc(nomeContratado(o, x.contratado))}`,
      intro: 'Serviço extra ou mudança no contrato. Peça sempre por escrito.',
      campos: [
        { n: 'descricao', l: 'O que mudou', req: true, cheio: true },
        { n: 'valor', l: 'Valor a mais (R$)', t: 'moeda', req: true },
        { n: 'data', l: 'Data', t: 'data', val: hoje() },
      ],
    }),
    salvar(o, d, item, f, x) {
      const c = o.contratados.find(k => k.id === x.contratado);
      return store.alterar(o.id, 'contratados', c.id, { aditivos: [...(c.aditivos || []), { data: d.data, descricao: d.descricao, valor: +d.valor || 0 }] });
    },
    msg: 'Aditivo registrado',
  },

  /* ----- 07 Diário ----- */
  diario: {
    lista: 'diario',
    montar: o => ({
      titulo: 'Registro no diário',
      campos: [
        { n: 'tipo', l: 'Tipo', t: 'select', opts: TIPOS_DIARIO.map(t => [t[0], t[2] + ' ' + t[1]]), vazio: false, val: 'evolucao' },
        { n: 'data', l: 'Data', t: 'data', req: true, val: hoje() },
        { n: 'texto', l: 'O que aconteceu', t: 'area', req: true, ph: 'O que viu, o que foi feito, o que foi decidido…' },
        { n: 'fotos', l: 'Fotos e vídeos', t: 'fotos' },
        { n: 'contratadoId', l: 'Quem deve resolver', t: 'select', opts: optsProf(o) },
        { n: 'prazo', l: 'Prazo para resolver', t: 'data' },
      ],
      pasta: 'diario',
      aoAbrir(el) {
        const sel = el.querySelector('#f-tipo');
        const ver = () => ['contratadoId', 'prazo'].forEach(n => { el.querySelector('#f-' + n).closest('label').hidden = sel.value !== 'ocorrencia'; });
        sel.addEventListener('change', ver); ver();
      },
    }),
    transformar: (d, item) => ({ ...d, status: d.tipo === 'ocorrencia' ? (item && item.status) || 'aberta' : '', ...(d.tipo !== 'ocorrencia' ? { contratadoId: '', prazo: '' } : {}) }),
  },

  /* ----- 08 Documentação ----- */
  documento: {
    lista: 'documentos',
    montar: (o, item, x) => ({
      titulo: 'Documento',
      campos: [
        { n: 'tipo', l: 'Tipo', t: 'select', opts: TIPOS_DOC, req: true, val: x.tipo },
        { n: 'nome', l: 'Nome', req: true, val: x.tipo ? (DOCS_OBRA.find(r => r.tipo === x.tipo) || { nome: x.tipo }).nome : '' },
        { n: 'data', l: 'Data', t: 'data', val: hoje() },
        { n: 'observacao', l: 'Observação' },
        { n: 'arquivo', l: 'Arquivo (PDF ou foto)', t: 'arquivo' },
      ],
      pasta: 'documentos',
    }),
  },
};

// Linha da tabela de itens da cotação
function linhaItem(i) {
  return `<tr><td><input data-c="d" aria-label="Descrição" value="${esc(i.descricao)}"></td>
    <td><select data-c="u" aria-label="Unidade">${opts(UNIDADES, i.un || 'un')}</select></td>
    <td class="r"><input data-c="q" aria-label="Quantidade" type="number" step="any" min="0" value="${esc(i.qtd)}" style="width:6rem"></td>
    <td class="r"><input data-c="p" aria-label="Preço unitário" type="number" step="0.01" min="0" value="${esc(i.unit)}" style="width:8rem"></td>
    <td><button type="button" class="icone perigo" data-act="cot-item-rem" aria-label="Remover item">🗑️</button></td></tr>`;
}
