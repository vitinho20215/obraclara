/* ===== Rotas, eventos e inicialização ===== */
const $app = document.getElementById('app');
const chats = {};          // conversa com o assistente, por obra (só na memória)
const filtros = {};        // filtros escolhidos nas listas
let telaLogin = 'entrar';  // entrar | cadastro | recuperar
let etapaAberta = null;    // etapa expandida no cronograma
let ultimaRota = null;
const go = h => { if (location.hash === '#/' + h) render(); else location.hash = '#/' + h; };

const TELAS = { inicio: modInicio, planejamento: modPlanejamento, orcamento: modOrcamento, financeiro: modFinanceiro, cronograma: modCronograma,
  compras: modCompras, contratos: modContratos, diario: modDiario, documentos: modDocumentos, assistente: modAssistente };

function render() {
  const u = store.usuario;
  const [r, a, b, c] = location.hash.replace(/^#\/?/, '').split('/');
  const rota = location.hash;
  if (store.recuperando && u) viewNovaSenha();
  else if (!u) viewLogin();
  else if (r === 'obra' && obra(a)) {
    const mod = TELAS[b] ? b : 'inicio';
    telaObra(obra(a), mod, TELAS[mod](obra(a), c));
  } else if (r === 'obras') viewObras();
  else if (r) return go('');
  else if (db.obras.length === 1) return go(`obra/${db.obras[0].id}/inicio`);
  else viewObras();
  renderTopo();
  const box = document.querySelector('.chat-msgs'); if (box) box.scrollTop = box.scrollHeight;
  // trocou de tela: leva o foco ao título (leitores de tela anunciam a página nova) e volta ao topo
  if (rota !== ultimaRota) {
    ultimaRota = rota;
    document.body.classList.remove('menu-aberto');
    window.scrollTo(0, 0);
    const h = document.getElementById('titulo');
    if (h) h.focus({ preventScroll: true });
    const m = TELAS[b] && modInfo(b);
    document.title = `${m ? m[3] + ' · ' : ''}ObraClara`;
  }
}

// Executa uma operação no banco mostrando carregamento e erros; depois recarrega e redesenha
async function acao(fn, msgOk, { recarregar = true } = {}) {
  document.body.classList.add('ocupado');
  try {
    await fn();
    if (recarregar && store.usuario) await store.recarregar();
    if (msgOk) toast(msgOk);
    return true;
  } catch (err) {
    console.error(err);
    const msg = err.message || 'Algo deu errado. Tente novamente.';
    const dlgErro = document.querySelector('#dlg[open] #dlg-erro');
    if (dlgErro) dlgErro.textContent = msg; else toast(msg, 'erro');
    return false;
  } finally {
    document.body.classList.remove('ocupado');
    render();
  }
}

function toast(msg, tipo = '') {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast ' + tipo; t.textContent = msg;
  t.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), tipo === 'erro' || tipo === 'longo' ? 7000 : 3000);
}

const pctDe = o => Math.round(progressoGeral(o) * 10) / 10;

