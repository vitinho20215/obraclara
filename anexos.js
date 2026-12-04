/* =====================================================================
   Fotos do diário de obra + boletos
   ===================================================================== */

/* ---------------- Fotos ---------------- */
const MAX_FOTOS = 10;
let fotosEscolhidas = []; // arquivos escolhidos no formulário do diário (antes de publicar)

function miniaturas(fotos, grupo) {
  const lista = (fotos || []).map(urlArquivo).filter(Boolean);
  if (!lista.length) return '';
  return `<div class="fotos">${lista.map((u, i) => `<button type="button" class="foto" data-foto="${grupo}" data-i="${i}"><img src="${esc(u)}" alt="Foto ${i + 1}" loading="lazy"></button>`).join('')}</div>`;
}

// Reduz a foto (celulares tiram fotos de 4–12 MB) e converte para JPEG
async function comprimirImagem(arquivo, maxLado, qualidade) {
  const bmp = await createImageBitmap(arquivo);
  const s = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close && bmp.close();
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', qualidade));
}

function atualizarPreviaFotos() {
  const box = document.getElementById('fotos-previa'), info = document.getElementById('fotos-info');
  if (!box) return;
  box.innerHTML = fotosEscolhidas.map((f, i) => `<div class="previa"><img src="${URL.createObjectURL(f)}" alt=""><button type="button" class="x" data-act="foto-tirar" data-i="${i}" title="Tirar">✕</button></div>`).join('');
  if (info) info.textContent = fotosEscolhidas.length ? `${fotosEscolhidas.length} foto(s) selecionada(s)` : `Até ${MAX_FOTOS} fotos por anotação. Elas são reduzidas automaticamente antes do envio.`;
}

// Visualizador de fotos (tela cheia)
let visor = null;
function abrirVisor(grupo, i) {
  const todas = [...document.querySelectorAll(`[data-foto="${CSS.escape(grupo)}"] img`)].map(img => img.src);
  if (!todas.length) return;
  visor = { fotos: todas, i };
  desenharVisor();
}
function desenharVisor() {
  let el = document.getElementById('visor');
  if (!visor) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'visor'; el.className = 'visor'; document.body.appendChild(el); }
  const n = visor.fotos.length;
  el.innerHTML = `<img src="${esc(visor.fotos[visor.i])}" alt="">
    <button class="visor-x" data-act="visor-fechar" aria-label="Fechar">✕</button>
    ${n > 1 ? `<button class="visor-ant" data-act="visor-ant" aria-label="Anterior">‹</button><button class="visor-prox" data-act="visor-prox" aria-label="Próxima">›</button>` : ''}
    <div class="visor-cont">${visor.i + 1} / ${n}</div>`;
}
document.addEventListener('keydown', e => {
  if (!visor) return;
  if (e.key === 'Escape') { visor = null; desenharVisor(); }
  if (e.key === 'ArrowRight') { visor.i = (visor.i + 1) % visor.fotos.length; desenharVisor(); }
  if (e.key === 'ArrowLeft') { visor.i = (visor.i - 1 + visor.fotos.length) % visor.fotos.length; desenharVisor(); }
});

/* ---------------- Boletos ---------------- */
const STATUS_BOL = { solicitado: ['Pedido do cliente', 'warn'], emitido: ['Em aberto', 'muted'], pago: ['Pago', 'ok'], cancelado: ['Cancelado', 'muted'] };
const soDig = s => String(s || '').replace(/\D/g, '');
let boletoEmEdicao = null; // id do pedido que o construtor está emitindo

