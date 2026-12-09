{
const sb = supabase.createClient(LOJA_CONFIG.supabaseUrl, LOJA_CONFIG.supabaseKey);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const soDig = v => String(v ?? "").replace(/\D/g, "");
const fmtCep = v => { const d = soDig(v).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d; };
const foto = p => (p && p.foto_url) || "logo.jpg";
const safeUrl = u => (u && (/^https:\/\//.test(u) || /^\/?[\w-]+\.(jpe?g|png|webp)$/.test(u))) ? u : "logo.jpg";

const st = { cat: "", sessao: null, perfil: null, admin: false, produtos: [], config: null, frete: null, carrinho: {} };
try { st.carrinho = JSON.parse(localStorage.getItem("stars_carrinho") || "{}") || {}; } catch { st.carrinho = {}; }

function toast(msg, ms = 3200) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}
function salvarCarrinho() { try { localStorage.setItem("stars_carrinho", JSON.stringify(st.carrinho)); } catch {} }

/* ---------- modal ---------- */
function abrirModal(html) {
  $("#modalCaixa").innerHTML = `<button class="fechar" data-fechar-modal aria-label="Fechar">×</button>` + html;
  $("#modal").hidden = false;
  return $("#modalCaixa");
}
function fecharModal() { $("#modal").hidden = true; $("#modalCaixa").innerHTML = ""; }
$("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-fechar-modal]")) fecharModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") { fecharModal(); fecharCarrinho(); } });
function confirmar(texto, rotuloOk = "Confirmar") {
  return new Promise(res => {
    const c = abrirModal(`<h3>${esc(texto)}</h3><div class="acoes" style="margin-top:16px"><button class="btn perigo" id="cOk">${esc(rotuloOk)}</button><button class="btn leve" id="cNao">Cancelar</button></div>`);
    $("#cOk", c).onclick = () => { fecharModal(); res(true); };
    $("#cNao", c).onclick = () => { fecharModal(); res(false); };
  });
}

/* ---------- rotas ---------- */
const VISTAS = ["loja", "entrar", "conta", "admin"];
function rota() {
  let v = location.hash.slice(1) || "loja";
  if (!VISTAS.includes(v)) v = "loja";
  if (v === "conta" && !st.sessao) v = "entrar";
  if (v === "entrar" && st.sessao) v = "conta";
  if (v === "admin" && !st.admin) v = st.sessao ? "conta" : "entrar";
  VISTAS.forEach(n => ($("#v-" + n).hidden = n !== v));
  $$(".categorias a[data-cat]").forEach(a => a.classList.toggle("atual", v === "loja" && a.dataset.cat === st.cat));
  $("#lnkAdmin").classList.toggle("atual", v === "admin");
  if (v === "conta") renderConta();
  if (v === "admin") renderAdmin();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", rota);

/* ---------- produtos / vitrine ---------- */
async function carregarProdutos() {
  const { data, error } = await sb.from("products").select("*").order("ordem").order("created_at");
  if (error) { $("#grade").innerHTML = `<p class="vazio">Não foi possível carregar as peças agora. Tente recarregar a página.</p>`; return; }
  st.produtos = data;
  renderGrade(); renderCarrinho(); if (st.admin) renderListaAdm();
}
const CATS = ["Brincos", "Pingentes", "Colares"];
function renderGrade() {
  const q = $("#busca").value.trim().toLowerCase();
  const ativos = st.produtos.filter(p => p.ativo);
  const lista = ativos.filter(p => (!st.cat || p.categoria === st.cat) && (!q || (p.nome + " " + p.descricao + " " + p.categoria).toLowerCase().includes(q)));
  const ord = $("#ordem").value, pr = p => p.preco == null ? Infinity : +p.preco;
  if (ord === "menor") lista.sort((a, b) => pr(a) - pr(b));
  if (ord === "maior") lista.sort((a, b) => (b.preco == null ? -1 : +b.preco) - (a.preco == null ? -1 : +a.preco));
  if (ord === "nome") lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  if (ord === "novos") lista.sort((a, b) => b.created_at.localeCompare(a.created_at));
  $("#tituloVitrine").textContent = q ? `Resultados para “${$("#busca").value.trim()}”` : (st.cat || "Todos os produtos");
  $("#contagem").textContent = lista.length + (lista.length === 1 ? " produto" : " produtos");
  const usadas = [...new Set(ativos.map(p => p.categoria))];
  $("#chips").innerHTML = usadas.length > 1 ? [["", "Todos"], ...usadas.map(c => [c, c])].map(([v, t]) => `<button class="chip ${st.cat === v ? "on" : ""}" data-chip="${esc(v)}">${esc(t)}</button>`).join("") : "";
  const novo = Date.now() - 14 * 864e5;
  $("#grade").innerHTML = lista.length ? lista.map(p => {
    const esgotado = p.estoque === 0, temPreco = p.preco != null;
    const selo = esgotado ? `<span class="selo">Esgotado</span>` : (new Date(p.created_at) > novo ? `<span class="selo novo">Novidade</span>` : "");
    return `<article class="peca">
      <button class="foto" data-ver="${esc(p.id)}" aria-label="Ver ${esc(p.nome)}">${selo}<img src="${esc(safeUrl(foto(p)))}" alt="${esc(p.nome)}" loading="lazy"></button>
      <div class="corpo">
        <span class="cat">${esc(p.categoria)}</span>
        <h3 data-ver="${esc(p.id)}">${esc(p.nome)}</h3>
        ${temPreco ? `<span class="preco">${brl(p.preco)}</span><span class="pix-linha">à vista no Pix</span>` : `<span class="preco consultar">Preço sob consulta</span>`}
        ${esgotado ? `<button class="btn contorno" data-ver="${esc(p.id)}">Encomendar</button>` : temPreco ? `<button class="btn" data-add="${esc(p.id)}">Comprar</button>` : `<button class="btn contorno" data-ver="${esc(p.id)}">Ver detalhes</button>`}
      </div></article>`;
  }).join("") : `<p class="vazio">${q ? "Nenhum produto encontrado para essa busca." : "Nenhum produto nesta categoria ainda."}</p>`;
}
$("#ordem").addEventListener("change", renderGrade);
$("#chips").addEventListener("click", e => { const c = e.target.closest("[data-chip]"); if (c) filtrarCat(c.dataset.chip, false); });
function filtrarCat(cat, rolar = true) {
  st.cat = cat; $("#busca").value = ""; renderGrade();
  $$(".categorias a[data-cat]").forEach(a => a.classList.toggle("atual", a.dataset.cat === cat));
  if (rolar) setTimeout(() => (cat ? $("#vitrine").scrollIntoView() : window.scrollTo(0, 0)), 30);
}
$$(".categorias a[data-cat]").forEach(a => a.addEventListener("click", () => filtrarCat(a.dataset.cat)));
$("#formBusca").addEventListener("submit", e => {
  e.preventDefault(); if (location.hash !== "#loja") location.hash = "#loja";
  st.cat = ""; renderGrade(); setTimeout(() => $("#vitrine").scrollIntoView(), 50);
});
$("#busca").addEventListener("input", renderGrade);
$("#grade").addEventListener("click", e => {
  const a = e.target.closest("[data-add]"); if (a) return adicionar(a.dataset.add);
  const v = e.target.closest("[data-ver]"); if (v) verProduto(v.dataset.ver);
});
function verProduto(id) {
  const p = st.produtos.find(x => x.id === id); if (!p) return;
  const ok = p.preco != null && p.estoque !== 0;
  let qtd = 1;
  const zap = "https://wa.me/" + soDig(st.config?.whatsapp || "5562981933111") + "?text=" + encodeURIComponent("Olá! Tenho interesse no " + p.nome);
  const c = abrirModal(`<div class="det"><img src="${esc(safeUrl(foto(p)))}" alt="${esc(p.nome)}">
    <div class="info">
    <span class="pequena">${esc(p.categoria)}</span>
    <h2>${esc(p.nome)}</h2>
    ${p.preco != null ? `<div><span class="preco">${brl(p.preco)}</span><br><span class="pix-linha">à vista no Pix</span></div>` : `<span class="preco consultar">Preço sob consulta</span>`}
    ${p.estoque === 0 ? `<span class="selo" style="width:max-content">Esgotado</span>` : p.estoque != null ? `<span class="pequena">Restam ${esc(p.estoque)} unidade(s)</span>` : ""}
    ${ok ? `<div class="qtd-linha"><div class="qtd-box"><button id="mMenos" aria-label="Diminuir">−</button><span id="mQtd">1</span><button id="mMais" aria-label="Aumentar">+</button></div><button class="btn grande" id="mAdd">Comprar</button></div>`
         : `<a class="btn grande" href="${esc(zap)}" target="_blank" rel="noopener">${p.estoque === 0 ? "Encomendar pelo WhatsApp" : "Consultar pelo WhatsApp"}</a>`}
    <form class="cep-form" id="mCep"><label for="mCepIn">Calcule o frete e o prazo</label><div class="linha"><input id="mCepIn" inputmode="numeric" placeholder="Digite seu CEP" maxlength="9"><button class="btn contorno">Calcular</button></div><div class="res-frete" id="mCepRes"></div></form>
    <div class="desc"><b>Descrição</b><p>${esc(p.descricao)}</p></div>
    </div></div>`);
  if (ok) {
    const lim = p.estoque ?? 99;
    $("#mMenos", c).onclick = () => { qtd = Math.max(1, qtd - 1); $("#mQtd", c).textContent = qtd; };
    $("#mMais", c).onclick = () => { if (qtd < lim) qtd++; else toast("Só temos " + lim + " desta peça."); $("#mQtd", c).textContent = qtd; };
    $("#mAdd", c).onclick = () => { for (let i = 0; i < qtd; i++) adicionar(p.id, true); fecharModal(); abrirCarrinho(); };
  }
  const inp = $("#mCepIn", c); mascaraCep(inp);
  if (st.perfil?.cep) inp.value = fmtCep(st.perfil.cep);
  $("#mCep", c).onsubmit = e => { e.preventDefault(); freteSimples(inp.value, p.peso_g * qtd, $("#mCepRes", c), (+p.preco || 0) * qtd); };
}

/* ---------- carrinho ---------- */
function itensCarrinho() {
  return Object.entries(st.carrinho).map(([id, q]) => ({ p: st.produtos.find(x => x.id === id), q })).filter(i => i.p && i.p.ativo && i.p.preco != null);
}
function adicionar(id, silencioso) {
  const p = st.produtos.find(x => x.id === id); if (!p) return;
  const atual = st.carrinho[id] || 0;
  if (p.estoque != null && atual + 1 > p.estoque) return toast("Só temos " + p.estoque + " desta peça.");
  st.carrinho[id] = atual + 1; salvarCarrinho(); st.frete = null; renderCarrinho();
  if (!silencioso) toast("✓ " + p.nome + " adicionado ao carrinho");
}
function mudarQtd(id, d) {
  const p = st.produtos.find(x => x.id === id);
  let q = (st.carrinho[id] || 0) + d;
  if (p && p.estoque != null && q > p.estoque) { toast("Só temos " + p.estoque + " desta peça."); return; }
  if (q <= 0) delete st.carrinho[id]; else st.carrinho[id] = q;
  salvarCarrinho(); st.frete = null; renderCarrinho();
}
const pesoTotal = () => itensCarrinho().reduce((s, i) => s + i.p.peso_g * i.q, 0) + 80; // + embalagem
const subtotal = () => itensCarrinho().reduce((s, i) => s + Number(i.p.preco) * i.q, 0);
function renderCarrinho() {
  const itens = itensCarrinho();
  $("#qtdCarrinho").textContent = itens.reduce((s, i) => s + i.q, 0);
  $("#totalCab").textContent = brl(subtotal());
  $("#itensCarrinho").innerHTML = itens.length ? itens.map(({ p, q }) => `<div class="it">
      <img src="${esc(safeUrl(foto(p)))}" alt="">
      <div><b>${esc(p.nome)}</b><span class="pequena">${brl(p.preco)} cada</span>
        <div class="qtd"><button data-q="-1" data-id="${esc(p.id)}" aria-label="Diminuir">−</button><span>${q}</span><button data-q="1" data-id="${esc(p.id)}" aria-label="Aumentar">+</button></div></div>
      <b class="preco">${brl(p.preco * q)}</b></div>`).join("")
    : `<div class="carrinho-vazio"><svg viewBox="0 0 24 24" width="48" height="48"><path d="M3 4h2l2.2 11.2a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L20 8H6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><b>Seu carrinho está vazio</b><button class="btn" data-fechar>Ver produtos</button></div>`;
  $("#peCarrinho").hidden = !itens.length;
  const sub = subtotal();
  $("#tSub").textContent = brl(sub);
  const esc_ = st.frete?.escolhido;
  $("#tFrete").textContent = esc_ ? brl(esc_.valor) : "—";
  $("#tTotal").textContent = brl(sub + (esc_ ? esc_.valor : 0));
  renderOpcoesFrete();
}
function renderOpcoesFrete() {
  const box = $("#opcoesFrete");
  if (!st.frete) { box.innerHTML = ""; return; }
  const f = st.frete;
  box.innerHTML = `<span class="pequena">Entrega em ${esc(f.endereco.cidade)}-${esc(f.endereco.uf)}${f.estimativa ? " · valores estimados" : " · cotação Frenet"}</span>` +
    f.opcoes.map((o, i) => `<label class="opcao"><input type="radio" name="frete" value="${i}" ${f.escolhido === o ? "checked" : ""}> ${esc(o.servico)} <span class="pequena">${esc(o.prazo)}</span><span class="v">${brl(o.valor)}</span></label>`).join("");
}
$("#opcoesFrete").addEventListener("change", e => {
  if (e.target.name === "frete") { st.frete.escolhido = st.frete.opcoes[+e.target.value]; renderCarrinho(); }
});
$("#itensCarrinho").addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (b) mudarQtd(b.dataset.id, +b.dataset.q); });
function abrirCarrinho() {
  $("#carrinho").hidden = false; $("#veu").hidden = false;
  const inp = $("#cepCarrinho");
  if (!inp.value && st.perfil?.cep) inp.value = fmtCep(st.perfil.cep);
}
function fecharCarrinho() { $("#carrinho").hidden = true; $("#veu").hidden = true; }
$("#abrirCarrinho").onclick = abrirCarrinho;
$("#veu").onclick = fecharCarrinho;
$("#carrinho").addEventListener("click", e => { if (e.target.closest("[data-fechar]")) fecharCarrinho(); });