/* ---------- Cliques ---------- */
document.addEventListener('click', async e => {
  // toque fora do menu lateral (celular) fecha o menu
  if (document.body.classList.contains('menu-aberto') && !e.target.closest('.lateral, .btn-menu')) {
    document.body.classList.remove('menu-aberto'); document.querySelector('.btn-menu').setAttribute('aria-expanded', 'false');
  }
  const t = e.target.closest('[data-act]');
  if (!t || document.body.classList.contains('ocupado')) return;
  const { act, id, lista } = t.dataset;
  const o = t.dataset.obra && obra(t.dataset.obra);

  switch (act) {
    case 'tela': telaLogin = t.dataset.tela; return render();
    case 'demo-login': return acao(() => store.entrar(t.dataset.email, 'demo123'));
    case 'sair': Object.keys(chats).forEach(k => delete chats[k]); history.replaceState(null, '', '#/'); telaLogin = 'entrar'; return acao(() => store.sair(), null, { recarregar: false });
    case 'acess': return mudarAcess(t.dataset.campo);
    case 'menu': { const ab = document.body.classList.toggle('menu-aberto'); t.setAttribute('aria-expanded', ab); if (ab) document.querySelector('.menu a').focus(); return; }
    case 'form': return abrirForm(t.dataset.form, t.dataset.obra, id, { ...t.dataset });
    case 'dlg-fechar': return fecharForm();
    case 'filtro': filtros[t.dataset.f] = t.dataset.v; return render();
    case 'copiar': return navigator.clipboard.writeText(t.dataset.texto).then(() => toast('Código copiado'));
    case 'sugestao': return o && perguntar(o, t.textContent);
    case 'reset-demo':
      if (!confirm('Restaurar a demonstração? Tudo o que foi cadastrado neste navegador será apagado.')) return;
      store.resetarDemo(); return acao(() => store.sair(), 'Demonstração restaurada', { recarregar: false });
    case 'exemplo': {
      let novo;
      if (await acao(async () => { novo = await store.importarObra(exemplo()); }, 'Obra de exemplo criada')) go(`obra/${novo}/inicio`);
      return;
    }
  }
  if (!o) return;
  switch (act) {
    case 'remover':
      if (!confirm('Excluir este registro? Os arquivos anexados também serão apagados.')) return;
      return acao(async () => {
        await store.remover(o.id, lista, id);
        if (lista === 'etapas') await store.salvarHistorico(o.id, hoje(), pctDe({ etapas: o.etapas.filter(x => x.id !== id) }));
        fecharForm();
      }, 'Excluído');
    case 'excluir-obra':
      if (!confirm(`Excluir a obra "${o.nome}" com todos os registros, fotos e documentos? Não dá para desfazer.`)) return;
      history.replaceState(null, '', '#/obras');
      return acao(() => store.excluirObra(o.id), 'Obra excluída');
    // Cronograma
    case 'etapa-avanco': {
      const v = +t.closest('.avanco').querySelector('input[type=range]').value;
      etapaAberta = id;
      return abrirForm('avanco', o.id, null, { etapa: id, pct: v });
    }
    case 'aba-etapa': {
      etapaAberta = id; abaEtapa[id] = t.dataset.aba;
      render();
      const nova = document.getElementById(`ab-${t.dataset.aba === 'fotos' ? 'fot' : 'and'}-${id}`);
      if (nova) nova.focus();
      return;
    }
    case 'ck': {
      const c = o.checklist.find(x => x.id === id);
      etapaAberta = c && c.etapaId;
      if (!c || c.status === t.dataset.st) return;
      if (t.dataset.st === 'problema') return abrirForm('ckProblema', o.id, null, { ck: id });
      return acao(() => store.alterar(o.id, 'checklist', id, { status: t.dataset.st, data: t.dataset.st === 'pendente' ? '' : hoje() }), t.dataset.st === 'ok' ? 'Conferido' : null);
    }
    // Documentação: tipo de obra decide a lista de documentos
    case 'tipo-obra': return acao(() => store.salvarObra(o.id, { plano: { ...o.plano, tipoObra: t.dataset.v } }), `Tipo de obra: ${nomeTipoObra(t.dataset.v)}`);
    case 'condominio': return acao(() => store.salvarObra(o.id, { plano: { ...o.plano, condominio: t.dataset.v === 'true' } }), 'Resposta salva');
    case 'tipo-alterar': mostrarTipo[o.id] = true; render(); { const b = document.querySelector('[data-act=tipo-obra][aria-pressed=true]'); if (b) b.focus(); } return;
    case 'tipo-pronto': mostrarTipo[o.id] = false; render(); document.getElementById('titulo').focus(); return;
    case 'doc-na': {
      const na = (o.plano && o.plano.docsNA) || [], tp = t.dataset.tipo, tira = na.includes(tp);
      return acao(() => store.salvarObra(o.id, { plano: { ...o.plano, docsNA: tira ? na.filter(x => x !== tp) : [...na, tp] } }), tira ? 'Documento incluído de novo' : 'Marcado como "não se aplica"');
    }
    case 'ck-sugerir': etapaAberta = id || etapaAberta; return acao(() => store.inserirVarios(o.id, 'checklist', checklistDe(o, id ? o.etapas.filter(x => x.id === id) : o.etapas)), 'Itens incluídos');
    // Diário e contratos
    case 'ocorrencia-resolver': return acao(() => store.alterar(o.id, 'diario', id, { status: 'resolvida' }), 'Ocorrência resolvida');
    case 'aditivo-remover': {
      const c = o.contratados.find(x => x.id === id);
      if (!c || !confirm('Excluir este aditivo?')) return;
      return acao(() => store.alterar(o.id, 'contratados', id, { aditivos: c.aditivos.filter((_, i) => i !== +t.dataset.i) }), 'Aditivo excluído');
    }
    // Compras e cotações
    case 'compra-entregue': return acao(() => store.alterar(o.id, 'compras', id, { status: 'entregue', entregueEm: hoje() }), 'Entrega registrada');
    case 'compras-sugerir': {
      const nec = necessidadeMateriais(o);
      const novos = Object.entries(MATERIAIS).filter(([k, m]) => nec[k] > 0 && !o.compras.some(x => x.item === m.nome))
        .map(([k, m]) => ({ item: m.nome, quantidade: Math.ceil(nec[k]), un: m.un, etapaId: '', status: 'cotar', fornecedor: '', valor: 0, frete: 0, condicoes: '', previsao: '', entregueEm: '', arquivo: '' }));
      if (!novos.length) return toast('Esses materiais já estão na lista.');
      return acao(() => store.inserirVarios(o.id, 'compras', novos), `${novos.length} material(is) adicionado(s)`);
    }
    case 'orc-st': return acao(() => store.alterar(o.id, 'orcamentos', id, { status: t.dataset.st }), t.dataset.st === 'descartado' ? 'Cotação descartada' : 'Cotação reaberta');
    case 'orc-escolher': {
      const x = o.orcamentos.find(k => k.id === id), total = totalOrc(x);
      const cadastrar = !o.contratados.some(c => c.nome === x.fornecedor) && confirm(`Escolher ${x.fornecedor} (${brl0(total)}).\n\nCadastrar também em "Contratos e profissionais" com esse valor?`);
      return acao(async () => {
        await store.alterar(o.id, 'orcamentos', id, { status: 'escolhido' });
        if (cadastrar) await store.inserir(o.id, 'contratados', { tipo: 'Empreiteiro', nome: x.fornecedor, servico: x.servico || '', telefone: '', valorCombinado: total, observacao: x.condicoes ? 'Pagamento: ' + x.condicoes : '', arquivo: x.arquivo || '', aditivos: [] });
      }, cadastrar ? 'Cotação escolhida e profissional cadastrado' : 'Cotação escolhida');
    }
    // Projeto + IA
    case 'ia-projeto': {
      let r;
      if (await acao(async () => { r = await store.lerComIA('projeto', o.id, o.projetoPdf); }, null, { recarregar: false }) && r) {
        if (!r.ambientes || !r.ambientes.length) return toast('A IA não encontrou cômodos com medidas neste PDF. ' + (r.observacoes || ''), 'longo');
        iaProjeto[o.id] = r; render();
      }
      return;
    }
    case 'ia-projeto-descartar': delete iaProjeto[o.id]; return render();
    case 'ia-projeto-salvar': {
      const novos = iaProjeto[o.id].ambientes.map(x => ({ nome: x.nome, comp: +x.comp || 0, larg: +x.larg || 0, pe: +x.pe || 2.8, aberturas: +x.aberturas || 0, revest: +x.revest || 0, acabPiso: x.acabPiso || '', acabParede: x.acabParede || '' }));
      const subst = t.dataset.modo === 'substituir';
      if (subst && !confirm(`Trocar os ${o.ambientes.length} cômodos atuais pelos ${novos.length} lidos pela IA?`)) return;
      return acao(async () => {
        if (subst) for (const a of o.ambientes) await store.remover(o.id, 'ambientes', a.id);
        await store.inserirVarios(o.id, 'ambientes', novos);
        delete iaProjeto[o.id];
      }, 'Medidas salvas');
    }
  }
});