function mod10(n) {
  let s = 0, m = 2;
  for (let i = n.length - 1; i >= 0; i--) { const p = +n[i] * m; s += p > 9 ? p - 9 : p; m = m === 2 ? 1 : 2; }
  return (10 - (s % 10)) % 10;
}
function mod11(n) {
  let s = 0, m = 2;
  for (let i = n.length - 1; i >= 0; i--) { s += +n[i] * m; m = m === 9 ? 2 : m + 1; }
  const r = 11 - (s % 11);
  return r === 0 || r === 10 || r === 11 ? 1 : r;
}
const fmtLinha = d => d.length !== 47 ? d : `${d.slice(0, 5)}.${d.slice(5, 10)} ${d.slice(10, 15)}.${d.slice(15, 21)} ${d.slice(21, 26)}.${d.slice(26, 32)} ${d[32]} ${d.slice(33)}`;

// Confere a linha digitável de boleto bancário (47 números) e extrai valor e vencimento
function analisarLinha(linha) {
  const d = soDig(linha);
  if (!d) return { ok: false, erro: '' };
  if (d.length !== 47) return { ok: false, erro: `A linha digitável do boleto tem 47 números (aqui há ${d.length}).` };
  for (const [a, b] of [[0, 9], [10, 20], [21, 31]]) {
    if (mod10(d.slice(a, b)) !== +d[b]) return { ok: false, erro: 'Algum número parece errado: o dígito de conferência não bate. Confira a linha.' };
  }
  const barra = d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
  if (mod11(barra.slice(0, 4) + barra.slice(5)) !== +barra[4]) return { ok: false, erro: 'O dígito geral não confere. Confira a linha.' };
  const fator = +d.slice(33, 37), valor = +d.slice(37, 47) / 100;
  // fator de vencimento: desde 22/02/2025 a contagem recomeçou em 1000
  const vencimento = fator >= 1000 ? addDias('2025-02-22', fator - 1000) : '';
  return { ok: true, digitos: d, barra, valor, vencimento, formatada: fmtLinha(d) };
}

// Linha digitável válida para o modo demonstração (boleto de teste do Asaas simulado)
function linhaSimulada(valor, vencimento) {
  const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x % 10).join('');
  const fator = String(1000 + dias('2025-02-22', vencimento)).slice(-4);
  const val = String(Math.round(valor * 100)).padStart(10, '0').slice(-10);
  const livre = rnd(25), banco = '4619';
  const dv = mod11(banco + fator + val + livre);
  const c1 = banco + livre.slice(0, 5), c2 = livre.slice(5, 15), c3 = livre.slice(15, 25);
  return c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + dv + fator + val;
}

// Código de barras do boleto (padrão "2 de 5 intercalado"), desenhado em SVG
function codigoBarrasSvg(barra) {
  if (!/^\d{44}$/.test(barra)) return '';
  const P = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'];
  const N = 1, W = 3;
  let x = 10, r = '';
  const barra_ = w => { r += `M${x} 0h${w}v50h-${w}z`; x += w; };
  const espaco = w => { x += w; };
  barra_(N); espaco(N); barra_(N); espaco(N);
  for (let i = 0; i < 44; i += 2) {
    const a = P[barra[i]], b = P[barra[i + 1]];
    for (let k = 0; k < 5; k++) { barra_(a[k] === 'w' ? W : N); espaco(b[k] === 'w' ? W : N); }
  }
  barra_(W); espaco(N); barra_(N);
  return `<svg class="cod-barras" viewBox="0 0 ${x + 10} 50" preserveAspectRatio="none" role="img" aria-label="Código de barras do boleto"><rect width="100%" height="100%" fill="#fff"/><path d="${r}" fill="#000"/></svg>`;
}

const vencidoBol = b => b.status === 'emitido' && b.vencimento && b.vencimento < hoje();
const tagBol = b => vencidoBol(b) ? '<span class="tag bad">Vencido</span>' : `<span class="tag ${STATUS_BOL[b.status][1]}">${STATUS_BOL[b.status][0]}</span>`;
const ordenarBol = bs => [...(bs || [])].sort((a, b) => (a.status === 'solicitado' ? -1 : 0) - (b.status === 'solicitado' ? -1 : 0) || String(b.vencimento || '').localeCompare(String(a.vencimento || '')));