/* ---------- frete ---------- */
function mascaraCep(inp) { inp.addEventListener("input", () => (inp.value = fmtCep(inp.value))); }
mascaraCep($("#cepCarrinho"));
async function consultarFrete(cep, peso, valor = 0) {
  const d = soDig(cep);
  if (d.length !== 8) throw new Error("Digite um CEP com 8 números.");
  const { data, error } = await sb.functions.invoke("frete", { body: { cep: d, peso_g: peso, valor } });
  if (error) {
    let msg = "Não foi possível calcular o frete agora.";
    try { const j = await error.context.json(); if (j.erro) msg = j.erro; } catch {}
    throw new Error(msg);
  }
  return data;
}
async function freteSimples(cep, peso, out, valor = 0) {
  out.innerHTML = `<span class="pequena">Calculando…</span>`;
  try {
    const r = await consultarFrete(cep, peso + 80, valor);
    out.innerHTML = `<span class="pequena">Para ${esc(r.endereco.cidade)}-${esc(r.endereco.uf)}${r.estimativa ? " (estimativa)" : ""}</span><ul>` +
      r.opcoes.map(o => `<li><span>${esc(o.servico)} · ${esc(o.prazo)}</span><b>${brl(o.valor)}</b></li>`).join("") + "</ul>";
  } catch (e) { out.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
}
$("#formCepCarrinho").onsubmit = async e => {
  e.preventDefault(); $("#msgCarrinho").textContent = "";
  $("#opcoesFrete").innerHTML = `<span class="pequena">Calculando…</span>`;
  try {
    const r = await consultarFrete($("#cepCarrinho").value, pesoTotal(), subtotal());
    st.frete = { ...r, cep: soDig($("#cepCarrinho").value) };
    st.frete.escolhido = st.frete.opcoes[0];
    renderCarrinho();
  } catch (err) { st.frete = null; renderCarrinho(); $("#msgCarrinho").textContent = err.message; }
};

/* ---------- finalizar compra ---------- */
const enderecoCompleto = p => p && p.cep && p.rua && p.numero && p.bairro && p.cidade && p.uf;
$("#finalizar").onclick = async () => {
  $("#msgCarrinho").textContent = "";
  if (!itensCarrinho().length) return;
  if (!st.sessao) {
    try { sessionStorage.setItem("stars_voltar", "checkout"); } catch {}
    fecharCarrinho(); location.hash = "#entrar";
    mostrarMsgEntrar("Entre ou crie sua conta para finalizar a compra. Seu carrinho fica guardado.");
    return;
  }
  if (!enderecoCompleto(st.perfil)) {
    fecharCarrinho(); location.hash = "#conta"; toast("Complete seu endereço de entrega para continuar.", 4500); return;
  }
  // frete sempre para o CEP do cadastro
  const cepPerfil = soDig(st.perfil.cep);
  if (!st.frete || st.frete.cep !== cepPerfil) {
    $("#cepCarrinho").value = fmtCep(cepPerfil);
    try {
      const r = await consultarFrete(cepPerfil, pesoTotal(), subtotal());
      const antes = st.frete?.escolhido?.servico;
      st.frete = { ...r, cep: cepPerfil };
      st.frete.escolhido = st.frete.opcoes.find(o => o.servico === antes) || st.frete.opcoes[0];
      renderCarrinho();
    } catch (e) { $("#msgCarrinho").textContent = e.message; return; }
  }
  revisarPedido();
};
function revisarPedido() {
  const p = st.perfil, f = st.frete, itens = itensCarrinho(), sub = subtotal();
  const c = abrirModal(`<h2>Confirme seu pedido</h2>
    <div class="form">
      <div><b>Entregar para ${esc(p.nome)}</b><br><span>${esc(p.rua)}, ${esc(p.numero)}${p.complemento ? " — " + esc(p.complemento) : ""}<br>${esc(p.bairro)} · ${esc(p.cidade)}-${esc(p.uf)} · CEP ${esc(fmtCep(p.cep))}</span><br><a href="#conta" id="rvEnd">Alterar endereço</a></div>
      <div>${itens.map(i => `<div class="totais"><div><dt>${i.q}× ${esc(i.p.nome)}</dt><dd>${brl(i.p.preco * i.q)}</dd></div></div>`).join("")}</div>
      <div class="opcoes-frete">${f.opcoes.map((o, i) => `<label class="opcao"><input type="radio" name="rvFrete" value="${i}" ${f.escolhido === o ? "checked" : ""}> ${esc(o.servico)} <span class="pequena">${esc(o.prazo)}</span><span class="v">${brl(o.valor)}</span></label>`).join("")}</div>
      ${f.estimativa ? `<p class="pequena">O frete é uma estimativa; se o valor final do envio for diferente, a loja avisa antes do envio.</p>` : ""}
      <dl class="totais"><div><dt>Produtos</dt><dd>${brl(sub)}</dd></div><div><dt>Frete</dt><dd id="rvF">${brl(f.escolhido.valor)}</dd></div><div class="total"><dt>Total</dt><dd id="rvT">${brl(sub + f.escolhido.valor)}</dd></div></dl>
      <button class="btn grande" id="rvOk">Confirmar pedido</button><p class="erro" id="rvErro"></p>
    </div>`);
  $("#rvEnd", c).onclick = () => { fecharModal(); fecharCarrinho(); };
  c.addEventListener("change", e => {
    if (e.target.name !== "rvFrete") return;
    f.escolhido = f.opcoes[+e.target.value]; renderCarrinho();
    $("#rvF", c).textContent = brl(f.escolhido.valor); $("#rvT", c).textContent = brl(sub + f.escolhido.valor);
  });
  $("#rvOk", c).onclick = async ev => {
    ev.target.disabled = true;
    const pedido = {
      user_id: st.sessao.user.id,
      itens: itens.map(i => ({ id: i.p.id, nome: i.p.nome, preco: Number(i.p.preco), qtd: i.q })),
      subtotal: sub, frete_servico: f.escolhido.servico + (f.estimativa ? " (estimado)" : ""),
      frete_valor: f.escolhido.valor, frete_prazo: f.escolhido.prazo, total: +(sub + f.escolhido.valor).toFixed(2),
      endereco: { nome: p.nome, rua: p.rua, numero: p.numero, complemento: p.complemento, bairro: p.bairro, cidade: p.cidade, uf: p.uf, cep: p.cep, telefone: p.telefone }
    };
    const { data, error } = await sb.from("orders").insert(pedido).select().single();
    if (error) { $("#rvErro", c).textContent = "Não foi possível registrar o pedido. Tente de novo."; ev.target.disabled = false; return; }
    st.carrinho = {}; salvarCarrinho(); st.frete = null; renderCarrinho(); fecharCarrinho();
    pedidoFeito(data);
  };
}
function linkZap(pedido) {
  const num = soDig(st.config?.whatsapp || "5562981933111");
  const txt = `Olá! Fiz o pedido nº ${pedido.numero} na loja Stars & Ateliê:\n` +
    pedido.itens.map(i => `• ${i.qtd}× ${i.nome}`).join("\n") +
    `\nFrete: ${pedido.frete_servico} ${brl(pedido.frete_valor)}\nTotal: ${brl(pedido.total)}\nNome: ${pedido.endereco.nome}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(txt)}`;
}
function pedidoFeito(pedido) {
  const pix = st.config?.chave_pix;
  abrirModal(`<h2>Pedido nº ${esc(pedido.numero)} recebido! ✨</h2>
    <p>Total: <b>${brl(pedido.total)}</b> (produtos + frete ${esc(pedido.frete_servico)}).</p>
    ${pix ? `<p>Pague via Pix com a chave abaixo e envie o comprovante pelo WhatsApp:</p><div class="pix">${esc(pix)}</div>` : `<p>Para combinar o pagamento, fale com a loja pelo WhatsApp:</p>`}
    <div class="acoes" style="margin-top:14px">
      ${pix ? `<button class="btn leve" id="copiarPix">Copiar chave Pix</button>` : ""}
      <a class="btn" href="${esc(linkZap(pedido))}" target="_blank" rel="noopener">Enviar pedido no WhatsApp</a>
    </div>
    <p class="pequena">Você acompanha o status em Minha conta → Meus pedidos.</p>`);
  const cp = $("#copiarPix");
  if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(pix); toast("Chave Pix copiada"); } catch { toast("Selecione e copie a chave"); } };
}