/* ---------- Cotação: itens e leitura do PDF pela IA (dentro da janela) ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('#dlg [data-act^="cot-"]');
  if (!t || !dlg) return;
  const tb = document.getElementById('cot-itens');
  if (t.dataset.act === 'cot-item-add') { tb.insertAdjacentHTML('beforeend', linhaItem({ descricao: '', un: 'm²', qtd: '', unit: '' })); tb.lastElementChild.querySelector('input').focus(); }
  if (t.dataset.act === 'cot-item-rem') { const tr = t.closest('tr'); if (tb.children.length > 1) tr.remove(); else tr.querySelectorAll('input').forEach(i => { i.value = ''; }); }
  if (t.dataset.act === 'cot-ia') {
    const o = obra(dlg.obraId), inp = document.querySelector('#dlg input[name=arquivo]'), arq = inp.files[0], st = document.getElementById('cot-ia-st');
    let caminho = dlg.extra.arquivoIA || (dlg.item && dlg.item.arquivo);
    if (arq && arq.type !== 'application/pdf') { st.textContent = 'Envie o PDF da proposta.'; return; }
    if (!arq && !caminho) { st.textContent = 'Escolha o PDF primeiro.'; inp.focus(); return; }
    t.disabled = true; st.textContent = 'Lendo o PDF… pode levar até 1 minuto.';
    try {
      if (arq) {
        if (dlg.extra.arquivoIA) store.removerArquivos([dlg.extra.arquivoIA]);
        caminho = dlg.extra.arquivoIA = await enviarArquivoDoForm(document.getElementById('dlg-form'), o.id, 'orcamentos');
        inp.value = '';
      }
      const r = await store.lerComIA('orcamento', o.id, caminho);
      const f = document.getElementById('dlg-form');
      if (r.fornecedor && !f.elements.fornecedor.value) f.elements.fornecedor.value = r.fornecedor;
      if (r.itens && r.itens.length) tb.innerHTML = r.itens.map(linhaItem).join('');
      else if (r.valorTotal) f.elements.valor.value = r.valorTotal;
      st.innerHTML = `<span class="ok-campo">✓ ${r.simulado ? 'Simulação: ' : ''}${(r.itens || []).length} item(ns) lidos. Confira antes de salvar.</span>`;
    } catch (err) { st.innerHTML = `<span class="erro-campo">${esc(err.message)}</span>`; }
    finally { t.disabled = false; }
  }
});

/* ---------- Campos ---------- */
document.addEventListener('input', e => {
  if (e.target.matches('[data-etapa-range]')) e.target.parentElement.querySelector('output').textContent = e.target.value + '%';
});
document.addEventListener('toggle', e => {
  if (e.target.matches && e.target.matches('details.etapa')) { if (e.target.open) etapaAberta = e.target.dataset.etapa; else if (etapaAberta === e.target.dataset.etapa) etapaAberta = null; }
}, true);
document.addEventListener('keydown', e => {
  // Enter envia a pergunta; Shift+Enter quebra a linha
  if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'chat-q') { e.preventDefault(); e.target.form.requestSubmit(); }
  // abas: setas esquerda/direita trocam de aba
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.matches('[role=tab]')) {
    const irmas = [...e.target.parentElement.querySelectorAll('[role=tab]')];
    const prox = irmas[(irmas.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : -1) + irmas.length) % irmas.length];
    e.preventDefault(); prox.click();
  }
  if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) document.body.classList.remove('menu-aberto');
});
document.getElementById('dlg').addEventListener('close', () => { if (dlg) fecharForm(); });