// Cartão de um boleto (usado pelo construtor e pelo cliente)
function cartaoBoleto(o, b, construtor) {
  const an = b.linhaDigitavel ? analisarLinha(b.linhaDigitavel) : null;
  const pdf = urlArquivo(b.arquivo);
  const sim = String(b.asaasId || '').startsWith('pay_sim_');
  const arqs = b.status === 'cancelado' ? '' : (pdf ? `<a class="btn sm ghost" href="${esc(pdf)}" target="_blank" rel="noopener" download="boleto.pdf">Baixar PDF</a>` : '')
    + (b.link ? `<a class="btn sm ghost" href="${esc(b.link)}" target="_blank" rel="noopener">Ver boleto (PDF)</a>` : '');
  return `<div class="boleto ${b.status}">
    <div class="boleto-h">
      <div><b>${b.valor ? brl(b.valor) : 'Valor a definir'}</b> ${tagBol(b)}${b.asaasId ? ` <span class="tag asaas">Asaas${sim ? ' · teste' : ''}</span>` : ''}
        <div class="muted pequeno">${esc(b.descricao || '')}${b.vencimento ? ` · vence ${fdata(b.vencimento)}` : ''}${b.status === 'pago' && b.pagoEm ? ` · pago em ${fdata(b.pagoEm)}` : ''}</div>
        ${b.observacao ? `<div class="pequeno">“${esc(b.observacao)}”</div>` : ''}</div>
      ${construtor ? `<div class="row">
        ${b.status === 'solicitado' ? `<button class="btn sm amber" data-act="bol-emitir" data-id="${b.id}">Emitir boleto</button>` : ''}
        ${b.status === 'emitido' && b.asaasId ? (sim ? `<button class="btn sm ghost" data-act="bol-asaas-simpago" data-id="${b.id}" title="Só no modo demonstração">Simular pagamento</button>`
          : `<button class="btn sm ghost" data-act="bol-asaas-sync" data-id="${b.id}" title="Consultar no Asaas se já foi pago">Atualizar</button>`) : ''}
        ${b.status === 'emitido' ? `<button class="btn sm" data-act="bol-pago" data-obra="${o.id}" data-id="${b.id}">Marcar como pago</button>
          <button class="btn sm ghost" data-act="bol-cancelar" data-obra="${o.id}" data-id="${b.id}">Cancelar</button>` : ''}
        <button class="x" data-act="remover" data-lista="boletos" data-obra="${o.id}" data-id="${b.id}" title="Excluir">✕</button></div>` : ''}
    </div>
    ${b.status === 'solicitado' && !construtor ? '<p class="muted pequeno">Pedido enviado. O construtor vai emitir o boleto e ele aparecerá aqui.</p>' : ''}
    ${b.linhaDigitavel && b.status !== 'cancelado' ? `<div class="linha-dig">
      <code>${esc(an && an.ok ? an.formatada : b.linhaDigitavel)}</code>
      <div class="row">${b.status === 'emitido' ? `<button class="btn sm amber" data-act="copiar" data-texto="${esc(soDig(b.linhaDigitavel))}">Copiar código do boleto</button>` : ''}
      ${arqs}</div>
      ${an && an.ok && b.status === 'emitido' ? `<details><summary class="pequeno">Mostrar código de barras</summary>${codigoBarrasSvg(an.barra)}</details>` : ''}
    </div>` : arqs ? `<div class="row">${arqs}</div>` : ''}
  </div>`;
}

// Formulário de novo boleto. Com obra (aba da obra) ou sem obra (menu Boletos: escolhe a obra)
let modoBol = 'asaas';      // asaas | manual (quando a conta Asaas está conectada)
let bolRascunho = null;     // o que foi digitado no formulário do Asaas (não se perde se der erro)
const asaasOn = () => !!(db.asaas && db.asaas.conectado);