/* ---------- ViaCEP no formulário de endereço ---------- */
$$(".cep-auto").forEach(inp => {
  mascaraCep(inp);
  inp.addEventListener("input", async () => {
    const d = soDig(inp.value); if (d.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then(x => x.json());
      if (r.erro) return toast("CEP não encontrado");
      const f = inp.form;
      if (r.logradouro) f.rua.value = r.logradouro;
      if (r.bairro) f.bairro.value = r.bairro;
      f.cidade.value = r.localidade || ""; f.uf.value = r.uf || "";
      (r.logradouro ? f.numero : f.rua).focus();
    } catch {}
  });
});

/* ---------- fotos: reduz antes de enviar ---------- */
function reduzirImagem(file, max = 1200) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      cv.toBlob(b => (b ? res(b) : rej(new Error("imagem"))), "image/jpeg", 0.86);
    };
    img.onerror = () => rej(new Error("Arquivo de imagem inválido"));
    img.src = url;
  });
}
async function enviarFoto(bucket, caminho, file, max) {
  const blob = await reduzirImagem(file, max);
  const { error } = await sb.storage.from(bucket).upload(caminho, blob, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return sb.storage.from(bucket).getPublicUrl(caminho).data.publicUrl;
}

/* ---------- login / cadastro ---------- */
function mostrarMsgEntrar(t) { const m = $("#msgEntrar"); m.textContent = t; m.hidden = !t; }
$$("#v-entrar .aba").forEach(b => b.onclick = () => {
  $$("#v-entrar .aba").forEach(x => x.classList.toggle("ativa", x === b));
  $("#formLogin").hidden = b.dataset.aba !== "login"; $("#formCadastro").hidden = b.dataset.aba !== "cadastro";
});
let fotoCadastro = null;
$("#formCadastro").foto.onchange = e => {
  fotoCadastro = e.target.files[0] || null;
  const pv = $("#prevFotoCad");
  pv.src = fotoCadastro ? URL.createObjectURL(fotoCadastro) : "logo.jpg";
};
$("#formLogin").onsubmit = async e => {
  e.preventDefault(); const f = e.target; const b = $("button", f); b.disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
  b.disabled = false;
  if (error) mostrarMsgEntrar(/confirm/i.test(error.message) ? "Confirme seu e-mail pelo link que enviamos antes de entrar." : "E-mail ou senha incorretos.");
};
$("#esqueciSenha").onclick = async () => {
  const email = $("#formLogin").email.value.trim();
  if (!email) return mostrarMsgEntrar("Digite seu e-mail acima e clique de novo em “Esqueci minha senha”.");
  await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  mostrarMsgEntrar("Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha.");
};
$("#formCadastro").onsubmit = async e => {
  e.preventDefault(); const f = e.target; const b = $("button.grande", f); b.disabled = true;
  const dados = { nome: f.nome.value.trim(), apelido: f.apelido.value.trim(), telefone: f.telefone.value.trim(), cep: soDig(f.cep.value), rua: f.rua.value.trim(), numero: f.numero.value.trim(), complemento: f.complemento.value.trim(), bairro: f.bairro.value.trim(), cidade: f.cidade.value.trim(), uf: f.uf.value.trim().toUpperCase() };
  const { data, error } = await sb.auth.signUp({ email: f.email.value.trim(), password: f.senha.value, options: { data: dados, emailRedirectTo: location.origin + location.pathname + "#conta" } });
  b.disabled = false;
  if (error) return mostrarMsgEntrar(/registered|already/i.test(error.message) ? "Já existe uma conta com esse e-mail. Use a aba Entrar." : "Não foi possível criar a conta: " + error.message);
  if (data.session) {
    if (fotoCadastro) { try { const u = await enviarFoto("avatares", `${data.user.id}/foto-${Date.now()}.jpg`, fotoCadastro, 500); await sb.from("profiles").update({ foto_url: u }).eq("id", data.user.id); } catch {} }
    toast("Conta criada! Bem-vinda(o), " + dados.apelido);
  } else {
    f.reset(); $("#prevFotoCad").src = "logo.jpg"; window.scrollTo(0, 0);
    mostrarMsgEntrar("Quase lá! Enviamos um link de confirmação para " + (data.user?.email || "seu e-mail") + ". Depois de confirmar, entre aqui" + (fotoCadastro ? " e adicione sua foto em Minha conta." : "."));
  }
};

/* ---------- sessão ---------- */
async function aoMudarSessao(sessao) {
  st.sessao = sessao; st.perfil = null; st.admin = false;
  if (sessao) {
    const [{ data: perfil }, { data: adm }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", sessao.user.id).maybeSingle(),
      sb.from("admins").select("user_id").eq("user_id", sessao.user.id).maybeSingle()
    ]);
    st.perfil = perfil || { id: sessao.user.id, nome: "", apelido: "", email: sessao.user.email };
    st.admin = !!adm;
  }
  cabConta();
  $("#lnkAdmin").hidden = !st.admin;
  await carregarProdutos();
  let voltar = null; try { voltar = sessionStorage.getItem("stars_voltar"); } catch {}
  if (sessao && voltar === "checkout") {
    try { sessionStorage.removeItem("stars_voltar"); } catch {}
    location.hash = "#loja"; rota(); abrirCarrinho(); return;
  }
  rota();
}
let ultimoUid;
sb.auth.onAuthStateChange((evento, sessao) => {
  if (evento === "PASSWORD_RECOVERY") setTimeout(novaSenha, 0);
  const uid = sessao?.user?.id || null;
  if (evento === "INITIAL_SESSION" || uid !== ultimoUid) { ultimoUid = uid; setTimeout(() => aoMudarSessao(sessao), 0); }
});
function novaSenha() {
  const c = abrirModal(`<h2>Crie uma nova senha</h2><form class="form" id="fNova"><label>Nova senha<input type="password" name="s" minlength="6" required autocomplete="new-password"></label><button class="btn">Salvar senha</button><p class="erro" id="nErro"></p></form>`);
  $("#fNova", c).onsubmit = async e => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: e.target.s.value });
    if (error) $("#nErro", c).textContent = error.message; else { fecharModal(); toast("Senha alterada"); }
  };
}

