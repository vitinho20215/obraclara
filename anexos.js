/* =====================================================================
   Fotos (diário e problemas), arquivos anexados e código de boleto
   ===================================================================== */

/* ---------------- Fotos ---------------- */
const MAX_FOTOS = 10;
let fotosEscolhidas = []; // arquivos escolhidos no formulário (antes de salvar)

const ehVideo = p => /\.(mp4|mov|webm)(\?|$)/i.test(p) || /^data:video/.test(p);
function miniaturas(fotos, grupo) {
  const lista = (fotos || []).filter(p => urlArquivo(p));
  if (!lista.length) return '';
  let n = 0;
  return `<div class="fotos">${lista.map(p => ehVideo(p) ? `<video src="${esc(urlArquivo(p))}" controls preload="metadata" aria-label="Vídeo da obra"></video>`
    : `<button type="button" class="foto" data-foto="${esc(grupo)}" data-i="${n++}" aria-label="Ampliar foto"><img src="${esc(urlArquivo(p))}" alt="" loading="lazy"></button>`).join('')}</div>`;
}

const campoFotos = () => `<div class="fotos-campo">
    <label class="btn sec sm">📷 Escolher fotos ou vídeos<input type="file" name="fotos" accept="image/*,video/*" multiple class="sr-only"></label>
    <span class="muted pequeno" id="fotos-info">Até ${MAX_FOTOS} arquivos. Fotos são reduzidas; vídeos até 50 MB.</span>
  </div>
  <div class="fotos-previa" id="fotos-previa"></div>`;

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
const qualidadeFoto = () => store.modo === 'local' ? [900, 0.6] : [1600, 0.78];

async function enviarFotos(obraId, pasta) {
  const caminhos = [];
  for (const arq of fotosEscolhidas) {
    if (arq.type.startsWith('video/')) {
      if (store.modo === 'local') throw new Error('Vídeos só podem ser enviados com o site online (o modo demonstração guarda pouco).');
      if (arq.size > 50 * 1024 * 1024) throw new Error(`O vídeo "${arq.name}" passa de 50 MB.`);
      caminhos.push(await store.enviarArquivo(obraId, arq, pasta));
    } else caminhos.push(await store.enviarArquivo(obraId, await comprimirImagem(arq, ...qualidadeFoto()), pasta));
  }
  return caminhos;
}

// Envia o arquivo de um campo <input name="arquivo"> (PDF até 10 MB, ou foto reduzida). Devolve '' se não houver.
async function enviarArquivoDoForm(f, obraId, pasta) {
  const inp = f.querySelector('input[type=file][name=arquivo]');
  const arq = inp && inp.files[0];
  if (!arq) return '';
  if (arq.type === 'application/pdf') {
    if (arq.size > 10 * 1024 * 1024) throw new Error('O PDF deve ter no máximo 10 MB.');
    return store.enviarArquivo(obraId, arq, pasta);
  }
  if (arq.type.startsWith('image/')) return store.enviarArquivo(obraId, await comprimirImagem(arq, ...qualidadeFoto()), pasta);
  throw new Error('Envie um PDF ou uma foto.');
}