function formBoletoAsaas(o, ed) {
  const r = bolRascunho || {};
  const v = (k, padrao) => esc(r[k] ?? padrao ?? '');
  const sim = db.asaas.simulado;
  const amb = sim ? 'simulação' : db.asaas.ambiente === 'sandbox' ? 'ambiente de teste' : 'produção';
  return `<section class="card"><div class="card-h"><h2>${ed ? 'Emitir boleto do pedido do cliente' : 'Novo boleto'}</h2><span class="tag asaas">Asaas · ${amb}</span></div>
    <form data-form="boleto-asaas" ${o ? `data-obra="${o.id}"` : ''} class="stack">
      ${o ? '' : `<label>Obra / cliente<select name="obraId" data-bol-obra required><option value="">Escolha a obra…</option>${opts(db.obras.map(x => [x.id, `${x.nome} — ${x.cliente || 'sem cliente'}`]), r.obraId)}</select></label>`}
      <div class="fgrid">
        <label>Valor (R$)<input name="valor" type="number" step="0.01" min="5" value="${v('valor', ed && ed.valor)}" required></label>
        <label>Vencimento<input name="vencimento" type="date" min="${hoje()}" value="${v('vencimento', ed && ed.vencimento >= hoje() ? ed.vencimento : addDias(hoje(), 3))}" required></label>
        <label class="span2">Descrição<input name="descricao" value="${v('descricao', ed && ed.descricao !== 'Pedido do cliente' ? ed.descricao : '')}" placeholder="Ex.: Parcela 6 — alvenaria"></label>
        <label>Nome de quem paga<input name="nome" id="bol-pag-nome" value="${v('nome', o && o.cliente)}" required></label>
        <label>CPF ou CNPJ<input name="cpfCnpj" id="bol-pag-doc" value="${v('cpfCnpj', o && o.clienteDoc)}" inputmode="numeric" placeholder="Só números" required></label>
        <label class="span2">E-mail do cliente (opcional — o Asaas envia o boleto por e-mail)<input name="email" id="bol-pag-email" type="email" value="${v('email', o && o.clienteConta && o.clienteConta.email)}"></label>
      </div>
      <div class="row end">${ed || !o ? '<button type="button" class="btn ghost" data-act="bol-cancelar-edicao">Voltar</button>' : ''}<button class="btn amber">Gerar boleto pelo Asaas</button></div>
    </form>
    <p class="nota">O boleto é registrado na sua conta Asaas e aparece na hora para o cliente, com o código para copiar e o PDF.
      ${sim ? 'No modo demonstração a conexão é simulada: use "Simular pagamento" para ver o que acontece quando o cliente paga.' : 'Quando o cliente pagar, o Asaas avisa o site e o pagamento entra sozinho no registro.'}
      <a href="#" data-act="bol-modo" data-modo="manual">Colar boleto de outro banco</a></p>
  </section>`;
}