/* ---------- conta ---------- */
function cabConta() {
  $("#contaLinha1").textContent = st.sessao ? "Olá, " + (st.perfil?.apelido || "cliente") : "Olá, visitante";
  $("#contaLinha2").textContent = st.sessao ? "Minha conta" : "Entre ou cadastre-se";
}
async function renderConta() {
  const p = st.perfil; if (!p) return;
  const f = $("#formPerfil");
  ["nome", "apelido", "email", "telefone", "rua", "numero", "complemento", "bairro", "cidade", "uf"].forEach(k => (f[k].value = p[k] || ""));
  f.cep.value = fmtCep(p.cep || "");
  $("#saudacao").textContent = p.apelido ? "Olá, " + p.apelido : "Minha conta";
  $("#fotoPerfil").src = safeUrl(p.foto_url || "logo.jpg");
  $("#removerFoto").hidden = !p.foto_url;
  if (!st.admin) { const { data } = await sb.rpc("existe_admin"); $("#virarAdmin").hidden = data !== false; } else $("#virarAdmin").hidden = true;
  const { data: peds } = await sb.from("orders").select("*").eq("user_id", st.sessao.user.id).order("created_at", { ascending: false });
  $("#meusPedidos").innerHTML = peds?.length ? peds.map(o => `<div class="pedido">
      <div class="cab"><b>Pedido nº ${esc(o.numero)}</b><span class="status ${esc(o.status.split(" ")[0])}">${esc(o.status)}</span></div>
      <span>${o.itens.map(i => `${esc(i.qtd)}× ${esc(i.nome)}`).join(", ")}</span>
      <span class="pequena">${new Date(o.created_at).toLocaleDateString("pt-BR")} · ${esc(o.frete_servico)} · total <b>${brl(o.total)}</b></span>
    </div>`).join("") : `<p class="vazio">Nenhum pedido ainda.</p>`;
}
$("#formPerfil").onsubmit = async e => {
  e.preventDefault(); const f = e.target;
  const dados = { nome: f.nome.value.trim(), apelido: f.apelido.value.trim(), telefone: f.telefone.value.trim(), cep: soDig(f.cep.value), rua: f.rua.value.trim(), numero: f.numero.value.trim(), complemento: f.complemento.value.trim(), bairro: f.bairro.value.trim(), cidade: f.cidade.value.trim(), uf: f.uf.value.trim().toUpperCase(), updated_at: new Date().toISOString() };
  const { data, error } = await sb.from("profiles").upsert({ id: st.sessao.user.id, email: st.sessao.user.email, ...dados }).select().single();
  if (error) return toast("Não foi possível salvar. Tente de novo.");
  st.perfil = data; st.frete = null; renderCarrinho();
  cabConta(); $("#saudacao").textContent = "Olá, " + data.apelido;
  toast("Dados salvos");
};
$("#inFotoPerfil").onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const u = await enviarFoto("avatares", `${st.sessao.user.id}/foto-${Date.now()}.jpg`, file, 500);
    await sb.from("profiles").update({ foto_url: u }).eq("id", st.sessao.user.id);
    st.perfil.foto_url = u; renderConta(); toast("Foto atualizada");
  } catch { toast("Não foi possível enviar a foto."); }
  e.target.value = "";
};
$("#removerFoto").onclick = async () => {
  await sb.from("profiles").update({ foto_url: null }).eq("id", st.sessao.user.id);
  st.perfil.foto_url = null; renderConta();
};
$("#sair").onclick = async () => { await sb.auth.signOut(); location.hash = "#loja"; toast("Você saiu da conta"); };
$("#btnVirarAdmin").onclick = async () => {
  const { data } = await sb.rpc("reivindicar_admin");
  if (data) { st.admin = true; $("#lnkAdmin").hidden = false; toast("Painel ativado!"); location.hash = "#admin"; }
  else toast("A loja já tem uma administradora.");
};

