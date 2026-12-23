const KEY = "maoDeVaca.v1",
  defaults = {
    expense: [
      "Moradia",
      "Alimentação",
      "Transporte",
      "Saúde",
      "Educação",
      "Lazer",
      "Contas",
      "Compras",
      "Assinaturas",
      "Outros",
    ],
    income: ["Salário", "Renda extra", "Investimentos", "Reembolso", "Outros"],
  };
const $ = (s) => document.querySelector(s),
  // Data local (não UTC): à noite no Brasil, toISOString() já vira o dia.
  today = () => {
    const d = new Date(),
      pad = (n) => String(n).padStart(2, "0");
    return (
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
    );
  },
  monthNow = () => today().slice(0, 7),
  brl = (n) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(n || 0),
  safe = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const roundMoney = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
// Aceita "1.000,50", "1000,50", "1000.50" e "1.000" (milhar).
function parseMoney(raw) {
  let text = String(raw ?? "")
    .trim()
    .replace(/R\$/g, "")
    .replace(/\s/g, "");
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "");
  const value = Number(text);
  return Number.isFinite(value) ? roundMoney(value) : NaN;
}
function cleanCategories(value, fallback) {
  if (!Array.isArray(value)) return structuredClone(fallback);
  const clean = [
    ...new Set(
      value
        .filter((c) => typeof c === "string" && c.trim())
        .map((c) => c.trim()),
    ),
  ];
  return clean.length ? clean : structuredClone(fallback);
}
const isValidDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value + "T12:00:00"));
// Normaliza dados vindos do localStorage ou de um backup importado.
// Registros inválidos são descartados em vez de quebrar a tela.
function normalizeState(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const transactions = (
    Array.isArray(source.transactions) ? source.transactions : []
  )
    .filter(
      (t) =>
        t &&
        typeof t === "object" &&
        (t.type === "income" || t.type === "expense") &&
        typeof t.description === "string" &&
        t.description.trim() &&
        Number.isFinite(Number(t.amount)) &&
        Number(t.amount) > 0 &&
        isValidDate(t.date),
    )
    .map((t) => ({
      id: typeof t.id === "string" && t.id ? t.id : crypto.randomUUID(),
      type: t.type,
      description: t.description.trim(),
      amount: roundMoney(Number(t.amount)),
      date: t.date,
      category:
        typeof t.category === "string" && t.category.trim()
          ? t.category.trim()
          : "Outros",
      responsible: typeof t.responsible === "string" ? t.responsible : "",
      payment: typeof t.payment === "string" ? t.payment : "Pix",
      cardId: typeof t.cardId === "string" ? t.cardId : "",
    }));
  const cards = (Array.isArray(source.cards) ? source.cards : [])
    .filter(
      (c) =>
        c &&
        typeof c === "object" &&
        typeof c.name === "string" &&
        c.name.trim() &&
        /^\d{4}$/.test(String(c.last4 ?? "")) &&
        Number.isFinite(Number(c.limit)) &&
        Number(c.limit) > 0 &&
        Number.isInteger(Number(c.closeDay)) &&
        Number(c.closeDay) >= 1 &&
        Number(c.closeDay) <= 31 &&
        Number.isInteger(Number(c.dueDay)) &&
        Number(c.dueDay) >= 1 &&
        Number(c.dueDay) <= 31,
    )
    .map((c) => ({
      id: typeof c.id === "string" && c.id ? c.id : crypto.randomUUID(),
      name: c.name.trim(),
      bank: typeof c.bank === "string" ? c.bank : "",
      holder: typeof c.holder === "string" ? c.holder : "",
      last4: String(c.last4),
      limit: roundMoney(Number(c.limit)),
      closeDay: Number(c.closeDay),
      dueDay: Number(c.dueDay),
    }));
  const rawCategories =
    source.categories && typeof source.categories === "object"
      ? source.categories
      : {};
  return {
    transactions,
    cards,
    categories: {
      expense: cleanCategories(rawCategories.expense, defaults.expense),
      income: cleanCategories(rawCategories.income, defaults.income),
    },
  };
}
let state;
try {
  state = normalizeState(JSON.parse(localStorage.getItem(KEY)));
} catch {
  state = normalizeState(null);
}
let month = monthNow(),
  page = "home",
  entryKind = "all",
  entryCategory = "all";
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    notify("Não foi possível salvar neste navegador. Exporte um backup.");
    return false;
  }
}
function list() {
  return state.transactions.filter((t) => t.date.startsWith(month));
}
function totals() {
  return list().reduce((a, t) => ((a[t.type] += t.amount), a), {
    income: 0,
    expense: 0,
  });
}
function notify(s) {
  let e = $("#toast");
  e.textContent = s;
  e.classList.add("show");
  setTimeout(() => e.classList.remove("show"), 2200);
}
function go(p) {
  page = p;
  document
    .querySelectorAll("[data-page]")
    .forEach((b) => b.classList.toggle("active", b.dataset.page === p));
  render();
}
function title(k, t, d) {
  return (
    '<div class="heading"><div><small>' +
    k +
    "</small><h1>" +
    t +
    "</h1><p>" +
    d +
    '</p></div><label>Período<input id="month" type="month" value="' +
    month +
    '"></label></div>'
  );
}
function rows(items, actions = true) {
  if (!items.length)
    return '<div class="empty">Nenhum lançamento neste período.</div>';
  return items
    .map(
      (t) =>
        '<div class="entry"><div><b>' +
        safe(t.description) +
        "</b><small>" +
        safe(t.category) +
        " · " +
        new Date(t.date + "T12:00:00").toLocaleDateString("pt-BR") +
        (t.responsible ? " · " + safe(t.responsible) : "") +
        '</small></div><span class="' +
        (t.type === "income" ? "positive" : "negative") +
        '">' +
        (t.type === "income" ? "+ " : "− ") +
        brl(t.amount) +
        "</span>" +
        (actions
          ? '<div class="entry-actions"><button data-edit="' +
            safe(t.id) +
            '">Editar</button> <button data-del="' +
            safe(t.id) +
            '">Excluir</button></div>'
          : "") +
        "</div>",
    )
    .join("");
}
function dashboard() {
  let t = totals(),
    items = list().sort((a, b) => b.date.localeCompare(a.date)),
    groups = {};
  items
    .filter((x) => x.type === "expense")
    .forEach(
      (x) => (groups[x.category] = (groups[x.category] || 0) + x.amount),
    );
  let cats = Object.entries(groups).sort((a, b) => b[1] - a[1]),
    max = cats[0]?.[1] || 1;
  $("#view").innerHTML =
    title(
      "RESUMO FINANCEIRO",
      "Visão geral",
      "Acompanhe o movimento financeiro da família.",
    ) +
    '<section class="metrics"><article class="metric"><span>Receitas do mês</span><strong class="green">' +
    brl(t.income) +
    '</strong></article><article class="metric"><span>Despesas do mês</span><strong class="red">' +
    brl(t.expense) +
    '</strong></article><article class="metric"><span>Saldo do período</span><strong>' +
    brl(t.income - t.expense) +
    '</strong></article></section><section class="panel"><h2>Últimos lançamentos</h2>' +
    rows(items.slice(0, 6), false) +
    '<button class="quiet" data-page="entries">Ver todos</button></section><section class="panel"><h2>Despesas por categoria</h2>' +
    (cats.length
      ? cats
          .map(
            ([c, v]) =>
              '<div class="barrow"><span>' +
              safe(c) +
              '</span><div class="bar"><i style="width:' +
              (v / max) * 100 +
              '%"></i></div><b>' +
              brl(v) +
              "</b></div>",
          )
          .join("")
      : '<div class="empty">Sem despesas neste mês.</div>') +
    '</section><section class="panel"><h2>Backup dos dados</h2><p style="color:var(--muted);font-size:13px;margin:0 0 12px">Os dados ficam só neste navegador. Exporte um backup para não perder os lançamentos ao trocar de aparelho ou limpar o navegador.</p><button class="quiet" data-export>Exportar backup</button> <button class="quiet" data-import>Importar backup</button></section>';
}
function filteredEntries() {
  return list()
    .filter(
      (t) =>
        (entryKind === "all" || t.type === entryKind) &&
        (entryCategory === "all" || t.category === entryCategory),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}
function entries() {
  let cats = [
    ...new Set([...state.categories.expense, ...state.categories.income]),
  ];
  $("#view").innerHTML =
    title(
      "MOVIMENTAÇÕES",
      "Lançamentos",
      "Consulte, edite e organize suas receitas e despesas.",
    ) +
    '<section class="panel"><div class="filters"><select id="kind"><option value="all"' +
    (entryKind === "all" ? " selected" : "") +
    '>Todos os tipos</option><option value="income"' +
    (entryKind === "income" ? " selected" : "") +
    '>Receitas</option><option value="expense"' +
    (entryKind === "expense" ? " selected" : "") +
    '>Despesas</option></select><select id="cat"><option value="all"' +
    (entryCategory === "all" ? " selected" : "") +
    ">Todas as categorias</option>" +
    cats
      .map(
        (c) =>
          "<option" +
          (entryCategory === c ? " selected" : "") +
          ">" +
          safe(c) +
          "</option>",
      )
      .join("") +
    '</select></div><div id="entries">' +
    rows(filteredEntries()) +
    "</div></section>";
}
function categories() {
  let block = (type, label) =>
    '<section class="panel"><h2>' +
    label +
    '</h2><div class="chips">' +
    state.categories[type]
      .map((c) => '<span class="chip">' + safe(c) + "</span>")
      .join("") +
    '</div><p><button class="primary" data-addcat="' +
    type +
    '">＋ Nova categoria</button></p></section>';
  $("#view").innerHTML =
    title(
      "ORGANIZAÇÃO",
      "Categorias",
      "Crie categorias para classificar suas movimentações.",
    ) +
    block("expense", "Despesas") +
    block("income", "Receitas");
}
function cards() {
  let html =
    title(
      "PLANEJAMENTO",
      "Cartões",
      "Gerencie os cartões da família e acompanhe seus limites.",
    ) +
    '<section class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>Cartões cadastrados</h2><button class="primary" data-addcard>＋ Novo cartão</button></div>';
  if (!state.cards.length)
    html +=
      '<div class="empty">Nenhum cartão cadastrado. Adicione o primeiro cartão da família.</div>';
  html += state.cards
    .map((c) => {
      let used = state.transactions
          .filter((t) => t.cardId === c.id && t.type === "expense")
          .reduce((a, t) => a + t.amount, 0),
        available = Math.max(0, c.limit - used),
        pct = c.limit ? Math.min(100, (used / c.limit) * 100) : 0;
      return (
        '<article class="card-item"><div style="display:flex;justify-content:space-between;gap:12px;align-items:start"><div><b>' +
        safe(c.name) +
        '</b><small style="display:block;color:var(--muted);margin-top:4px">' +
        safe(c.bank) +
        " · " +
        safe(c.holder) +
        " · final " +
        safe(c.last4) +
        '</small></div><button data-delcard="' +
        safe(c.id) +
        '">Excluir</button></div><div class="barrow" style="grid-template-columns:1fr auto"><span>Total de despesas no cartão</span><b>' +
        brl(used) +
        " / " +
        brl(c.limit) +
        '</b></div><div class="bar"><i style="width:' +
        pct +
        '%"></i></div><div style="display:flex;justify-content:space-between;margin-top:10px;font-size:12px;color:var(--muted)"><span>Disponível: ' +
        brl(available) +
        "</span><span>Fecha dia " +
        safe(c.closeDay) +
        " · vence dia " +
        safe(c.dueDay) +
        "</span></div></article>"
      );
    })
    .join("");
  html += "</section>";
  $("#view").innerHTML = html;
}
function render() {
  if (page === "home") dashboard();
  if (page === "entries") entries();
  if (page === "categories") categories();
  if (page === "cards") cards();
  if (page === "budgets")
    $("#view").innerHTML =
      title(
        "PLANEJAMENTO",
        page === "cards" ? "Cartões" : "Orçamentos",
        page === "cards"
          ? "Organize seus cartões."
          : "Defina limites de gastos por categoria.",
      ) +
      '<section class="panel"><div class="empty">Este módulo está previsto para a próxima etapa do projeto.</div></section>';
  let m = $("#month");
  if (m)
    m.addEventListener("change", (e) => {
      if (e.target.value) {
        month = e.target.value;
        render();
      }
    });
}
function cardOptions(selected) {
  let wrap = $("#card-wrap"),
    sel = $("#card-id");
  if (!wrap || !sel) return;
  sel.innerHTML = state.cards
    .map(
      (c) =>
        '<option value="' +
        safe(c.id) +
        '">' +
        safe(c.name) +
        " · " +
        safe(c.holder) +
        " · final " +
        safe(c.last4) +
        "</option>",
    )
    .join("");
  wrap.style.display =
    $("#type").value === "expense" && $("#payment").value === "Crédito"
      ? "grid"
      : "none";
  if (selected && state.cards.some((c) => c.id === selected))
    sel.value = selected;
}
function categoryOptions(selected) {
  let type = $("#type").value;
  $("#category").innerHTML = state.categories[type]
    .map((c) => "<option>" + safe(c) + "</option>")
    .join("");
  if (selected && state.categories[type].includes(selected))
    $("#category").value = selected;
}
function openForm(id) {
  $("#form").reset();
  $("#id").value = "";
  $("#date").value = today();
  $("#modal-title").textContent = id ? "Editar lançamento" : "Novo lançamento";
  if (id) {
    let t = state.transactions.find((x) => x.id === id);
    if (!t) return;
    $("#id").value = t.id;
    $("#type").value = t.type;
    $("#description").value = t.description;
    $("#amount").value = t.amount;
    $("#date").value = t.date;
    $("#responsible").value = t.responsible || "";
    $("#payment").value = t.payment || "Pix";
    cardOptions(t.cardId);
    categoryOptions(t.category);
  } else {
    cardOptions();
    categoryOptions();
  }
  $("#modal").showModal();
}
$("#type").addEventListener("change", () => {
  categoryOptions();
  cardOptions();
});
$("#payment").addEventListener("change", () => cardOptions());
$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  let id = $("#id").value,
    t = {
      id: id || crypto.randomUUID(),
      type: $("#type").value,
      description: $("#description").value.trim(),
      amount: roundMoney(Number($("#amount").value)),
      date: $("#date").value,
      category: $("#category").value,
      responsible: $("#responsible").value.trim(),
      payment: $("#payment").value,
      cardId:
        $("#type").value === "expense" && $("#payment").value === "Crédito"
          ? $("#card-id").value || ""
          : "",
    };
  if (t.type === "expense" && t.payment === "Crédito" && !t.cardId) {
    notify("Cadastre e selecione um cartão para esta despesa.");
    return;
  }
  if (
    !t.description ||
    !Number.isFinite(t.amount) ||
    t.amount <= 0 ||
    !t.date
  ) {
    notify("Confira os campos.");
    return;
  }
  state.transactions = id
    ? state.transactions.map((x) => (x.id === id ? t : x))
    : [...state.transactions, t];
  // Se salvar falhar, uma nova tentativa edita este lançamento em vez de duplicar.
  $("#id").value = t.id;
  if (!save()) return;
  $("#modal").close();
  render();
  notify("Lançamento salvo.");
});
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-export]")) {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = "mao-de-vaca-backup-" + today() + ".json";
    link.click();
    URL.revokeObjectURL(url);
    notify("Backup exportado.");
    return;
  }
  if (e.target.closest("[data-import]")) {
    $("#import-file").click();
    return;
  }
  let p = e.target.closest("[data-page]");
  if (p) go(p.dataset.page);
  let edit = e.target.closest("[data-edit]");
  if (edit) openForm(edit.dataset.edit);
  let del = e.target.closest("[data-del]");
  if (del) {
    let t = state.transactions.find((x) => x.id === del.dataset.del);
    if (t && confirm("Excluir " + t.description + "?")) {
      state.transactions = state.transactions.filter((x) => x.id !== t.id);
      save();
      render();
      notify("Lançamento excluído.");
    }
  }
  let addcard = e.target.closest("[data-addcard]");
  if (addcard) {
    let name = prompt("Nome do cartão (ex.: Visa Platinum)");
    if (!name?.trim()) return;
    let bank = prompt("Banco ou instituição");
    if (!bank?.trim()) return;
    let holder = prompt("Titular do cartão");
    if (!holder?.trim()) return;
    let last4 = String(prompt("Últimos quatro dígitos") || "").trim();
    if (!/^\d{4}$/.test(last4))
      return notify("Informe exatamente quatro números nos últimos dígitos.");
    let limitRaw = prompt("Limite total (R$)");
    if (limitRaw === null) return;
    let limit = parseMoney(limitRaw);
    if (!Number.isFinite(limit) || limit <= 0)
      return notify("Informe um limite válido, maior que zero.");
    let closeDay = Number(prompt("Dia de fechamento (1 a 31)"));
    if (!Number.isInteger(closeDay) || closeDay < 1 || closeDay > 31)
      return notify("Informe um dia de fechamento entre 1 e 31.");
    let dueDay = Number(prompt("Dia de vencimento (1 a 31)"));
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)
      return notify("Informe um dia de vencimento entre 1 e 31.");
    state.cards.push({
      id: crypto.randomUUID(),
      name: name.trim(),
      bank: bank.trim(),
      holder: holder.trim(),
      last4,
      limit,
      closeDay,
      dueDay,
    });
    save();
    render();
    notify("Cartão cadastrado.");
  }
  let delcard = e.target.closest("[data-delcard]");
  if (
    delcard &&
    confirm(
      "Excluir este cartão? As movimentações existentes serão preservadas.",
    )
  ) {
    state.cards = state.cards.filter((c) => c.id !== delcard.dataset.delcard);
    save();
    render();
    notify("Cartão excluído.");
  }
  let add = e.target.closest("[data-addcat]");
  if (add) {
    let name = prompt("Nome da nova categoria");
    if (name?.trim()) {
      let arr = state.categories[add.dataset.addcat];
      if (arr.some((x) => x.toLowerCase() === name.trim().toLowerCase()))
        return notify("Categoria já existe.");
      arr.push(name.trim());
      save();
      render();
      notify("Categoria criada.");
    }
  }
});
$("#add").addEventListener("click", () => openForm());
$("#close").addEventListener("click", () => $("#modal").close());
$("#cancel").addEventListener("click", () => $("#modal").close());
$("#import-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const imported = normalizeState(JSON.parse(await file.text()));
    if (
      !confirm(
        "Importar " +
          imported.transactions.length +
          " lançamento(s) e substituir os dados atuais deste navegador?",
      )
    )
      return;
    const previous = state;
    state = imported;
    if (!save()) {
      state = previous;
      render();
      return;
    }
    render();
    notify("Backup importado.");
  } catch {
    notify("Não foi possível ler esse arquivo de backup.");
  }
});
document.addEventListener("change", (e) => {
  if (e.target.matches("#kind,#cat")) {
    entryKind = $("#kind").value;
    entryCategory = $("#cat").value;
    $("#entries").innerHTML = rows(filteredEntries());
  }
});
render();