function formBoleto(o, ed) {
  if (asaasOn() && modoBol === 'asaas') return formBoletoAsaas(o, ed);
  return `<section class="card"><h2>${ed ? 'Emitir boleto do pedido do cliente' : 'Novo boleto'}</h2>
      <form data-form="boleto" ${o ? `data-obra="${o.id}"` : ''} class="stack">
        ${o ? '' : `<label>Obra / cliente<select name="obraId" required><option value="">Escolha a obra…</option>${opts(db.obras.map(x => [x.id, `${x.nome} — ${x.cliente || 'sem cliente'}`]))}</select></label>`}
        <label>Linha digitável (código do boleto)<input name="linha" id="bol-linha" inputmode="numeric" placeholder="Cole aqui os 47 números do boleto" autocomplete="off"></label>
        <div class="pequeno" id="bol-check"></div>
        <div class="fgrid">
          <label>Valor (R$)<input name="valor" id="bol-valor" type="number" step="0.01" value="${ed && ed.valor ? ed.valor : ''}" required></label>
          <label>Vencimento<input name="vencimento" id="bol-venc" type="date" value="${ed && ed.vencimento ? ed.vencimento : ''}" required></label>
        </div>
        <label>Descrição<input name="descricao" value="${esc(ed ? (ed.descricao === 'Pedido do cliente' ? '' : ed.descricao) : '')}" placeholder="Ex.: Parcela 6"></label>
        <label>PDF do boleto (opcional)<input name="pdf" type="file" accept="application/pdf"></label>
        <div class="row end">${ed || !o ? '<button type="button" class="btn ghost" data-act="bol-cancelar-edicao">Voltar</button>' : ''}<button class="btn amber">${ed ? 'Enviar boleto ao cliente' : 'Salvar e enviar ao cliente'}</button></div>
      </form>
      <p class="nota">Gere o boleto no app ou internet banking do seu banco (ou na sua plataforma de cobrança) e cole aqui a linha digitável. O site confere os números e já preenche valor e vencimento. O cliente vê o boleto na hora, com o código para copiar.
      ${asaasOn() ? '<a href="#" data-act="bol-modo" data-modo="asaas">Gerar pelo Asaas</a>' : 'Quer gerar o boleto automaticamente? <a href="#/construtor/dados">Conecte sua conta Asaas</a>.'}</p>
    </section>`;
}

function abaBoletosConstrutor(o) {
  const bs = ordenarBol(o.boletos);
  const ed = boletoEmEdicao && bs.find(b => b.id === boletoEmEdicao);
  const aberto = sum(bs.filter(b => b.status === 'emitido'), b => b.valor);
  return `
  <div class="cols">
    ${formBoleto(o, ed)}
    <section class="card"><div class="card-h"><h2>Boletos da obra</h2><span class="muted pequeno">em aberto: <b>${brl(aberto)}</b></span></div>
      ${bs.length ? `<div class="boletos">${bs.map(b => cartaoBoleto(o, b, true)).join('')}</div>` : vazio('Nenhum boleto ainda. Use o formulário ao lado para criar um, ou aguarde um pedido do cliente.')}
    </section>
  </div>`;
}

// Menu lateral "Boletos": todos os boletos de todas as obras
let filtroBol = '', formBolAberto = false;
function viewBoletos() {
  const todos = db.obras.flatMap(o => (o.boletos || []).map(b => ({ o, b })));
  const lista = todos.filter(({ b }) => !filtroBol || (filtroBol === 'vencido' ? vencidoBol(b) : b.status === filtroBol))
    .sort((x, y) => (x.b.status === 'solicitado' ? -1 : 0) - (y.b.status === 'solicitado' ? -1 : 0) || String(y.b.vencimento || '').localeCompare(String(x.b.vencimento || '')));
  const ed = boletoEmEdicao && todos.find(({ b }) => b.id === boletoEmEdicao);
  const soma = f => sum(todos.filter(({ b }) => f(b)), ({ b }) => b.valor);
  const mes = hoje().slice(0, 7);
  const chip = (k, l) => `<button class="chip ${filtroBol === k ? 'on' : ''}" data-act="bol-filtro" data-st="${k}">${l}</button>`;
  $app.innerHTML = `
  <div class="page-h"><div><h1>Boletos</h1><p class="muted">Boletos de todas as obras</p></div>
    ${formBolAberto || ed ? '' : '<button class="btn amber" data-act="bol-novo">+ Novo boleto</button>'}</div>
  <div class="kpis">
    ${kpi('Em aberto', brl(soma(b => b.status === 'emitido')), `${todos.filter(({ b }) => b.status === 'emitido').length} boleto(s)`)}
    ${kpi('Vencidos', brl(soma(vencidoBol)), `${todos.filter(({ b }) => vencidoBol(b)).length} boleto(s)`, soma(vencidoBol) ? 'bad' : '')}
    ${kpi('Pedidos de clientes', String(todos.filter(({ b }) => b.status === 'solicitado').length), 'aguardando emissão', todos.some(({ b }) => b.status === 'solicitado') ? 'warn' : '')}
    ${kpi('Recebidos no mês', brl(soma(b => b.status === 'pago' && String(b.pagoEm || '').startsWith(mes))), 'boletos pagos', 'ok')}
  </div>
  ${formBolAberto || ed ? (db.obras.length ? formBoleto(ed ? ed.o : null, ed ? ed.b : null) : `<section class="card"><p>Cadastre uma obra antes de criar boletos. <a href="#/construtor/nova">+ Nova obra</a></p></section>`) : ''}
  <section class="card">
    <div class="row filtros">${chip('', 'Todos')}${chip('solicitado', 'Pedidos')}${chip('emitido', 'Em aberto')}${chip('vencido', 'Vencidos')}${chip('pago', 'Pagos')}${chip('cancelado', 'Cancelados')}</div>
    ${lista.length ? `<div class="boletos">${lista.map(({ o, b }) => `<div class="bol-obra"><a href="#/construtor/obra/${o.id}/boletos">${esc(o.nome)}</a> <span class="muted">· ${esc(o.cliente || '')}</span></div>${cartaoBoleto(o, b, true)}`).join('')}</div>`
      : vazio(filtroBol ? 'Nenhum boleto com este filtro.' : 'Nenhum boleto ainda. Clique em "+ Novo boleto".')}
  </section>`;
}