/* ---------- admin ---------- */
$$("[data-adm]").forEach(b => b.onclick = () => {
  $$("[data-adm]").forEach(x => x.classList.toggle("ativa", x === b));
  $$(".adm-painel").forEach(p => (p.hidden = p.id !== "adm-" + b.dataset.adm));
  ({ produtos: renderListaAdm, pedidos: renderPedidosAdm, frete: renderFreteAdm, config: renderConfigAdm, equipe: renderEquipe })[b.dataset.adm]();
});
function renderAdmin() { $("[data-adm].ativa").click(); }
function renderListaAdm() {
  $("#listaAdm").innerHTML = st.produtos.length ? st.produtos.map(p => `<div class="item-adm">
    <img src="${esc(safeUrl(foto(p)))}" alt="">
    <div class="info"><b>${esc(p.nome)}</b><span>${p.preco != null ? brl(p.preco) : "sem preço (não aparece para compra)"} · ${p.estoque == null ? "estoque livre" : esc(p.estoque) + " em estoque"} · ${esc(p.peso_g)} g${p.ativo ? "" : " · <b>oculto</b>"}</span></div>
    <div class="bts"><button class="btn leve pequeno" data-ed="${esc(p.id)}">Editar</button><button class="btn perigo pequeno" data-del="${esc(p.id)}">Excluir</button></div>
  </div>`).join("") : `<p class="vazio">Nenhum produto. Clique em “Adicionar produto”.</p>`;
}
$("#listaAdm").addEventListener("click", async e => {
  const ed = e.target.closest("[data-ed]"); if (ed) return formProduto(st.produtos.find(p => p.id === ed.dataset.ed));
  const del = e.target.closest("[data-del]");
  if (del) {
    const p = st.produtos.find(x => x.id === del.dataset.del);
    if (!(await confirmar(`Excluir “${p.nome}”? Isso não pode ser desfeito.`, "Excluir"))) return;
    const { error } = await sb.from("products").delete().eq("id", p.id);
    if (error) return toast("Não foi possível excluir.");
    toast("Produto excluído"); carregarProdutos();
  }
});
$("#novoProduto").onclick = () => formProduto(null);
function formProduto(p) {
  let arquivo = null;
  const c = abrirModal(`<h2>${p ? "Editar produto" : "Novo produto"}</h2>
    <form class="form" id="fProd">
      <div class="foto-campo"><img class="prev-foto" id="pvProd" src="${esc(safeUrl(p ? foto(p) : "logo.jpg"))}" alt=""><label class="btn leve">Escolher foto<input type="file" accept="image/*" name="foto" hidden></label></div>
      <label>Nome<input name="nome" required value="${esc(p?.nome)}"></label>
      <label>Categoria<select name="categoria">${[...new Set([...CATS, p?.categoria].filter(Boolean))].map(c => `<option ${c === (p?.categoria || "Brincos") ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label>Descrição<textarea name="descricao">${esc(p?.descricao)}</textarea></label>
      <div class="duas"><label>Preço (R$)<input name="preco" inputmode="decimal" placeholder="Ex.: 35,00" value="${p?.preco != null ? esc(String(p.preco).replace(".", ",")) : ""}"></label>
      <label>Peso com embalagem (g)<input name="peso_g" type="number" min="1" required value="${esc(p?.peso_g ?? 30)}"></label></div>
      <div class="duas"><label>Estoque (vazio = sem limite)<input name="estoque" type="number" min="0" value="${p?.estoque ?? ""}"></label>
      <label>Ordem na vitrine<input name="ordem" type="number" value="${esc(p?.ordem ?? st.produtos.length + 1)}"></label></div>
      <label class="check"><input type="checkbox" name="ativo" ${!p || p.ativo ? "checked" : ""}> Mostrar na loja</label>
      <button class="btn grande">Salvar produto</button><p class="erro" id="pErro"></p>
    </form>`);
  const f = $("#fProd", c);
  f.foto.onchange = e => { arquivo = e.target.files[0] || null; if (arquivo) $("#pvProd", c).src = URL.createObjectURL(arquivo); };
  f.onsubmit = async e => {
    e.preventDefault(); const b = $("button.grande", f); b.disabled = true; $("#pErro", c).textContent = "";
    const precoTxt = f.preco.value.trim().replace(/\./g, "").replace(",", ".");
    if (precoTxt && isNaN(+precoTxt)) { $("#pErro", c).textContent = "Preço inválido."; b.disabled = false; return; }
    const dados = { categoria: f.categoria.value, nome: f.nome.value.trim(), descricao: f.descricao.value.trim(), preco: precoTxt ? +(+precoTxt).toFixed(2) : null, peso_g: +f.peso_g.value || 30, estoque: f.estoque.value === "" ? null : +f.estoque.value, ordem: +f.ordem.value || 0, ativo: f.ativo.checked };
    try {
      if (arquivo) dados.foto_url = await enviarFoto("produtos", `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`, arquivo, 1200);
      const r = p ? await sb.from("products").update(dados).eq("id", p.id) : await sb.from("products").insert(dados);
      if (r.error) throw r.error;
      fecharModal(); toast("Produto salvo"); carregarProdutos();
    } catch (err) { $("#pErro", c).textContent = "Não foi possível salvar: " + (err.message || err); b.disabled = false; }
  };
}
const STATUS = ["aguardando pagamento", "pago", "em produção", "enviado", "entregue", "cancelado"];
async function renderPedidosAdm() {
  const box = $("#pedidosAdm"); box.innerHTML = `<p class="vazio">Carregando…</p>`;
  const { data: peds, error } = await sb.from("orders").select("*").order("created_at", { ascending: false });
  if (error) { box.innerHTML = `<p class="erro">Erro ao carregar pedidos.</p>`; return; }
  if (!peds.length) { box.innerHTML = `<p class="vazio">Nenhum pedido ainda.</p>`; return; }
  const ids = [...new Set(peds.map(o => o.user_id))];
  const { data: perfis } = await sb.from("profiles").select("id,nome,apelido,email,telefone,foto_url").in("id", ids);
  const pf = Object.fromEntries((perfis || []).map(x => [x.id, x]));
  box.innerHTML = peds.map(o => {
    const c = pf[o.user_id] || {}; const en = o.endereco || {};
    return `<div class="pedido-adm">
      <div class="cab" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Pedido nº ${esc(o.numero)} · ${new Date(o.created_at).toLocaleString("pt-BR")}</b><b>${brl(o.total)}</b></div>
      <div style="display:flex;gap:10px;align-items:center"><img class="avatar" src="${esc(safeUrl(c.foto_url || "logo.jpg"))}" alt=""><span>${esc(c.nome || en.nome)} (${esc(c.apelido)}) · ${esc(c.email)} · ${esc(c.telefone || en.telefone || "")}</span></div>
      <span>${o.itens.map(i => `${esc(i.qtd)}× ${esc(i.nome)} (${brl(i.preco)})`).join(", ")}</span>
      <span class="pequena">${esc(en.rua)}, ${esc(en.numero)}${en.complemento ? " — " + esc(en.complemento) : ""} · ${esc(en.bairro)} · ${esc(en.cidade)}-${esc(en.uf)} · CEP ${esc(fmtCep(en.cep))}</span>
      <span class="pequena">Frete: ${esc(o.frete_servico)} ${brl(o.frete_valor)} · ${esc(o.frete_prazo || "")}</span>
      <label>Status<select data-status="${esc(o.id)}">${STATUS.map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></label>
    </div>`;
  }).join("");
}
$("#pedidosAdm").addEventListener("change", async e => {
  const s = e.target.closest("[data-status]"); if (!s) return;
  const { error } = await sb.from("orders").update({ status: s.value }).eq("id", s.dataset.status);
  toast(error ? "Não foi possível atualizar." : "Status atualizado");
});
let freteLinhas = [];
async function renderFreteAdm() {
  const { data } = await sb.from("frete_tabela").select("*").order("pac");
  freteLinhas = data || [];
  $("#tabFrete tbody").innerHTML = freteLinhas.map((l, i) => `<tr data-i="${i}">
    <td><b>${esc(l.descricao)}</b></td>
    <td><input data-k="pac" inputmode="decimal" value="${esc(String(l.pac).replace(".", ","))}"></td>
    <td><input data-k="prazo_pac" value="${esc(l.prazo_pac)}"></td>
    <td><input data-k="sedex" inputmode="decimal" value="${esc(String(l.sedex).replace(".", ","))}"></td>
    <td><input data-k="prazo_sedex" value="${esc(l.prazo_sedex)}"></td>
    <td><input data-k="adicional_100g" inputmode="decimal" value="${esc(String(l.adicional_100g).replace(".", ","))}"></td></tr>`).join("");
}
$("#salvarFrete").onclick = async () => {
  const num = v => +String(v).replace(",", ".");
  for (const tr of $$("#tabFrete tbody tr")) {
    const l = freteLinhas[+tr.dataset.i]; const d = {};
    $$("input", tr).forEach(i => (d[i.dataset.k] = ["pac", "sedex", "adicional_100g"].includes(i.dataset.k) ? num(i.value) : i.value.trim()));
    if ([d.pac, d.sedex, d.adicional_100g].some(isNaN)) return toast("Confira os valores da linha " + l.descricao);
    const { error } = await sb.from("frete_tabela").update(d).eq("regiao", l.regiao);
    if (error) return toast("Não foi possível salvar.");
  }
  toast("Tabela de frete salva");
};
function renderConfigAdm() {
  const f = $("#formConfig"), c = st.config || {};
  f.whatsapp.value = c.whatsapp || ""; f.chave_pix.value = c.chave_pix || ""; f.cep_origem.value = fmtCep(c.cep_origem || "");
}
mascaraCep($("#formConfig").cep_origem);
$("#formConfig").onsubmit = async e => {
  e.preventDefault(); const f = e.target;
  const d = { whatsapp: soDig(f.whatsapp.value), chave_pix: f.chave_pix.value.trim(), cep_origem: soDig(f.cep_origem.value) };
  const { error } = await sb.from("loja_config").update(d).eq("id", 1);
  if (error) return toast("Não foi possível salvar.");
  st.config = { ...st.config, ...d }; atualizarZap(); toast("Configurações salvas");
};
async function renderEquipe() {
  const box = $("#listaAdmins"); box.innerHTML = `<p class="vazio">Carregando…</p>`;
  const { data, error } = await sb.rpc("listar_admins");
  if (error) { box.innerHTML = `<p class="erro">Não foi possível carregar os administradores.</p>`; return; }
  box.innerHTML = data.map(a => `<div class="item-adm">
    <img class="avatar" src="logo.jpg" alt="" style="width:48px;height:48px">
    <div class="info"><b>${esc(a.nome || a.email)}${a.sou_eu ? " (você)" : ""}</b><span>${esc(a.email)} · desde ${new Date(a.desde).toLocaleDateString("pt-BR")}</span></div>
    <div class="bts">${a.sou_eu ? "" : `<button class="btn perigo pequeno" data-rm="${esc(a.user_id)}" data-nome="${esc(a.nome || a.email)}">Remover</button>`}</div>
  </div>`).join("");
}
$("#formAdmin").onsubmit = async e => {
  e.preventDefault(); const f = e.target, b = $("button", f); $("#admErro").textContent = ""; b.disabled = true;
  const { data, error } = await sb.rpc("adicionar_admin", { p_email: f.email.value.trim() });
  b.disabled = false;
  if (error) return ($("#admErro").textContent = "Não foi possível adicionar agora.");
  if (data === "nao_encontrado") return ($("#admErro").textContent = "Não há conta com esse e-mail. Peça para a pessoa se cadastrar na loja primeiro.");
  if (data === "ja_admin") return ($("#admErro").textContent = "Essa conta já é administradora.");
  f.reset(); toast("Administrador adicionado"); renderEquipe();
};
$("#listaAdmins").addEventListener("click", async e => {
  const b = e.target.closest("[data-rm]"); if (!b) return;
  if (!(await confirmar(`Remover ${b.dataset.nome} dos administradores? A conta continua existindo como cliente.`, "Remover"))) return;
  const { data, error } = await sb.rpc("remover_admin", { p_user: b.dataset.rm });
  if (error || data !== "ok") return toast("Não foi possível remover.");
  toast("Administrador removido"); renderEquipe();
});
function atualizarZap() { const n = soDig(st.config?.whatsapp); if (n) ["#zapRodape", "#lnkEncomenda", "#btnBannerZap"].forEach(s => ($(s).href = "https://wa.me/" + n)); }

/* ---------- banners ---------- */
const trilho = $("#trilhoBanner"), nB = trilho.children.length;
let bAtual = 0, bTimer;
$("#pontos").innerHTML = [...trilho.children].map((_, i) => `<button aria-label="Banner ${i + 1}" data-b="${i}"></button>`).join("");
function marcaPonto() { $$("#pontos button").forEach((b, i) => b.classList.toggle("on", i === bAtual)); }
function irBanner(i) { bAtual = (i + nB) % nB; trilho.scrollTo({ left: trilho.clientWidth * bAtual, behavior: "smooth" }); marcaPonto(); }
function autoBanner() {
  clearInterval(bTimer);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) bTimer = setInterval(() => { if (!$("#v-loja").hidden && !document.hidden) irBanner(bAtual + 1); }, 6000);
}
trilho.addEventListener("scroll", () => { const i = Math.round(trilho.scrollLeft / trilho.clientWidth); if (i !== bAtual) { bAtual = i; marcaPonto(); } }, { passive: true });
$("#bAnt").onclick = () => { irBanner(bAtual - 1); autoBanner(); };
$("#bProx").onclick = () => { irBanner(bAtual + 1); autoBanner(); };
$("#pontos").onclick = e => { const b = e.target.closest("[data-b]"); if (b) { irBanner(+b.dataset.b); autoBanner(); } };
marcaPonto(); autoBanner();

$("#ano").textContent = new Date().getFullYear();
$("#rodCarrinho").addEventListener("click", e => { e.preventDefault(); abrirCarrinho(); });
$("#abrirMenu").addEventListener("click", () => { const m = $("#menuCategorias"); m.scrollIntoView({ block: "nearest" }); $("a", m).focus(); });

/* ---------- início ---------- */

sb.from("loja_config").select("*").single().then(({ data }) => { st.config = data; atualizarZap(); });
renderCarrinho();
}