/* ---------- Formulários ---------- */
document.addEventListener('submit', async e => {
  const f = e.target;
  e.preventDefault();
  if (document.body.classList.contains('ocupado')) return;
  if (f.id === 'dlg-form') return enviarForm(f);
  const d = Object.fromEntries(new FormData(f));
  const tipo = f.dataset.form;
  if (tipo === 'chat') { perguntar(obra(f.dataset.obra), d.q); return; }
  if (tipo === 'entrar') return acao(() => store.entrar(d.email, d.senha));
  if (tipo === 'cadastro') {
    return acao(async () => {
      const r = await store.cadastrar({ nome: d.nome.trim(), email: d.email, senha: d.senha });
      if (r.confirmar) { telaLogin = 'entrar'; toast(`Conta criada! Confirme pelo e-mail enviado para ${d.email} e depois entre.`, 'longo'); return; }
      toast('Bem-vindo(a) ao ObraClara!');
    });
  }
  if (tipo === 'recuperar') return acao(async () => { await store.recuperarSenha(d.email); telaLogin = 'entrar'; }, 'Se o e-mail estiver cadastrado, o link chega em instantes.', { recarregar: false });
  if (tipo === 'nova-senha') { if (await acao(() => store.novaSenha(d.senha), 'Senha alterada!')) go(''); }
});

/* ---------- Assistente ---------- */
async function perguntar(o, q) {
  if (!o || !q || !q.trim() || chats[o.id + ':ocupado']) return;
  const c = chats[o.id] = chats[o.id] || [];
  c.push({ role: 'user', content: q.trim() });
  const espera = { role: 'assistant', content: 'Pensando…', pensando: true };
  c.push(espera);
  chats[o.id + ':ocupado'] = true;
  render();
  try {
    // histórico alternado pessoa/IA, começando pela pessoa (perguntas que deram erro saem junto com o erro)
    let hist = [];
    for (const m of c) { if (m.pensando) continue; if (m.erro) { hist.pop(); continue; } hist.push({ role: m.role, content: m.content.slice(0, m.role === 'user' ? 2000 : 7000) }); }
    hist = hist.slice(-11);
    if (hist[0].role !== 'user') hist.shift();
    const r = await store.conversarIA(o.id, hist, contextoIA(o));
    Object.assign(espera, { content: r.resposta, pensando: false });
  } catch (err) {
    Object.assign(espera, { content: '⚠️ ' + err.message, pensando: false, erro: true });
  } finally {
    delete chats[o.id + ':ocupado'];
    if (location.hash.includes('/assistente')) { render(); const inp = document.getElementById('chat-q'); if (inp) inp.focus(); }
  }
}

/* ---------- Inicialização ---------- */
(async function iniciar() {
  $app.innerHTML = '<p class="carregando-txt">Carregando…</p>';
  try {
    await store.iniciar();
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="card estreito"><h1>Não foi possível conectar</h1><p>${esc(err.message)}</p><p class="muted">Confira sua conexão com a internet.</p></div>`;
    return;
  }
  if (/access_token|error_description|type=/.test(location.hash)) {
    const erro = new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (erro) toast('O link expirou ou é inválido. Peça um novo.', 'erro');
    history.replaceState(null, '', location.pathname + location.search + '#/');
  }
  window.addEventListener('hashchange', render);
  render();
})();