function secaoBoletosCliente(o) {
  const bs = ordenarBol(o.boletos).filter(b => b.status !== 'cancelado');
  return `<section class="card"><div class="card-h"><h2>Boletos</h2>
      <button class="btn sm ghost" data-act="bol-pedir-abrir">Solicitar boleto</button></div>
    <form data-form="pedir-boleto" data-obra="${o.id}" class="pedir-boleto" hidden>
      <div class="fgrid">
        <label>Valor (R$)<input name="valor" type="number" step="0.01" min="1" required></label>
        <label>Vencimento desejado<input name="vencimento" type="date" min="${hoje()}" required></label>
        <label class="span2">Observação (opcional)<input name="observacao" placeholder="Ex.: referente à parcela de janeiro"></label>
      </div>
      <div class="row end"><button type="button" class="btn ghost sm" data-act="bol-pedir-fechar">Cancelar</button><button class="btn amber sm">Enviar pedido</button></div>
    </form>
    ${bs.length ? `<div class="boletos">${bs.map(b => cartaoBoleto(o, b, false)).join('')}</div>` : '<p class="muted">Prefere pagar com boleto? Clique em "Solicitar boleto" e o construtor emite para você.</p>'}
  </section>`;
}

/* ---------------- Eventos ---------------- */
// ao trocar de tela, descarta fotos escolhidas e não publicadas
window.addEventListener('hashchange', () => { fotosEscolhidas = []; boletoEmEdicao = null; formBolAberto = false; bolRascunho = null; visor = null; desenharVisor(); });

document.addEventListener('change', e => {
  const t = e.target;
  // menu Boletos: ao escolher a obra, preenche nome, CPF/CNPJ e e-mail do cliente
  if (t.matches('[data-bol-obra]')) {
    const o = obra(t.value), f = t.form;
    if (o) {
      f.querySelector('#bol-pag-nome').value = o.cliente || '';
      f.querySelector('#bol-pag-doc').value = o.clienteDoc || '';
      f.querySelector('#bol-pag-email').value = (o.clienteConta && o.clienteConta.email) || '';
    }
  }
  if (t.matches('form[data-form="diario-fotos"] input[type=file]')) {
    const novas = [...t.files].filter(f => f.type.startsWith('image/'));
    fotosEscolhidas = [...fotosEscolhidas, ...novas].slice(0, MAX_FOTOS);
    if (novas.length + fotosEscolhidas.length > MAX_FOTOS) toast(`Máximo de ${MAX_FOTOS} fotos por anotação.`);
    t.value = '';
    atualizarPreviaFotos();
  }
});