function atualizarPreviaFotos() {
  const box = document.getElementById('fotos-previa'), info = document.getElementById('fotos-info');
  if (!box) return;
  box.innerHTML = fotosEscolhidas.map((f, i) => `<div class="previa">${f.type.startsWith('video/') ? '🎬' : `<img src="${URL.createObjectURL(f)}" alt="">`}<button type="button" class="icone" data-act="foto-tirar" data-i="${i}" aria-label="Tirar ${esc(f.name)}">✕</button></div>`).join('');
  if (info) info.textContent = fotosEscolhidas.length ? `${fotosEscolhidas.length} foto(s) selecionada(s)` : `Até ${MAX_FOTOS} fotos. Elas são reduzidas automaticamente antes do envio.`;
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

// Abre um arquivo guardado. No modo demonstração ele é um "data:" que o navegador não abre direto: vira um endereço temporário
async function abrirArquivo(p) {
  let u = urlArquivo(p);
  if (!u) return toast('Arquivo indisponível. Recarregue a página.', 'erro');
  if (u.startsWith('data:')) u = URL.createObjectURL(await (await fetch(u)).blob());
  if (/\.(jpe?g|png|webp)(\?|$)/i.test(u) || p.startsWith('data:image')) { visor = { fotos: [u], i: 0 }; return desenharVisor(); }
  window.open(u, '_blank', 'noopener');
}

/* ---------------- Código de boleto (linha digitável) ---------------- */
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
  if (d.length !== 47) return { ok: false, erro: `O código do boleto tem 47 números (aqui há ${d.length}).` };
  for (const [a, b] of [[0, 9], [10, 20], [21, 31]]) {
    if (mod10(d.slice(a, b)) !== +d[b]) return { ok: false, erro: 'Algum número parece errado: o dígito de conferência não bate. Confira o código.' };
  }
  const barra = d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
  if (mod11(barra.slice(0, 4) + barra.slice(5)) !== +barra[4]) return { ok: false, erro: 'O dígito geral não confere. Confira o código.' };
  const fator = +d.slice(33, 37), valor = +d.slice(37, 47) / 100;
  // fator de vencimento: desde 22/02/2025 a contagem recomeçou em 1000
  const vencimento = fator >= 1000 ? addDias('2025-02-22', fator - 1000) : '';
  return { ok: true, digitos: d, valor, vencimento, formatada: fmtLinha(d) };
}

/* ---------------- Eventos ---------------- */
// ao trocar de tela, descarta fotos escolhidas e não salvas
window.addEventListener('hashchange', () => { fotosEscolhidas = []; visor = null; desenharVisor(); });

document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('form[data-fotos] input[type=file][name=fotos]')) {
    const novas = [...t.files].filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'));
    if (novas.length + fotosEscolhidas.length > MAX_FOTOS) toast(`Máximo de ${MAX_FOTOS} fotos.`);
    fotosEscolhidas = [...fotosEscolhidas, ...novas].slice(0, MAX_FOTOS);
    t.value = '';
    atualizarPreviaFotos();
  }
});

document.addEventListener('input', e => {
  if (e.target.id !== 'bol-linha') return;
  const an = analisarLinha(e.target.value), out = document.getElementById('bol-check');
  if (!out) return;
  if (!an.ok) { out.innerHTML = an.erro ? `<span class="txt-bad">⚠ ${esc(an.erro)}</span>` : ''; return; }
  out.innerHTML = `<span class="txt-ok">✓ Código conferido${an.valor ? ` · ${brl(an.valor)}` : ''}${an.vencimento ? ` · vence ${fdata(an.vencimento)}` : ''}</span>`;
  if (an.valor) document.getElementById('bol-valor').value = an.valor.toFixed(2);
  if (an.vencimento) document.getElementById('bol-venc').value = an.vencimento;
});

document.addEventListener('click', e => {
  if (visor && e.target.id === 'visor') { visor = null; return desenharVisor(); }
  const t = e.target.closest('[data-foto], [data-act]');
  if (!t) return;
  if (t.dataset.foto) return abrirVisor(t.dataset.foto, +t.dataset.i);
  const act = t.dataset.act;
  if (act === 'visor-fechar') { visor = null; return desenharVisor(); }
  if (act === 'visor-prox') { visor.i = (visor.i + 1) % visor.fotos.length; return desenharVisor(); }
  if (act === 'visor-ant') { visor.i = (visor.i - 1 + visor.fotos.length) % visor.fotos.length; return desenharVisor(); }
  if (act === 'foto-tirar') { fotosEscolhidas.splice(+t.dataset.i, 1); return atualizarPreviaFotos(); }
  if (act === 'abrir-arq') abrirArquivo(t.dataset.p);
});
