/* ===== Rotas, eventos e inicialização ===== */
const $app = document.getElementById('app');
const chats = {};          // conversa com a IA por obra (só na memória)
let telaLogin = 'entrar';  // entrar | cadastro | recuperar
const go = h => { if (location.hash === '#/' + h) render(); else location.hash = '#/' + h; };

function render() {
  const u = store.usuario;
  const [r, a, b, c] = location.hash.replace(/^#\/?/, '').split('/');
  renderSessao();
  if (store.recuperando && u) return viewNovaSenha();
  if (!u) return viewLogin();
  if (r === 'construtor') {
    if (u.papel !== 'construtor') return go('');
    const orc = db.orcamentos.find(x => x.id === b);
    if (a === 'nova') viewNova();
    else if (a === 'obra' && obra(b)) viewObra(obra(b), c || 'resumo');
    else if (a === 'orcamentos') viewOrcamentos();
    else if (a === 'orcamento' && b === 'novo') viewEditorOrc('novo');
    else if (a === 'orcamento' && orc) { if (c === 'ver') viewDocOrc(orc); else viewEditorOrc(b); }
    else if (a === 'dados') viewDados();
    else if (a === 'boletos') viewBoletos();
    else if (a) return go('construtor');
    else viewObras();
    return envolverShell(a === 'orcamentos' || a === 'orcamento' ? 'orcamentos' : a === 'dados' || a === 'boletos' ? a : 'obras');
  }
  if (r === 'cliente') return obra(a) ? viewCliente(obra(a), b || 'inicio') : go('');
  if (u.papel === 'construtor') return go('construtor');
  if (r !== 'vincular' && db.obras.length === 1) return go('cliente/' + db.obras[0].id);
  if (r) return go('vincular');
  return viewObrasCliente();
}

function renderSessao() {
  const el = document.getElementById('session');
  const u = store.usuario;
  if (!u) { el.innerHTML = store.modo === 'local' ? '<span class="pill">modo demonstração</span>' : ''; return; }
  el.innerHTML = `<span class="quem">${esc(u.nome || u.email)}</span><span class="pill">${u.papel === 'construtor' ? 'Construtor' : 'Cliente'}</span>
    <button class="btn ghost sm" data-act="sair">Sair</button>`;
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
    toast(err.message || 'Algo deu errado. Tente novamente.', 'erro');
    return false;
  } finally {
    document.body.classList.remove('ocupado');
    render();
  }
}

function toast(msg, tipo = '') {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast ' + tipo; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), tipo === 'erro' || tipo === 'longo' ? 6000 : 2500);
}

const pctDe = o => Math.round(progressoGeral(o) * 10) / 10;

/* ---------- Cliques ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]');
  if (!t || document.body.classList.contains('ocupado')) return;
  const { act, id, lista } = t.dataset;
  const o = t.dataset.obra && obra(t.dataset.obra);

  if (act === 'tela') { telaLogin = t.dataset.tela; render(); }
  if (act === 'demo-login') await acao(() => store.entrar(t.dataset.email, 'demo123'));
  if (act === 'sair') { Object.keys(chats).forEach(k => delete chats[k]); history.replaceState(null, '', '#/'); telaLogin = 'entrar'; await acao(() => store.sair(), null, { recarregar: false }); }
  if (act === 'remover' && o && confirm('Remover este registro?')) {
    await acao(async () => {
      await store.remover(o.id, lista, id);
      if (lista === 'etapas') await store.salvarHistorico(o.id, hoje(), pctDe({ etapas: o.etapas.filter(x => x.id !== id) }));
    }, 'Registro removido');
  }
  if (act === 'excluir-obra' && o && confirm(`Excluir a obra "${o.nome}" e todos os registros? Não é possível desfazer.`)) {
    history.replaceState(null, '', '#/construtor');
    await acao(() => store.excluirObra(o.id), 'Obra excluída');
  }
  if (act === 'desvincular' && o && confirm('Remover o acesso deste cliente à obra? Ele poderá se vincular de novo usando o código.')) {
    await acao(() => store.desvincularCliente(o.id), 'Acesso do cliente removido');
  }
  if (act === 'exemplo') {
    let novo;
    if (await acao(async () => { novo = await store.importarObra(exemplo()); }, 'Obra de exemplo criada')) go(`construtor/obra/${novo}/resumo`);
  }
  if (act === 'reset-demo' && confirm('Restaurar os dados de demonstração? Tudo que foi cadastrado neste navegador será apagado.')) {
    store.resetarDemo(); await acao(async () => { await store.sair(); }, 'Demonstração restaurada', { recarregar: false });
  }
  if (act === 'copiar') { navigator.clipboard.writeText(t.dataset.texto).then(() => toast('Código copiado')); }
  if (act === 'sugestao' && o) perguntar(o, t.textContent);
});

/* ---------- Campos alterados ---------- */
document.addEventListener('change', async e => {
  const t = e.target.closest('[data-chg]');
  if (!t) return;
  if (t.dataset.chg === 'filtro') return render();
  const o = obra(t.dataset.obra);
  if (t.dataset.chg === 'etapa' && o) {
    const et = o.etapas.find(x => x.id === t.dataset.id);
    const campo = t.dataset.campo;
    let v = t.type === 'text' ? t.value : +t.value;
    if (campo === 'progresso') v = Math.max(0, Math.min(100, v));
    et[campo] = v; // atualiza já na tela para calcular o novo % geral
    await acao(async () => {
      await store.alterar(o.id, 'etapas', et.id, { [campo]: v });
      if (campo === 'progresso' || campo === 'peso') await store.salvarHistorico(o.id, hoje(), pctDe(o));
    });
  }
});