document.addEventListener('input', e => {
  if (e.target.id !== 'bol-linha') return;
  const an = analisarLinha(e.target.value), out = document.getElementById('bol-check');
  if (!out) return;
  if (!an.ok) { out.innerHTML = an.erro ? `<span class="txt-bad">⚠ ${esc(an.erro)}</span>` : ''; return; }
  out.innerHTML = `<span class="txt-ok">✓ Linha conferida${an.valor ? ` · ${brl(an.valor)}` : ''}${an.vencimento ? ` · vence ${fdata(an.vencimento)}` : ''}</span>`;
  if (an.valor) document.getElementById('bol-valor').value = an.valor.toFixed(2);
  if (an.vencimento) document.getElementById('bol-venc').value = an.vencimento;
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-foto], [data-act]');
  if (!t) return;
  if (t.dataset.foto) return abrirVisor(t.dataset.foto, +t.dataset.i);
  const act = t.dataset.act;
  if (act === 'visor-fechar' || (act == null && t.id === 'visor')) { visor = null; return desenharVisor(); }
  if (act === 'visor-prox') { visor.i = (visor.i + 1) % visor.fotos.length; return desenharVisor(); }
  if (act === 'visor-ant') { visor.i = (visor.i - 1 + visor.fotos.length) % visor.fotos.length; return desenharVisor(); }
  if (act === 'foto-tirar') { fotosEscolhidas.splice(+t.dataset.i, 1); return atualizarPreviaFotos(); }
  if (document.body.classList.contains('ocupado')) return;
  if (act === 'bol-pedir-abrir') { const f = document.querySelector('.pedir-boleto'); if (f) { f.hidden = false; f.querySelector('input').focus(); } }
  if (act === 'bol-pedir-fechar') { const f = document.querySelector('.pedir-boleto'); if (f) f.hidden = true; }
  if (act === 'bol-emitir') { boletoEmEdicao = t.dataset.id; render(); document.getElementById('bol-linha')?.focus(); }
  if (act === 'bol-cancelar-edicao') { boletoEmEdicao = null; formBolAberto = false; bolRascunho = null; render(); }
  if (act === 'bol-modo') { e.preventDefault(); modoBol = t.dataset.modo; render(); }
  if (act === 'bol-asaas-sync') {
    let r;
    await acao(async () => { r = await store.asaas('atualizar', { boletoId: t.dataset.id }); });
    if (r) toast(r.status === 'pago' ? 'Pago! O valor entrou no registro de pagamentos.' : r.status === 'cancelado' ? 'Este boleto foi cancelado no Asaas.' : 'Ainda não consta pagamento no Asaas.');
  }
  if (act === 'bol-asaas-simpago') {
    await acao(() => store.asaas('simular-pago', { boletoId: t.dataset.id }), 'Pagamento simulado: o boleto ficou pago e o valor entrou nos pagamentos do cliente');
  }
  if (act === 'bol-novo') { formBolAberto = true; render(); document.querySelector('form[data-form=boleto] select, #bol-linha')?.focus(); }
  if (act === 'bol-filtro') { filtroBol = t.dataset.st; render(); }
  if (act === 'bol-pago') {
    const o = obra(t.dataset.obra), b = o.boletos.find(x => x.id === t.dataset.id);
    if (!confirm(`Confirmar o recebimento de ${brl(b.valor)}? O valor entra no registro de pagamentos do cliente.`)) return;
    await acao(async () => {
      await store.alterar(o.id, 'boletos', b.id, { status: 'pago', pagoEm: hoje() });
      await store.inserir(o.id, 'pagamentos', { data: hoje(), valor: +b.valor, forma: 'Boleto', descricao: b.descricao || 'Boleto' });
    }, 'Boleto marcado como pago');
  }
  if (act === 'bol-cancelar') {
    const b = (obra(t.dataset.obra).boletos || []).find(x => x.id === t.dataset.id) || {};
    if (!confirm(b.asaasId ? 'Cancelar este boleto? Ele também será cancelado no Asaas e não poderá mais ser pago.' : 'Cancelar este boleto? Lembre-se de cancelar também no seu banco.')) return;
    await acao(() => b.asaasId ? store.asaas('cancelar', { boletoId: b.id })
      : store.alterar(t.dataset.obra, 'boletos', t.dataset.id, { status: 'cancelado' }), 'Boleto cancelado');
  }
});
// fechar o visor clicando fora da foto
document.addEventListener('click', e => { if (visor && e.target.id === 'visor') { visor = null; desenharVisor(); } });

