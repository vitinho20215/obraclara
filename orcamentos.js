/* =====================================================================
   Construtor: menu lateral, Meus dados / PIX e gerador de orçamentos
   ===================================================================== */

const STATUS_ORC = {
  rascunho: ['Rascunho', 'muted'], enviado: ['Enviado', 'warn'], aprovado: ['Aprovado', 'ok'], recusado: ['Recusado', 'bad'],
};
const UNIDADES = ['vb', 'un', 'm²', 'm³', 'm', 'kg', 'sc', 'dia', 'mês', 'h'];
const TIPOS_PIX = [['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['aleatoria', 'Chave aleatória']];
let rascunho = null; // orçamento em edição (só na memória até salvar)

/* ---------- Menu lateral ---------- */
function envolverShell(ativo) {
  const frag = document.createDocumentFragment();
  while ($app.firstChild) frag.appendChild($app.firstChild);
  const it = (k, href, ic, l, n) => `<a href="${href}" class="${k === ativo ? 'on' : ''}"><span class="ic">${ic}</span><span class="lbl">${l}</span>${n ? `<span class="cont">${n}</span>` : ''}</a>`;
  const abertos = db.orcamentos.filter(o => o.status === 'enviado').length;
  $app.innerHTML = `<div class="shell">
    <aside class="side">
      ${it('obras', '#/construtor', '🏗️', 'Obras', db.obras.length)}
      ${it('orcamentos', '#/construtor/orcamentos', '📄', 'Orçamentos', abertos ? abertos + ' abertos' : '')}
      ${it('boletos', '#/construtor/boletos', '🧾', 'Boletos', (() => { const p = db.obras.reduce((n, o) => n + (o.boletos || []).filter(b => b.status === 'solicitado').length, 0); return p ? p + ' pedido' + (p > 1 ? 's' : '') : ''; })())}
      ${it('dados', '#/construtor/dados', '🏦', 'Meus dados e PIX')}
    </aside>
    <div class="conteudo"></div></div>`;
  $app.querySelector('.conteudo').appendChild(frag);
}

/* ---------- PIX: chave e "copia e cola" (padrão BR Code do Banco Central) ---------- */
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-@+]/g, '');
function chavePix(e) {
  const c = String(e.pixChave || '').trim();
  if (e.pixTipo === 'cpf' || e.pixTipo === 'cnpj') return c.replace(/\D/g, '');
  if (e.pixTipo === 'telefone') { const d = c.replace(/\D/g, ''); return d.startsWith('55') && d.length > 11 ? '+' + d : '+55' + d; }
  if (e.pixTipo === 'email') return c.toLowerCase();
  return c;
}
function crc16(s) {
  let crc = 0xFFFF;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
function pixCopiaCola(e, valor, ref) {
  const chave = chavePix(e);
  if (!chave) return '';
  const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const nome = semAcento(e.pixNome || e.titular || e.nome || 'RECEBEDOR').slice(0, 25) || 'RECEBEDOR';
  const cidade = semAcento(e.pixCidade || 'BRASIL').slice(0, 15) || 'BRASIL';
  const txid = (String(ref || '').replace(/[^A-Za-z0-9]/g, '') || '***').slice(0, 25);
  let p = f('00', '01') + f('26', f('00', 'br.gov.bcb.pix') + f('01', chave)) + f('52', '0000') + f('53', '986')
    + (valor > 0 ? f('54', (+valor).toFixed(2)) : '') + f('58', 'BR') + f('59', nome) + f('60', cidade) + f('62', f('05', txid)) + '6304';
  return p + crc16(p);
}
// QR code do PIX (desenhado em SVG: fica nítido na tela e na impressão/PDF)
function qrSvg(texto) {
  if (!texto) return '';
  if (typeof qrcode !== 'function') return '<div class="qr-erro">QR code indisponível (sem conexão para carregar o gerador).</div>';
  const qr = qrcode(0, 'M');
  qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), m = 4; // margem de 4 módulos, exigida pelo padrão
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${n + m * 2} ${n + m * 2}" role="img" aria-label="QR code PIX" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
const rotuloPix = t => (TIPOS_PIX.find(x => x[0] === t) || [, 'Chave'])[1];

// Bloco "dados para pagamento" (usado no orçamento, em Meus dados e na tela do cliente)
function blocoPagamento(e, valor, ref, compacto, mostrar = { pix: true, banco: true }) {
  const temBanco = mostrar.banco && (e.banco || e.conta);
  const temPix = mostrar.pix && e.pixChave;
  if (!temPix && !temBanco) return mostrar.pix || mostrar.banco ? `<p class="muted">Nenhum dado bancário cadastrado.</p>` : '';
  const cc = temPix ? pixCopiaCola(e, valor, ref) : '';
  return `<div class="pag-grid ${compacto ? 'compacto' : ''} ${temPix && temBanco ? '' : 'um'}">
    ${temPix ? `<div class="pix-box">
      ${cc ? `<div class="qr-area"><div id="pix-qr">${qrSvg(cc)}</div>
        <div class="qr-leg pequeno muted" id="pix-qr-leg">${valor > 0 ? `Valor: <b>${brl(valor)}</b>` : 'Valor digitado no app do banco'}</div>
        <div class="pequeno muted">Abra o app do banco › PIX › Pagar com QR code</div></div>` : ''}
      <div class="pix-h"><span class="pix-logo">PIX</span><span class="muted pequeno">${rotuloPix(e.pixTipo)}</span></div>
      <div class="pix-chave"><code>${esc(e.pixChave)}</code><button type="button" class="btn sm amber no-print" data-act="copiar" data-texto="${esc(chavePix(e))}">Copiar chave</button></div>
      <div class="muted pequeno">Recebedor: ${esc(e.pixNome || e.titular || e.nome || '')}</div>
      ${cc ? `<details class="pix-cc no-print"><summary>PIX copia e cola${valor > 0 ? ` (${brl(valor)})` : ''}</summary>
        <code class="cc" id="pix-cc">${esc(cc)}</code>
        <button type="button" class="btn sm" data-act="copiar" data-texto="${esc(cc)}" id="pix-cc-btn">Copiar código</button></details>` : ''}
    </div>` : ''}
    ${temBanco ? `<div class="banco-box">
      <div class="pequeno muted">Transferência bancária</div>
      <dl><dt>Banco</dt><dd>${esc(e.banco)}</dd><dt>Agência</dt><dd>${esc(e.agencia)}</dd>
      <dt>Conta ${esc((e.tipoConta || '').toLowerCase())}</dt><dd>${esc(e.conta)}</dd>
      <dt>Titular</dt><dd>${esc(e.titular)}${e.titularDoc ? ` · ${esc(e.titularDoc)}` : ''}</dd></dl>
      <button type="button" class="btn sm ghost no-print" data-act="copiar" data-texto="${esc(textoBanco(e))}">Copiar dados bancários</button>
    </div>` : ''}
  </div>`;
}
const textoBanco = e => `Banco: ${e.banco || ''}\nAgência: ${e.agencia || ''}\nConta ${(e.tipoConta || '').toLowerCase()}: ${e.conta || ''}\nTitular: ${e.titular || ''}${e.titularDoc ? ' — ' + e.titularDoc : ''}${e.pixChave ? `\nPIX (${rotuloPix(e.pixTipo)}): ${e.pixChave}` : ''}`;

/* ---------- Meus dados e PIX ---------- */
function viewDados() {
  const e = db.empresa || {};
  const v = k => esc(e[k] ?? '');
  $app.innerHTML = `
  <div class="page-h"><div><h1>Meus dados e PIX</h1><p class="muted">Esses dados entram automaticamente em todos os orçamentos e aparecem para o cliente na aba Pagamentos.</p></div></div>
  <form data-form="empresa" class="dados-form">
    <section class="card"><h2>Empresa</h2><div class="fgrid">
      <label class="span2">Nome / razão social<input name="nome" value="${v('nome')}" required></label>
      <label>CPF / CNPJ<input name="documento" value="${v('documento')}"></label>
      <label>Telefone / WhatsApp<input name="telefone" value="${v('telefone')}"></label>
      <label>E-mail<input name="email" type="email" value="${v('email')}"></label>
      <label class="span2">Endereço<input name="endereco" value="${v('endereco')}"></label>
    </div></section>
    <section class="card"><h2>Dados bancários</h2><div class="fgrid">
      <label>Banco<input name="banco" value="${v('banco')}" placeholder="Ex.: Banco do Brasil (001)"></label>
      <label>Agência<input name="agencia" value="${v('agencia')}"></label>
      <label>Conta<input name="conta" value="${v('conta')}"></label>
      <label>Tipo de conta<select name="tipoConta">${opts(['Corrente', 'Poupança', 'Pagamento'], e.tipoConta)}</select></label>
      <label>Titular<input name="titular" value="${v('titular')}"></label>
      <label>CPF / CNPJ do titular<input name="titularDoc" value="${v('titularDoc')}"></label>
    </div></section>
    <section class="card"><h2>PIX</h2><div class="fgrid">
      <label>Tipo de chave<select name="pixTipo">${opts(TIPOS_PIX, e.pixTipo)}</select></label>
      <label class="span2">Chave PIX<input name="pixChave" value="${v('pixChave')}"></label>
      <label>Nome do recebedor<input name="pixNome" value="${v('pixNome')}" placeholder="Como aparece no banco"></label>
      <label>Cidade<input name="pixCidade" value="${v('pixCidade')}" placeholder="Ex.: Sao Paulo"></label>
    </div>
    <p class="nota">O "PIX copia e cola" é gerado no padrão do Banco Central com o valor do orçamento. Confira com um pagamento de teste antes de enviar ao primeiro cliente.</p></section>
    <section class="card"><h2>Padrões dos orçamentos</h2><div class="fgrid">
      <label>Validade (dias)<input name="validadePadrao" type="number" value="${v('validadePadrao') || 15}"></label>
      <label>Taxa de administração (%)<input name="taxaAdmPadrao" type="number" step="0.1" value="${v('taxaAdmPadrao') || 0}"></label>
      <label class="span-all">Condições de pagamento<textarea name="condicoesPadrao" rows="2">${v('condicoesPadrao')}</textarea></label>
      <label class="span-all">Observações<textarea name="observacoesPadrao" rows="2">${v('observacoesPadrao')}</textarea></label>
    </div></section>
    <div class="barra-acoes"><button class="btn amber">Salvar meus dados</button></div>
  </form>
  ${cartaoAsaas()}
  ${e.pixChave || e.banco ? `<section class="card"><h2>Como o cliente vê</h2>${blocoPagamento(e, 0, '')}</section>` : ''}`;
}

/* ---------- Conexão com o Asaas (boleto automático) ---------- */
function cartaoAsaas() {
  const a = db.asaas || {};
  const titulo = s => `<div class="card-h"><h2>Boleto automático (Asaas)</h2>${s}</div>`;
  if (a.conectado) {
    const amb = a.simulado ? 'simulação (modo demonstração)' : a.ambiente === 'sandbox' ? '<b>ambiente de teste</b> — os boletos não valem de verdade' : '<b>produção</b> — boletos reais';
    return `<section class="card asaas-card">${titulo('<span class="tag ok">Conectado</span>')}
      <p>Conta Asaas conectada: ${amb}.
        ${a.simulado ? 'Nos boletos, use "Simular pagamento" para ver o que acontece quando o cliente paga.' : a.webhookOk ? 'Os pagamentos são confirmados automaticamente.' : '<span class="txt-bad">O aviso automático de pagamento não foi ativado: use "Atualizar" no boleto para conferir se foi pago.</span>'}</p>
      <div class="row"><a class="btn sm" href="#/construtor/boletos">Ir para Boletos</a><button class="btn sm ghost" data-act="asaas-desconectar">Desconectar</button></div>
    </section>`;
  }
  return `<section class="card asaas-card">${titulo('<span class="tag muted">Não conectado</span>')}
    <p class="muted">Conecte sua conta Asaas para gerar boletos registrados direto pelo ObraClara. O dinheiro cai na sua conta Asaas e o pagamento é confirmado sozinho.</p>
    ${a.erro ? `<p class="txt-bad pequeno">⚠ ${esc(a.erro)}</p>` : ''}
    ${store.modo === 'local' ? `<p class="nota">Modo demonstração: a conexão é simulada e nada sai deste navegador. Não cole sua chave real aqui.</p>
      <div class="row"><button class="btn amber" data-act="asaas-simular">Simular conexão</button></div>`
    : `<form data-form="asaas-conectar" class="stack" autocomplete="off">
        <div class="fgrid">
          <label>Ambiente<select name="ambiente"><option value="sandbox">Teste (sandbox)</option><option value="producao">Produção (boletos reais)</option></select></label>
          <label class="span2">Chave de API do Asaas<input name="apiKey" type="password" required placeholder="Começa com $aact_" autocomplete="new-password" spellcheck="false"></label>
        </div>
        <div class="row end"><button class="btn amber">Conectar</button></div>
      </form>
      <p class="nota">No Asaas: Integrações → Chaves de API → Gerar chave. A chave fica guardada só no servidor: não aparece de novo no site e o cliente nunca a vê. Comece pelo ambiente de teste (conta em sandbox.asaas.com).</p>`}
  </section>`;
}

/* ---------- Cálculos do orçamento ---------- */
function totaisOrc(o) {
  const subtotal = sum(o.itens || [], i => (+i.qtd || 0) * (+i.unit || 0));
  const adm = subtotal * (+o.taxaAdm || 0) / 100;
  const desconto = +o.desconto || 0;
  return { subtotal, adm, desconto, total: Math.max(0, subtotal + adm - desconto) };
}
function gruposOrc(o) {
  const g = [];
  (o.itens || []).forEach(i => {
    const nome = (i.grupo || 'Geral').trim() || 'Geral';
    let x = g.find(y => y.nome === nome);
    if (!x) g.push(x = { nome, itens: [], total: 0 });
    x.itens.push(i); x.total += (+i.qtd || 0) * (+i.unit || 0);
  });
  return g;
}
const validoAte = o => addDias(o.data || hoje(), +o.validade || 0);
const vencido = o => o.status === 'enviado' && validoAte(o) < hoje();
function proximoNumero() {
  const ano = hoje().slice(0, 4);
  const n = db.orcamentos.filter(o => (o.numero || '').startsWith(ano)).map(o => +o.numero.split('-')[1] || 0);
  return `${ano}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')}`;
}
function novoOrcamento() {
  const e = db.empresa || {};
  return { id: '', numero: '', status: 'rascunho', obraId: '', data: hoje(), validade: +e.validadePadrao || 15, prazoExecucao: '',
    cliente: '', clienteTelefone: '', clienteEmail: '', titulo: '', endereco: '',
    itens: [{ grupo: '', descricao: '', un: 'vb', qtd: 1, unit: 0 }],
    taxaAdm: +e.taxaAdmPadrao || 0, desconto: 0, condicoes: e.condicoesPadrao || '', observacoes: e.observacoesPadrao || '' };
}
const tagStatus = o => vencido(o) ? '<span class="tag bad">Vencido</span>' : `<span class="tag ${STATUS_ORC[o.status][1]}">${STATUS_ORC[o.status][0]}</span>`;

/* ---------- Lista de orçamentos ---------- */
let filtroOrc = '';
function viewOrcamentos() {
  const lista = db.orcamentos.filter(o => !filtroOrc || o.status === filtroOrc);
  const soma = st => sum(db.orcamentos.filter(o => o.status === st), o => totaisOrc(o).total);
  const decididos = db.orcamentos.filter(o => o.status === 'aprovado' || o.status === 'recusado').length;
  const aprov = db.orcamentos.filter(o => o.status === 'aprovado').length;
  const chip = (k, l) => `<button class="chip ${filtroOrc === k ? 'on' : ''}" data-act="orc-filtro" data-st="${k}">${l}</button>`;
  $app.innerHTML = `
  <div class="page-h"><div><h1>Orçamentos</h1><p class="muted">${db.orcamentos.length} orçamento(s)</p></div>
    <a class="btn amber" href="#/construtor/orcamento/novo">+ Novo orçamento</a></div>
  <div class="kpis k3">
    ${kpi('Aguardando resposta', brl(soma('enviado')), `${db.orcamentos.filter(o => o.status === 'enviado').length} enviados`, 'warn')}
    ${kpi('Aprovados', brl(soma('aprovado')), `${aprov} orçamento(s)`, 'ok')}
    ${kpi('Taxa de aprovação', decididos ? pctf(aprov / decididos * 100) : '—', 'entre aprovados e recusados')}
  </div>
  <section class="card">
    <div class="row filtros">${chip('', 'Todos')}${Object.entries(STATUS_ORC).map(([k, [l]]) => chip(k, l)).join('')}</div>
    ${lista.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Nº</th><th>Cliente / obra</th><th>Data</th><th>Válido até</th><th class="r">Total</th><th>Status</th><th></th></tr></thead><tbody>
    ${lista.map(o => `<tr>
      <td class="nw"><a href="#/construtor/orcamento/${o.id}/ver"><b>${esc(o.numero)}</b></a></td>
      <td>${esc(o.cliente)}<div class="muted pequeno">${esc(o.titulo)}</div></td>
      <td>${fdata(o.data)}</td><td>${fdata(validoAte(o))}</td>
      <td class="r">${brl(totaisOrc(o).total)}</td>
      <td>${tagStatus(o)}${o.obraId && obra(o.obraId) ? ' <a class="pequeno" href="#/construtor/obra/' + o.obraId + '/resumo">ver obra</a>' : ''}</td>
      <td class="acoes-linha">
        <a class="btn sm ghost" href="#/construtor/orcamento/${o.id}/ver">Abrir</a>
        <a class="btn sm ghost" href="#/construtor/orcamento/${o.id}">Editar</a>
        <button class="x" title="Duplicar" data-act="orc-duplicar" data-id="${o.id}">⧉</button>
        <button class="x" title="Excluir" data-act="orc-excluir" data-id="${o.id}">✕</button></td></tr>`).join('')}
    </tbody></table></div>` : vazio(filtroOrc ? 'Nenhum orçamento com este status.' : 'Nenhum orçamento ainda. Clique em "+ Novo orçamento".')}
  </section>`;
}

/* ---------- Editor ---------- */
function viewEditorOrc(id) {
  if (!rascunho || (rascunho.id || 'novo') !== id) {
    const orig = db.orcamentos.find(o => o.id === id);
    rascunho = orig ? JSON.parse(JSON.stringify(orig)) : novoOrcamento();
  }
  const o = rascunho, e = db.empresa || {};
  const v = k => esc(o[k] ?? '');
  const grupos = [...new Set([...ETAPAS_PADRAO.map(x => x[0]), ...o.itens.map(i => i.grupo).filter(Boolean)])];
  $app.innerHTML = `
  <div class="page-h"><div><a href="#/construtor/orcamentos" class="voltar">← Orçamentos</a>
    <h1>${o.id ? 'Orçamento ' + esc(o.numero) : 'Novo orçamento'}</h1></div>
    ${o.id ? `<a class="btn ghost" href="#/construtor/orcamento/${o.id}/ver">Ver documento</a>` : ''}</div>
  <form data-form="orcamento" class="orc-editor">
    <section class="card"><h2>Cliente e obra</h2><div class="fgrid">
      <label class="span2">Cliente<input data-orc="cliente" value="${v('cliente')}" required></label>
      <label>Telefone / WhatsApp<input data-orc="clienteTelefone" value="${v('clienteTelefone')}"></label>
      <label>E-mail<input data-orc="clienteEmail" type="email" value="${v('clienteEmail')}"></label>
      <label>CPF / CNPJ<input data-orc="clienteDoc" inputmode="numeric" value="${v('clienteDoc')}" placeholder="${asaasOn() ? 'Necessário para boleto Asaas' : 'Opcional'}"></label>
      <label class="span2">Serviço / obra<input data-orc="titulo" value="${v('titulo')}" placeholder="Ex.: Construção de residência térrea" required></label>
      <label class="span2">Endereço da obra<input data-orc="endereco" value="${v('endereco')}"></label>
      <label>Data<input data-orc="data" type="date" value="${v('data')}"></label>
      <label>Validade (dias)<input data-orc="validade" data-num type="number" value="${v('validade')}"></label>
      <label>Prazo de execução (dias)<input data-orc="prazoExecucao" data-num type="number" value="${v('prazoExecucao')}"></label>
      <label>Status<select data-orc="status">${opts(Object.entries(STATUS_ORC).map(([k, [l]]) => [k, l]), o.status)}</select></label>
    </div></section>

    <section class="card"><div class="card-h"><h2>Itens do orçamento</h2>
      <div class="row"><button type="button" class="btn sm ghost" data-act="orc-padrao">+ Etapas padrão</button>
      <button type="button" class="btn sm" data-act="orc-add">+ Item</button></div></div>
      <datalist id="lista-grupos">${grupos.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
      <div class="scroll"><table class="tbl itens-ed"><thead><tr><th>Etapa / grupo</th><th>Descrição</th><th>Un.</th><th class="r">Qtd.</th><th class="r">Valor unit.</th><th class="r">Total</th><th></th></tr></thead><tbody>
      ${o.itens.map((i, n) => `<tr>
        <td><input data-item="${n}" data-icampo="grupo" list="lista-grupos" value="${esc(i.grupo)}"></td>
        <td><input data-item="${n}" data-icampo="descricao" value="${esc(i.descricao)}"></td>
        <td><select data-item="${n}" data-icampo="un">${opts(UNIDADES, i.un)}</select></td>
        <td><input class="n" data-item="${n}" data-icampo="qtd" type="number" step="0.01" value="${esc(i.qtd)}"></td>
        <td><input class="w" data-item="${n}" data-icampo="unit" type="number" step="0.01" value="${esc(i.unit)}"></td>
        <td class="r" data-total-item="${n}">${brl((+i.qtd || 0) * (+i.unit || 0))}</td>
        <td><button type="button" class="x" data-act="orc-rem" data-n="${n}" title="Remover">✕</button></td></tr>`).join('')}
      </tbody></table></div>
      ${o.itens.length ? '' : vazio('Nenhum item. Clique em "+ Item".')}
    </section>

    <div class="cols">
      <section class="card"><h2>Condições</h2><div class="fgrid">
        <label>Taxa de administração (%)<input data-orc="taxaAdm" data-num type="number" step="0.1" value="${v('taxaAdm')}"></label>
        <label>Desconto (R$)<input data-orc="desconto" data-num type="number" step="0.01" value="${v('desconto')}"></label>
        <label class="span-all">Condições de pagamento<textarea data-orc="condicoes" rows="2">${v('condicoes')}</textarea></label>
        <label class="span-all">Observações<textarea data-orc="observacoes" rows="2">${v('observacoes')}</textarea></label>
      </div></section>
      <section class="card"><h2>Resumo</h2><div id="orc-totais">${htmlTotais(o)}</div>
        <div class="pag-mini">${e.pixChave || e.banco
          ? `<span class="muted pequeno">Dados para pagamento incluídos automaticamente:</span><br><b>PIX</b> ${esc(e.pixChave || '—')} · ${esc(e.banco || '')} ag. ${esc(e.agencia || '')} cc ${esc(e.conta || '')}`
          : '<span class="tag warn">Sem dados bancários</span> <a href="#/construtor/dados">Cadastre seu PIX em Meus dados</a>'}</div>
      </section>
    </div>
    ${secaoFormasOrc(o)}
    <div class="barra-acoes">
      <button type="submit" class="btn ghost" data-depois="editar">Salvar</button>
      <button type="submit" class="btn amber" data-depois="ver">Salvar e gerar documento</button>
    </div>
  </form>`;
}
/* ---------- Formas de pagamento do orçamento (PIX, boleto, transferência) ---------- */
const formasOrc = o => ({ pix: true, transferencia: true, boleto: false, ...(o.formas || {}) });

function secaoFormasOrc(o) {
  const f = formasOrc(o);
  const caixa = (k, l, s) => `<label class="forma"><input type="checkbox" data-forma="${k}" ${f[k] ? 'checked' : ''}><span>${l}<small>${s}</small></span></label>`;
  const bols = o.boletos || [];
  return `<section class="card"><h2>Formas de pagamento aceitas</h2>
    <div class="formas">
      ${caixa('pix', 'PIX', 'QR code, chave e copia e cola')}
      ${caixa('boleto', 'Boleto bancário', 'código para copiar e código de barras')}
      ${caixa('transferencia', 'Transferência', 'banco, agência e conta')}
    </div>
    ${f.boleto ? `<div class="bol-orc">
      <p class="nota">${asaasOn() ? 'Preencha descrição, valor e vencimento e clique em <b>Gerar pelo Asaas</b> (precisa do CPF/CNPJ do cliente, lá em cima) — ou cole a linha de um boleto de outro banco.'
        : 'Cole a linha digitável dos boletos que você gerou no seu banco (ex.: entrada e parcelas). <a href="#/construtor/dados">Conecte o Asaas</a> para gerar automaticamente.'}
        Se não houver nenhum, o orçamento informa que o cliente pode pagar por boleto e é só pedir.</p>
      ${bols.length ? `<div class="scroll"><table class="tbl itens-ed"><thead><tr><th>Descrição</th><th>Linha digitável</th><th class="r">Valor</th><th>Vencimento</th><th></th></tr></thead><tbody>
      ${bols.map((b, n) => {
        const an = analisarLinha(b.linha), fixo = b.asaasId ? 'readonly title="Gerado no Asaas"' : '';
        return `<tr>
        <td><input data-bol-i="${n}" data-bcampo="descricao" value="${esc(b.descricao)}" placeholder="Ex.: Entrada" ${fixo}></td>
        <td class="col-linha">${!b.asaasId && !soDig(b.linha) && asaasOn() ? `<button type="button" class="btn sm amber" data-act="orc-bol-asaas" data-n="${n}">Gerar pelo Asaas</button> <span class="muted pequeno">ou cole a linha:</span>` : ''}
          <input data-bol-i="${n}" data-bcampo="linha" value="${esc(b.linha)}" inputmode="numeric" placeholder="47 números do boleto" ${fixo}>
          <div class="pequeno" id="bol-orc-check-${n}">${b.asaasId ? `<span class="tag asaas">Asaas</span> ` : ''}${b.linha ? (an.ok ? '<span class="txt-ok">✓ conferida</span>' : `<span class="txt-bad">⚠ ${esc(an.erro)}</span>`) : ''}${b.link ? ` · <a href="${esc(b.link)}" target="_blank" rel="noopener">ver boleto</a>` : ''}</div></td>
        <td><input class="w" data-bol-i="${n}" data-bcampo="valor" type="number" step="0.01" value="${esc(b.valor)}" ${fixo}></td>
        <td><input data-bol-i="${n}" data-bcampo="vencimento" type="date" value="${esc(b.vencimento)}" ${fixo}></td>
        <td><button type="button" class="x" data-act="orc-bol-rem" data-n="${n}" title="Remover">✕</button></td></tr>`;
      }).join('')}
      </tbody></table></div>` : ''}
      <button type="button" class="btn sm" data-act="orc-bol-add">+ Adicionar boleto</button>
    </div>` : ''}
  </section>`;
}

// Bloco de boletos no documento do orçamento
function blocoBoletosOrc(o) {
  const bols = (o.boletos || []).filter(b => analisarLinha(b.linha).ok || b.link);
  if (!bols.length) return `<div class="bol-doc-vazio"><b>Boleto bancário:</b> disponível. Solicite o boleto ao construtor${(db.empresa || {}).telefone ? ` pelo ${esc(db.empresa.telefone)}` : ''}.</div>`;
  return `<div class="boletos bol-doc">${bols.map(b => {
    const an = analisarLinha(b.linha);
    return `<div class="boleto">
      <div class="boleto-h"><div><b>${brl(b.valor || an.valor)}</b> <span class="tag muted">Boleto</span>
        <div class="muted pequeno">${esc(b.descricao || 'Boleto')}${b.vencimento ? ` · vence ${fdata(b.vencimento)}` : ''}</div></div></div>
      <div class="linha-dig">${an.ok ? `<code>${esc(an.formatada)}</code>` : ''}
        <div class="row no-print">${an.ok ? `<button type="button" class="btn sm amber" data-act="copiar" data-texto="${an.digitos}">Copiar código do boleto</button>` : ''}
          ${b.link ? `<a class="btn sm ghost" href="${esc(b.link)}" target="_blank" rel="noopener">Ver boleto (PDF)</a>` : ''}</div>
        ${b.link ? `<p class="pequeno so-print">Boleto online: ${esc(b.link)}</p>` : ''}
        ${an.ok ? codigoBarrasSvg(an.barra) : ''}</div>
    </div>`;
  }).join('')}</div>`;
}

function htmlTotais(o) {
  const t = totaisOrc(o);
  return `<dl class="totais"><dt>Subtotal</dt><dd>${brl(t.subtotal)}</dd>
    ${t.adm ? `<dt>Administração (${pctf(+o.taxaAdm)})</dt><dd>${brl(t.adm)}</dd>` : ''}
    ${t.desconto ? `<dt>Desconto</dt><dd>− ${brl(t.desconto)}</dd>` : ''}
    <dt class="tot">Total</dt><dd class="tot">${brl(t.total)}</dd></dl>`;
}

/* ---------- Documento (para enviar / imprimir / PDF) ---------- */
let valorPix = {};
function viewDocOrc(o) {
  const e = db.empresa || {};
  const t = totaisOrc(o);
  const fo = formasOrc(o);
  const vp = valorPix[o.id] ?? t.total;
  const msg = mensagemOrc(o, e, t);
  const fone = (o.clienteTelefone || '').replace(/\D/g, '');
  $app.innerHTML = `
  <div class="page-h no-print"><div><a href="#/construtor/orcamentos" class="voltar">← Orçamentos</a><h1>Orçamento ${esc(o.numero)} ${tagStatus(o)}</h1></div>
    <div class="row"><a class="btn ghost sm" href="#/construtor/orcamento/${o.id}">Editar</a>
    <button class="btn sm" data-act="imprimir">Imprimir / salvar PDF</button></div></div>

  <section class="card no-print doc-ferramentas">
    <div class="row">
      <span class="muted pequeno">Status:</span>
      ${Object.entries(STATUS_ORC).map(([k, [l]]) => `<button class="chip ${o.status === k ? 'on' : ''}" data-act="orc-status" data-id="${o.id}" data-st="${k}">${l}</button>`).join('')}
      <span class="sep"></span>
      ${o.obraId && obra(o.obraId) ? `<a class="btn sm ghost" href="#/construtor/obra/${o.obraId}/resumo">Abrir obra vinculada</a>`
        : `<button class="btn sm ghost" data-act="orc-obra" data-id="${o.id}">Criar obra a partir deste orçamento</button>`}
    </div>
    <div class="row">
      <label class="inline">Valor do PIX copia e cola (R$)<input data-pix-valor="${o.id}" type="number" step="0.01" value="${(+vp).toFixed(2)}"></label>
      <button class="btn sm ghost" data-act="copiar" data-texto="${esc(msg)}">Copiar mensagem para o cliente</button>
      ${fone ? `<a class="btn sm ghost" target="_blank" rel="noopener" href="https://wa.me/${fone.length <= 11 ? '55' + fone : fone}?text=${encodeURIComponent(msg)}">Enviar pelo WhatsApp</a>` : ''}
    </div>
  </section>

  <article class="doc">
    <header class="doc-h">
      <div><div class="doc-emp">${esc(e.nome || 'Sua empresa')}</div>
        <div class="muted pequeno">${[e.documento, e.telefone, e.email].filter(Boolean).map(esc).join(' · ')}${e.endereco ? '<br>' + esc(e.endereco) : ''}</div></div>
      <div class="doc-num"><div class="pequeno muted">ORÇAMENTO</div><b>Nº ${esc(o.numero)}</b>
        <div class="pequeno muted">Emitido em ${fdata(o.data)}<br>Válido até ${fdata(validoAte(o))}</div></div>
    </header>
    <div class="doc-cli">
      <div><span class="pequeno muted">Cliente</span><br><b>${esc(o.cliente)}</b>${o.clienteTelefone ? ' · ' + esc(o.clienteTelefone) : ''}${o.clienteEmail ? ' · ' + esc(o.clienteEmail) : ''}</div>
      <div><span class="pequeno muted">Serviço</span><br><b>${esc(o.titulo)}</b>${o.endereco ? '<br>' + esc(o.endereco) : ''}</div>
    </div>
    <table class="tbl doc-itens"><thead><tr><th>Descrição</th><th>Un.</th><th class="r">Qtd.</th><th class="r">Unitário</th><th class="r">Total</th></tr></thead><tbody>
    ${gruposOrc(o).map(g => `<tr class="grupo"><td colspan="4">${esc(g.nome)}</td><td class="r">${brl(g.total)}</td></tr>
      ${g.itens.map(i => `<tr><td>${esc(i.descricao)}</td><td>${esc(i.un)}</td><td class="r">${num(i.qtd, 2)}</td><td class="r">${brl(i.unit)}</td><td class="r">${brl((+i.qtd || 0) * (+i.unit || 0))}</td></tr>`).join('')}`).join('')}
    </tbody></table>
    <div class="doc-rodape">
      <div class="doc-cond">
        ${o.prazoExecucao ? `<p><b>Prazo de execução:</b> ${esc(o.prazoExecucao)} dias</p>` : ''}
        ${o.condicoes ? `<p><b>Condições de pagamento:</b> ${esc(o.condicoes)}</p>` : ''}
        ${o.observacoes ? `<p><b>Observações:</b> ${esc(o.observacoes)}</p>` : ''}
      </div>
      ${htmlTotais(o)}
    </div>
    <div class="doc-pag"><h3>Dados para pagamento</h3>
      <p class="pequeno muted formas-doc">Formas aceitas: ${[fo.pix && 'PIX', fo.boleto && 'Boleto bancário', fo.transferencia && 'Transferência'].filter(Boolean).join(' · ') || '—'}</p>
      ${blocoPagamento(e, +vp, 'ORC' + o.numero, false, { pix: fo.pix, banco: fo.transferencia })}
      ${fo.boleto ? blocoBoletosOrc(o) : ''}</div>
    <div class="doc-ass"><div>${esc(e.nome || '')}</div><div>${esc(o.cliente)}</div></div>
  </article>`;
}
function mensagemOrc(o, e, t) {
  return `Olá, ${(o.cliente || '').split(' ')[0]}! Segue o orçamento nº ${o.numero} — ${o.titulo}.\n` +
    `Valor total: ${brl(t.total)}\nVálido até: ${fdata(validoAte(o))}` +
    (o.prazoExecucao ? `\nPrazo de execução: ${o.prazoExecucao} dias` : '') +
    (o.condicoes ? `\nCondições: ${o.condicoes}` : '') +
    (formasOrc(o).pix && e.pixChave ? `\n\nPara pagamento via PIX (${rotuloPix(e.pixTipo)}): ${e.pixChave}\nRecebedor: ${e.pixNome || e.titular || e.nome || ''}` : '') +
    (formasOrc(o).boleto ? (() => {
      const bs = (o.boletos || []).filter(b => analisarLinha(b.linha).ok || b.link);
      return bs.length ? '\n\nPara pagamento por boleto:' + bs.map(b => `\n${b.descricao || 'Boleto'} — ${brl(b.valor)}${b.vencimento ? ', vence ' + fdata(b.vencimento) : ''}` +
        (analisarLinha(b.linha).ok ? `\n${analisarLinha(b.linha).formatada}` : '') + (b.link ? `\nBoleto online: ${b.link}` : '')).join('')
        : '\n\nTambém aceitamos pagamento por boleto — é só pedir.';
    })() : '') +
    `\n\n${e.nome || ''}${e.telefone ? ' · ' + e.telefone : ''}`;
}

/* ---------- Eventos ---------- */
document.addEventListener('input', ev => {
  const t = ev.target;
  if (rascunho && t.dataset.orc) {
    rascunho[t.dataset.orc] = 'num' in t.dataset ? (t.value === '' ? '' : +t.value) : t.value;
    const tot = document.getElementById('orc-totais'); if (tot) tot.innerHTML = htmlTotais(rascunho);
  }
  if (rascunho && t.dataset.item != null) {
    const it = rascunho.itens[+t.dataset.item], c = t.dataset.icampo;
    it[c] = c === 'qtd' || c === 'unit' ? (t.value === '' ? '' : +t.value) : t.value;
    const cel = document.querySelector(`[data-total-item="${t.dataset.item}"]`);
    if (cel) cel.textContent = brl((+it.qtd || 0) * (+it.unit || 0));
    const tot = document.getElementById('orc-totais'); if (tot) tot.innerHTML = htmlTotais(rascunho);
  }
  if (rascunho && t.dataset.bolI != null) {
    const b = rascunho.boletos[+t.dataset.bolI], c = t.dataset.bcampo;
    b[c] = c === 'valor' ? (t.value === '' ? '' : +t.value) : t.value;
    if (c === 'linha') {
      const an = analisarLinha(t.value), out = document.getElementById('bol-orc-check-' + t.dataset.bolI);
      if (out) out.innerHTML = !t.value ? '' : an.ok ? `<span class="txt-ok">✓ conferida${an.valor ? ' · ' + brl(an.valor) : ''}</span>` : `<span class="txt-bad">⚠ ${esc(an.erro)}</span>`;
      if (an.ok) {
        const linhaEl = t.closest('tr');
        if (an.valor) { b.valor = an.valor; linhaEl.querySelector('[data-bcampo=valor]').value = an.valor.toFixed(2); }
        if (an.vencimento) { b.vencimento = an.vencimento; linhaEl.querySelector('[data-bcampo=vencimento]').value = an.vencimento; }
      }
    }
  }
  if (t.dataset.pixValor) {
    valorPix[t.dataset.pixValor] = +t.value || 0;
    const o = db.orcamentos.find(x => x.id === t.dataset.pixValor);
    const cc = pixCopiaCola(db.empresa || {}, +t.value || 0, 'ORC' + o.numero);
    const el = document.getElementById('pix-cc'), btn = document.getElementById('pix-cc-btn');
    if (el) el.textContent = cc; if (btn) btn.dataset.texto = cc;
    const qr = document.getElementById('pix-qr'); if (qr) qr.innerHTML = qrSvg(cc);
    const leg = document.getElementById('pix-qr-leg'); if (leg) leg.innerHTML = +t.value > 0 ? `Valor: <b>${brl(+t.value)}</b>` : 'Valor digitado no app do banco';
    const sm = document.querySelector('.pix-cc summary'); if (sm) sm.textContent = `PIX copia e cola${+t.value > 0 ? ` (${brl(+t.value)})` : ''}`;
  }
});
// selects do editor disparam "change" (não "input" em todos os navegadores)
document.addEventListener('change', ev => {
  const t = ev.target;
  if (rascunho && t.tagName === 'SELECT' && (t.dataset.orc || t.dataset.item != null)) t.dispatchEvent(new Event('input', { bubbles: true }));
  if (rascunho && t.dataset.forma) {
    rascunho.formas = { ...formasOrc(rascunho), [t.dataset.forma]: t.checked };
    if (t.dataset.forma === 'boleto' && t.checked && !(rascunho.boletos || []).length) rascunho.boletos = [];
    render();
  }
});

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-act]');
  if (!t || document.body.classList.contains('ocupado')) return;
  const act = t.dataset.act;
  const orc = id => db.orcamentos.find(o => o.id === id);
  if (act === 'orc-add') { rascunho.itens.push({ grupo: '', descricao: '', un: 'vb', qtd: 1, unit: 0 }); render(); }
  if (act === 'orc-rem') { rascunho.itens.splice(+t.dataset.n, 1); render(); }
  if (act === 'orc-bol-add') { (rascunho.boletos = rascunho.boletos || []).push({ descricao: '', linha: '', valor: '', vencimento: '' }); render(); }
  if (act === 'orc-bol-rem') {
    const b = rascunho.boletos[+t.dataset.n];
    if (b.asaasId) {
      if (!confirm('Este boleto já foi gerado no Asaas. Remover daqui também cancela a cobrança no Asaas. Continuar?')) return;
      if (!await acao(() => store.asaas('cancelar', { asaasId: b.asaasId }), 'Boleto cancelado no Asaas', { recarregar: false })) return;
    }
    rascunho.boletos.splice(+t.dataset.n, 1); render();
  }
  if (act === 'orc-bol-asaas') {
    const b = rascunho.boletos[+t.dataset.n];
    if (!rascunho.cliente || soDig(rascunho.clienteDoc).length < 11) { toast('Preencha o nome e o CPF/CNPJ do cliente (em "Cliente e obra").', 'erro'); document.querySelector('[data-orc=clienteDoc]')?.focus(); return; }
    if (!(+b.valor >= 5) || !b.vencimento) { toast('Preencha o valor (mínimo R$ 5,00) e o vencimento deste boleto.', 'erro'); return; }
    await acao(async () => {
      const r = await store.asaas('criar', {
        valor: +b.valor, vencimento: b.vencimento, descricao: `${b.descricao || 'Boleto'} — orçamento ${rascunho.numero || ''}`.trim(),
        pagador: { nome: rascunho.cliente, cpfCnpj: soDig(rascunho.clienteDoc), email: rascunho.clienteEmail || '' },
      });
      Object.assign(b, { linha: r.linha, link: r.link, asaasId: r.asaasId, valor: r.valor, vencimento: r.vencimento });
    }, 'Boleto gerado no Asaas — salve o orçamento para guardar', { recarregar: false });
  }
  if (act === 'orc-padrao') {
    rascunho.itens = rascunho.itens.filter(i => i.descricao || +i.unit);
    ETAPAS_PADRAO.forEach(([nome]) => rascunho.itens.push({ grupo: nome, descricao: nome, un: 'vb', qtd: 1, unit: 0 }));
    render();
  }
  if (act === 'asaas-simular') await acao(() => store.asaas('conectar'), 'Asaas conectado (simulação)');
  if (act === 'asaas-desconectar' && confirm('Desconectar a conta Asaas? Os boletos já gerados continuam valendo no Asaas, mas o site deixa de gerar novos e de receber avisos de pagamento.')) {
    await acao(() => store.asaas('desconectar'), 'Conta Asaas desconectada');
  }
  if (act === 'orc-filtro') { filtroOrc = t.dataset.st; render(); }
  if (act === 'imprimir') window.print();
  if (act === 'orc-status') {
    const o = orc(t.dataset.id);
    await acao(() => store.salvarOrcamento({ ...o, status: t.dataset.st }), 'Status atualizado');
  }
  if (act === 'orc-excluir' && confirm('Excluir este orçamento? Não é possível desfazer.')) {
    await acao(() => store.excluirOrcamento(t.dataset.id), 'Orçamento excluído');
  }
  if (act === 'orc-duplicar') {
    const o = orc(t.dataset.id);
    let novo;
    if (await acao(async () => {
      novo = await store.salvarOrcamento({ ...JSON.parse(JSON.stringify(o)), id: '', numero: proximoNumero(), status: 'rascunho', obraId: '', data: hoje(), criadoEm: '' });
    }, 'Orçamento duplicado')) { rascunho = null; go(`construtor/orcamento/${novo}`); }
  }
  if (act === 'orc-obra') {
    const o = orc(t.dataset.id), tt = totaisOrc(o);
    if (!confirm(`Criar uma obra para "${o.titulo}" com as etapas e valores deste orçamento?`)) return;
    let id;
    const etapas = gruposOrc(o).map((g, i) => ({ nome: g.nome, peso: tt.subtotal ? Math.round(g.total / tt.subtotal * 1000) / 10 : 1, progresso: 0, custoPrevisto: g.total, ordem: i }));
    if (await acao(async () => {
      id = await backend.criarObra(store.usuario, { nome: o.titulo || 'Obra de ' + o.cliente, cliente: o.cliente, endereco: o.endereco, inicio: hoje(),
        prazo: addDias(hoje(), +o.prazoExecucao || 180), orcamento: tt.subtotal, taxaAdm: +o.taxaAdm || 0, construtor: (db.empresa || {}).nome || '' }, etapas);
      await store.salvarOrcamento({ ...o, obraId: id, status: 'aprovado' });
      // boletos já enviados no orçamento passam a aparecer para o cliente na obra
      if (formasOrc(o).boleto) {
        for (const b of (o.boletos || []).filter(x => analisarLinha(x.linha).ok || x.link)) {
          await store.inserir(id, 'boletos', { status: 'emitido', valor: +b.valor || analisarLinha(b.linha).valor, vencimento: b.vencimento || analisarLinha(b.linha).vencimento,
            linhaDigitavel: soDig(b.linha), descricao: b.descricao || 'Boleto', arquivo: '', pedidoCliente: false, asaasId: b.asaasId || '', link: b.link || '' });
        }
        if (soDig(o.clienteDoc)) await store.salvarObra(id, { clienteDoc: soDig(o.clienteDoc) });
      }
    }, 'Obra criada a partir do orçamento')) go(`construtor/obra/${id}/config`);
  }
});

document.addEventListener('submit', async ev => {
  const f = ev.target.closest('form[data-form]');
  if (!f || document.body.classList.contains('ocupado')) return;
  if (f.dataset.form === 'asaas-conectar') {
    const d = Object.fromEntries(new FormData(f));
    let r;
    await acao(async () => { r = await store.asaas('conectar', { ambiente: d.ambiente, apiKey: d.apiKey.trim() }); }, 'Conta Asaas conectada');
    if (r && r.aviso) toast(r.aviso, 'longo');
  }
  if (f.dataset.form === 'empresa') {
    const d = Object.fromEntries(new FormData(f));
    d.validadePadrao = +d.validadePadrao || 15; d.taxaAdmPadrao = +d.taxaAdmPadrao || 0;
    await acao(() => store.salvarEmpresa({ ...(db.empresa || {}), ...d }), 'Dados salvos');
  }
  if (f.dataset.form === 'orcamento') {
    const depois = (ev.submitter && ev.submitter.dataset.depois) || 'editar';
    const o = { ...rascunho, itens: rascunho.itens.filter(i => i.descricao || i.grupo || +i.unit) };
    o.boletos = (o.boletos || []).filter(b => soDig(b.linha) || b.descricao || +b.valor);
    const ruim = o.boletos.find(b => !analisarLinha(b.linha).ok && !b.link);
    if (formasOrc(o).boleto && ruim) { toast(`Boleto "${ruim.descricao || 'sem descrição'}": ${analisarLinha(ruim.linha).erro || 'cole a linha digitável.'}`, 'erro'); return; }
    o.boletos = o.boletos.map(b => ({ ...b, linha: soDig(b.linha) }));
    if (!o.numero) o.numero = proximoNumero();
    let id;
    if (await acao(async () => { id = await store.salvarOrcamento(o); }, 'Orçamento salvo')) {
      rascunho = null;
      go(depois === 'ver' ? `construtor/orcamento/${id}/ver` : `construtor/orcamento/${id}`);
    }
  }
});