// sliders mostram o valor enquanto arrasta
document.addEventListener('input', e => {
  if (e.target.matches('input[type=range][data-campo=progresso]')) {
    const out = e.target.parentElement.querySelector('output');
    if (out) out.textContent = e.target.value + '%';
  }
});

/* ---------- Formulários ---------- */
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  if (document.body.classList.contains('ocupado')) return;
  const d = Object.fromEntries(new FormData(f));
  const o = f.dataset.obra && obra(f.dataset.obra);
  const tipo = f.dataset.form;

  if (tipo === 'chat') return perguntar(o, d.q);
  if (tipo === 'entrar') return acao(() => store.entrar(d.email, d.senha));
  if (tipo === 'cadastro') {
    return acao(async () => {
      const r = await store.cadastrar({ nome: d.nome.trim(), email: d.email, senha: d.senha, papel: d.papel });
      if (r.confirmar) {
        telaLogin = 'entrar';
        toast(`Conta criada! Enviamos um e-mail de confirmação para ${d.email}. Confirme e depois entre com sua senha${d.codigo ? ' — aí é só informar o código da obra' : ''}.`, 'longo');
        return;
      }
      toast('Bem-vindo(a) ao ObraClara!');
      if (d.papel === 'cliente' && d.codigo && d.codigo.trim()) {
        try { await store.vincularObra(d.codigo); } catch (err) { toast(err.message, 'erro'); }
      }
    });
  }
  if (tipo === 'recuperar') {
    return acao(async () => { await store.recuperarSenha(d.email); telaLogin = 'entrar'; }, 'Se o e-mail estiver cadastrado, você receberá o link em instantes.', { recarregar: false });
  }
  if (tipo === 'nova-senha') {
    if (await acao(() => store.novaSenha(d.senha), 'Senha alterada!')) go('');
    return;
  }
  if (tipo === 'vincular') {
    let id;
    if (await acao(async () => { id = await store.vincularObra(d.codigo); }, 'Obra vinculada!')) go('cliente/' + id);
    return;
  }
  if (tipo === 'nova-obra') {
    let id;
    const campos = { nome: d.nome, cliente: d.cliente, endereco: d.endereco, inicio: d.inicio, prazo: d.prazo,
      orcamento: +d.orcamento || 0, taxaAdm: +d.taxaAdm || 0, construtor: d.construtor };
    if (await acao(async () => { id = await store.criarObra(campos, d.padrao === 'on'); }, 'Obra criada')) go(`construtor/obra/${id}/config`);
    return;
  }
  if (tipo === 'config') {
    return acao(() => store.salvarObra(o.id, { nome: d.nome, cliente: d.cliente, clienteDoc: soDig(d.clienteDoc), endereco: d.endereco, inicio: d.inicio, prazo: d.prazo,
      orcamento: +d.orcamento || 0, taxaAdm: +d.taxaAdm || 0, construtor: d.construtor, codigo: d.codigo.trim().toUpperCase() || o.codigo }), 'Dados da obra salvos');
  }
  if (tipo === 'memorial') return acao(() => store.salvarObra(o.id, { memorial: d.memorial }), 'Memorial salvo');

  const novos = {
    ambiente: ['ambientes', { nome: d.nome, comp: +d.comp, larg: +d.larg, pe: +d.pe, aberturas: +d.aberturas || 0, revest: +d.revest || 0, acabPiso: d.acabPiso, acabParede: d.acabParede }],
    etapa: ['etapas', { nome: d.nome, peso: +d.peso || 1, progresso: 0, custoPrevisto: +d.custoPrevisto || 0, ordem: o && o.etapas.length }],
    gasto: ['gastos', { data: d.data, descricao: d.descricao, categoria: d.categoria, etapaId: d.etapaId, valor: +d.valor, material: d.material, quantidade: d.quantidade ? +d.quantidade : '' }],
    pagamento: ['pagamentos', { data: d.data, valor: +d.valor, forma: d.forma, descricao: d.descricao }],
    diario: ['diario', { data: d.data, texto: d.texto }],
  }[tipo];
  if (novos && o) {
    await acao(async () => {
      await store.inserir(o.id, novos[0], novos[1]);
      if (tipo === 'etapa') await store.salvarHistorico(o.id, hoje(), pctDe({ etapas: [...o.etapas, novos[1]] }));
    }, 'Registro adicionado');
  }
});

function perguntar(o, q) {
  if (!o || !q || !q.trim()) return;
  const c = chats[o.id] = chats[o.id] || [];
  c.push({ de: 'voce', txt: q.trim() }, { de: 'ia', txt: responderIA(o, q) });
  render();
  const box = document.querySelector('.chat-msgs'); if (box) box.scrollTop = box.scrollHeight;
  const inp = document.querySelector('form[data-form=chat] input'); if (inp) inp.focus();
}

/* ---------- Inicialização ---------- */
(async function iniciar() {
  $app.innerHTML = '<p class="carregando-txt">Carregando…</p>';
  try {
    await store.iniciar();
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="card estreito"><h2>Não foi possível conectar</h2><p>${esc(err.message)}</p><p class="nota">Confira os dados em config.js e sua conexão com a internet.</p></div>`;
    return;
  }
  // links de confirmação de e-mail / recuperação de senha chegam com tokens no endereço
  if (/access_token|error_description|type=/.test(location.hash)) {
    const erro = new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (erro) toast('O link expirou ou é inválido. Peça um novo.', 'erro');
    history.replaceState(null, '', location.pathname + '#/');
  }
  window.addEventListener('hashchange', render);
  // tempo real: quando algo muda no banco, a tela do cliente se atualiza sozinha
  store.ouvirMudancas(async () => {
    if (!store.usuario || !location.hash.startsWith('#/cliente') || document.body.classList.contains('ocupado')) return;
    await store.recarregar(); render();
  });
  render();
})();