document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  const tipo = f.dataset.form;
  if (!['diario-fotos', 'boleto', 'boleto-asaas', 'pedir-boleto'].includes(tipo)) return;
  e.preventDefault();
  if (document.body.classList.contains('ocupado')) return;
  const d = Object.fromEntries(new FormData(f));
  const o = obra(f.dataset.obra || d.obraId);
  if (!o) { toast('Escolha a obra.', 'erro'); return; }

  if (tipo === 'boleto-asaas') {
    bolRascunho = d; // se der erro, o formulário volta preenchido
    await acao(async () => {
      await store.asaas('criar', {
        obraId: o.id, boletoId: boletoEmEdicao || undefined, valor: +d.valor, vencimento: d.vencimento, descricao: d.descricao || 'Boleto',
        pagador: { nome: d.nome.trim(), cpfCnpj: soDig(d.cpfCnpj), email: d.email.trim() },
        salvarDoc: soDig(d.cpfCnpj) !== soDig(o.clienteDoc),
      });
      boletoEmEdicao = null; formBolAberto = false; bolRascunho = null;
    }, 'Boleto gerado no Asaas e já disponível para o cliente');
  }

  if (tipo === 'diario-fotos') {
    const local = store.modo === 'local';
    await acao(async () => {
      const caminhos = [];
      for (const arq of fotosEscolhidas) {
        const blob = await comprimirImagem(arq, local ? 900 : 1600, local ? 0.6 : 0.78);
        caminhos.push(await store.enviarArquivo(o.id, blob, 'diario'));
      }
      await store.inserir(o.id, 'diario', { data: d.data, texto: d.texto, fotos: caminhos });
      fotosEscolhidas = [];
    }, 'Publicado no diário');
  }

  if (tipo === 'boleto') {
    const an = analisarLinha(d.linha);
    if (soDig(d.linha) && !an.ok) { toast(an.erro, 'erro'); return; }
    const pdf = f.querySelector('input[name=pdf]').files[0];
    if (!an.ok && !pdf) { toast('Informe a linha digitável ou anexe o PDF do boleto.', 'erro'); return; }
    if (pdf && pdf.size > 5 * 1024 * 1024) { toast('O PDF deve ter no máximo 5 MB.', 'erro'); return; }
    await acao(async () => {
      const arquivo = pdf ? await store.enviarArquivo(o.id, pdf, 'boletos') : '';
      const campos = { status: 'emitido', valor: +d.valor, vencimento: d.vencimento, linhaDigitavel: an.ok ? an.digitos : '', descricao: d.descricao || 'Boleto', arquivo };
      if (boletoEmEdicao) await store.alterar(o.id, 'boletos', boletoEmEdicao, campos);
      else await store.inserir(o.id, 'boletos', { ...campos, pedidoCliente: false });
      boletoEmEdicao = null; formBolAberto = false;
    }, 'Boleto disponível para o cliente');
  }

  if (tipo === 'pedir-boleto') {
    await acao(() => store.inserir(o.id, 'boletos', {
      status: 'solicitado', pedidoCliente: true, valor: +d.valor, vencimento: d.vencimento, observacao: d.observacao, descricao: 'Pedido do cliente',
    }), 'Pedido enviado ao construtor');
  }
});