// --- Aplicativo instalável (PWA) ---
if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
(function installHint() {
  const hint = $("#install-hint");
  if (!hint) return;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  if (standalone || localStorage.getItem("maoDeVaca.installHintDismissed"))
    return;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let deferredPrompt = null;
  const show = (html, onAction) => {
    hint.innerHTML = html;
    hint.hidden = false;
    hint.querySelector("[data-dismiss]").addEventListener("click", () => {
      localStorage.setItem("maoDeVaca.installHintDismissed", "1");
      hint.hidden = true;
    });
    const action = hint.querySelector("[data-install]");
    if (action && onAction) action.addEventListener("click", onAction);
  };
  if (isIOS) {
    show(
      '<div><b>Usar como aplicativo</b>Toque em Compartilhar e depois em \u201cAdicionar \u00e0 Tela de In\u00edcio\u201d. Antes, exporte um backup aqui no Safari e importe no aplicativo, porque os dados n\u00e3o passam automaticamente.</div><button type="button" data-dismiss>Entendi</button>',
    );
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    show(
      '<div><b>Usar como aplicativo</b>Instale o M\u00e3o de Vaca na tela inicial para abrir em tela cheia e offline.</div><button type="button" data-install>Instalar</button><button type="button" data-dismiss>Agora n\u00e3o</button>',
      async () => {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        hint.hidden = true;
      },
    );
  });
})();
