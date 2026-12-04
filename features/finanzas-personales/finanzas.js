(() => {
  const FEATURE = "finanzas-personales";
  const CURRENCY = "COP";
  const DEFAULT_TAX_PCT = 4;
  const MONTHS = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];
  const CATEGORIES = [
    { id: "vivienda", label: "Vivienda", color: "#f07d6e" },
    { id: "alimentacion", label: "Alimentación", color: "#f3b65b" },
    { id: "servicios", label: "Servicios", color: "#4cc3e6" },
    { id: "transporte", label: "Transporte", color: "#e58f4f" },
    { id: "vehiculos", label: "Vehículos", color: "#2dd4bf" },
    { id: "salud", label: "Salud", color: "#ec8ec0" },
    { id: "educacion", label: "Educación", color: "#b4dc6a" },
    { id: "ocio", label: "Ocio", color: "#3fd49a" },
    { id: "deudas", label: "Deudas", color: "#d6a77a" },
    { id: "otros", label: "Otros", color: "#8a94a3" }
  ];
  const INVEST_TYPES = [
    { id: "cdt", label: "CDT" },
    { id: "alta_rentabilidad", label: "Cuenta de alta rentabilidad" },
    { id: "bolsa", label: "Bolsa" },
    { id: "manual", label: "Inversión manual" }
  ];
  const BOLSA_KINDS = [
    { id: "etf", label: "ETF" },
    { id: "acciones", label: "Acciones" },
    { id: "cripto", label: "Cripto" }
  ];
  const ACCOUNT_TYPES = [
    { id: "ahorros", label: "Cuenta de ahorros" },
    { id: "corriente", label: "Cuenta corriente" },
    { id: "efectivo", label: "Efectivo" },
    { id: "otro", label: "Otro" }
  ];
  const ASSET_KINDS = [
    { id: "vehiculo", label: "Vehículo" },
    { id: "inmueble", label: "Inmueble" },
    { id: "otro", label: "Otro" }
  ];
  const TAB_DESC = {
    recopilado: "Tu año de un vistazo: totales, deudas, tarjetas, ahorros e inversiones.",
    meses: "Elige un mes para anotar lo que entró y salió de cada banco.",
    patrimonio: "Lo que ya tenías en cada banco al empezar y otros bienes.",
    factura: "Un informe del año listo para revisar o imprimir.",
    tesoreria: "Una hoja de cálculo libre para planear y hacer cuentas."
  };
  const GMF_RATE = 0.004;
  // El 4x1000 está apagado por ahora. Cambia a true para volver a ver las casillas, la calculadora y la factura con 4x1000.
  const GMF_ENABLED = false;
  const gmfTag = (row) => (GMF_ENABLED && row && row.gmf ? " · con 4x1000" : "");
  const DEBT_COLOR = "#d6a77a";

  function uid() {
    return `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function monthKey(index) {
    return String(index + 1).padStart(2, "0");
  }

  function emptyMonth() {
    return {
      notes: "",
      notesByBank: {},
      incomes: [],
      debts: [],
      contributions: [],
      investments: [],
      transfers: [],
      outflows: [],
      cardRows: []
    };
  }

  // Antes se marcaba «Sin 4x1000»; ahora se marca lo que sí paga el impuesto.
  function syncGmf(row) {
    if (typeof row.gmf !== "boolean") row.gmf = row.gmfExempt === undefined ? false : !row.gmfExempt;
    delete row.gmfExempt;
  }

  // «Gastos» y «Compras» ya no existen como secciones: lo que había anotado pasa a
  // «Transferencias y retiros» para no perder esos movimientos ni cambiar lo que salió del banco.
  function migrateLegacySpending(entry) {
    const text = (value) => (typeof value === "string" ? value.trim() : "");
    const move = (rows, lead) => {
      if (!Array.isArray(rows)) return;
      rows.forEach((row) => {
        if (!row || typeof row !== "object") return;
        const amount = Number(row.amount) || 0;
        if (!amount) return;
        syncGmf(row);
        const concept = [text(row.name) || lead, categoryById(row.category).label, text(row.note)]
          .filter(Boolean)
          .join(" · ");
        entry.outflows.push({
          id: row.id || uid(),
          kind: "transferencia",
          amount,
          concept,
          bankId: row.bankId == null ? "" : row.bankId,
          gmf: row.gmf
        });
      });
    };
    move(entry.expenses, "Gasto");
    move(entry.purchases, "Compra");
    delete entry.expenses;
    delete entry.purchases;
  }

  function normalizeMonth(entry) {
    if (!entry) return emptyMonth();
    if (!Array.isArray(entry.investments)) entry.investments = [];
    if (!Array.isArray(entry.contributions)) entry.contributions = [];
    if (!Array.isArray(entry.incomes)) entry.incomes = [];
    if (!Array.isArray(entry.transfers)) entry.transfers = [];
    if (!Array.isArray(entry.debts)) entry.debts = [];
    if (!Array.isArray(entry.outflows)) entry.outflows = [];
    if (!Array.isArray(entry.cardRows)) entry.cardRows = [];
    if (!entry.notesByBank || typeof entry.notesByBank !== "object") entry.notesByBank = {};
    entry.incomes.forEach((row) => {
      if (row.bankId == null) row.bankId = "";
    });
    migrateLegacySpending(entry);
    entry.contributions.forEach((row) => {
      if (typeof row.concept !== "string") row.concept = "";
      syncGmf(row);
      if (row.kind !== "retiro") row.kind = "aporte";
      if (row.bankId == null) {
        const pot = state.savings.find((s) => s.id === row.savingId);
        row.bankId = pot ? (pot.bankId || "") : "";
      }
    });
    entry.investments.forEach((row) => {
      if (typeof row.concept !== "string") row.concept = "";
      syncGmf(row);
      if (row.bankId == null) {
        const pot = state.investments.find((s) => s.id === row.investmentId);
        row.bankId = pot ? (pot.bankId || "") : "";
      }
    });
    entry.transfers.forEach((row) => {
      if (!row.id) row.id = uid();
      if (row.fromBankId == null) row.fromBankId = "";
      if (row.toBankId == null) row.toBankId = "";
      if (typeof row.concept !== "string") row.concept = "";
      if (row.investmentId == null) row.investmentId = "";
      syncGmf(row);
      row.amount = Number(row.amount) || 0;
    });
    entry.outflows.forEach((row) => {
      if (!row.id) row.id = uid();
      if (row.bankId == null) row.bankId = "";
      if (row.kind !== "retiro") row.kind = "transferencia";
      if (typeof row.concept !== "string") row.concept = "";
      row.amount = Number(row.amount) || 0;
      syncGmf(row);
    });
    entry.cardRows.forEach((row) => {
      if (!row.id) row.id = uid();
      if (row.kind !== "pago") row.kind = "compra";
      if (typeof row.concept !== "string") row.concept = "";
      row.category = categoryById(row.category).id;
      row.amount = Number(row.amount) || 0;
      row.installments = Math.min(60, Math.max(1, Math.round(Number(row.installments) || 1)));
      if (row.bankId == null) {
        const card = state.cards.find((c) => c.id === row.cardId);
        row.bankId = card ? (card.bankId || "") : "";
      }
      if (row.kind === "compra") row.gmf = false;
      else syncGmf(row);
    });
    entry.debts.forEach((row) => {
      if (!row.id) row.id = uid();
      if (row.kind !== "prestamo") row.kind = "pago";
      if (typeof row.concept !== "string") row.concept = "";
      row.amount = Number(row.amount) || 0;
      if (row.bankId == null) {
        const debt = state.debts.find((d) => d.id === row.debtId);
        row.bankId = debt ? (debt.bankId || "") : "";
      }
      syncGmf(row);
    });
    return entry;
  }

  function normalizeSaving(row) {
    return {
      id: row.id || uid(),
      name: row.name || "Ahorro",
      target: Number(row.target) || 0,
      bankId: row.bankId || "",
      initialAmount: Number(row.initialAmount) || 0
    };
  }

  function normalizeDebt(row) {
    return {
      id: row.id || uid(),
      name: row.name || "Deuda",
      bankId: row.bankId || "",
      initialAmount: Math.max(0, Number(row.initialAmount) || 0)
    };
  }

  function normalizeCard(row) {
    return {
      id: row.id || uid(),
      name: row.name || "Tarjeta",
      bankId: row.bankId || "",
      limit: Math.max(0, Number(row.limit) || 0),
      initialAmount: Math.max(0, Number(row.initialAmount) || 0)
    };
  }

  function normalizeHolding(row) {
    return {
      id: row.id || uid(),
      kind: BOLSA_KINDS.some((k) => k.id === row.kind) ? row.kind : "etf",
      name: row.name || "",
      invested: Number(row.invested) || 0,
      available: Number(row.available) || 0,
      commission: Number(row.commission) || 0,
      movements: Array.isArray(row.movements)
        ? row.movements.map((m) => ({
          id: m.id || uid(),
          year: Number(m.year) || new Date().getFullYear(),
          month: m.month || "01",
          amount: Number(m.amount) || 0,
          commission: Number(m.commission) || 0,
          concept: m.concept || ""
        }))
        : []
    };
  }

  function holdingInvested(h) {
    const moves = (h.movements || []).reduce((s, m) => s + (Number(m.amount) || 0), 0);
    return (Number(h.invested) || 0) + moves;
  }

  function holdingCommission(h) {
    const moves = (h.movements || []).reduce((s, m) => s + (Number(m.commission) || 0), 0);
    return (Number(h.commission) || 0) + moves;
  }

  // Rendimiento = vale hoy − capital aportado − comisiones + dividendos cobrados.
  // Un dividendo reinvertido no es aporte: ya está dentro de lo que vale hoy la posición.
  function holdingCashDividends(pot, holdingId) {
    return (pot.dividends || [])
      .filter((d) => d.holdingId === holdingId && !d.reinvested)
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  }

  function holdingReturns(h, pot) {
    const cashDividends = pot ? holdingCashDividends(pot, h.id) : 0;
    return (Number(h.available) || 0) - holdingInvested(h) - holdingCommission(h) + cashDividends;
  }

  function normalizeDividend(row) {
    return {
      id: row.id || uid(),
      holdingId: row.holdingId || "",
      year: Number(row.year) || new Date().getFullYear(),
      month: row.month || "01",
      amount: Number(row.amount) || 0,
      reinvested: Boolean(row.reinvested)
    };
  }

  function normalizeYieldChange(row) {
    return {
      id: row.id || uid(),
      year: Number(row.year) || new Date().getFullYear(),
      month: row.month || "01",
      annualYieldPct: Number(row.annualYieldPct) || 0
    };
  }

  function normalizeInvestment(row) {
    let type = row.type;
    if (type === "general") type = "bolsa";
    if (!INVEST_TYPES.some((t) => t.id === type)) type = "cdt";
    const termDays = row.termDays != null
      ? Math.max(1, Number(row.termDays) || 180)
      : Math.max(1, (Number(row.termMonths) || 6) * 30);
    const capital = Number(row.initialAmount) || 0;
    let interestRatePct = Number(row.interestRatePct);
    if (!Number.isFinite(interestRatePct)) {
      if (Number(row.interestGross) && capital) {
        interestRatePct = (Number(row.interestGross) / capital) * (365 / termDays) * 100;
      } else if (Number(row.interestAmount) && capital) {
        interestRatePct = (Number(row.interestAmount) / capital) * (365 / termDays) * 100;
      } else {
        interestRatePct = 0;
      }
    }
    const interestGross = capital * (interestRatePct / 100) * (termDays / 365);
    const payout = row.interestPayout === "mensual" ? "mensual" : "final";
    const annualYieldPct = Number(row.annualYieldPct) || 0;
    const yieldChanges = Array.isArray(row.yieldChanges) && row.yieldChanges.length
      ? row.yieldChanges.map(normalizeYieldChange)
      : (annualYieldPct
        ? [normalizeYieldChange({
          year: Number(row.openYear) || new Date().getFullYear(),
          month: row.openMonth || "01",
          annualYieldPct
        })]
        : []);
    return {
      id: row.id || uid(),
      name: row.name || "Producto",
      type,
      bankId: row.bankId || "",
      initialAmount: capital,
      openYear: Number(row.openYear) || new Date().getFullYear(),
      openMonth: row.openMonth || "01",
      openDay: Math.min(31, Math.max(1, Number(row.openDay) || 1)),
      interestGross,
      interestRatePct,
      interestPayout: payout,
      taxPct: row.taxPct == null ? DEFAULT_TAX_PCT : Number(row.taxPct),
      annualYieldPct,
      yieldChanges,
      termDays,
      compounding: row.compounding === "diario" ? "diario" : "mensual",
      holdings: Array.isArray(row.holdings) ? row.holdings.map(normalizeHolding) : [],
      dividends: Array.isArray(row.dividends) ? row.dividends.map(normalizeDividend) : []
    };
  }

  function normalizeAccount(row) {
    return {
      id: row.id || uid(),
      name: row.name || "Cuenta",
      bankId: row.bankId || "",
      type: ACCOUNT_TYPES.some((t) => t.id === row.type) ? row.type : "ahorros",
      openingBalance: Number(row.openingBalance) || 0,
      openingYear: Number(row.openingYear) || new Date().getFullYear(),
      openingMonth: row.openingMonth || monthKey(new Date().getMonth()),
      notes: row.notes || ""
    };
  }

  // Un broker es un banco de otro tipo: mismo id, mismos datos. Los datos anteriores no tienen «kind» y siguen siendo bancos.
  function normalizeBank(row) {
    const kind = row.kind === "broker" ? "broker" : "banco";
    return {
      id: row.id || uid(),
      name: row.name || (kind === "broker" ? "Broker" : "Banco"),
      kind
    };
  }

  function isBroker(bank) {
    return Boolean(bank) && bank.kind === "broker";
  }

  function normalizeAsset(row) {
    return {
      id: row.id || uid(),
      name: row.name || "Patrimonio",
      kind: ASSET_KINDS.some((item) => item.id === row.kind) ? row.kind : "otro",
      value: Number(row.value) || 0,
      notes: row.notes || ""
    };
  }

  const now = new Date();
  const state = {
    profile: { name: "" },
    viewYear: now.getFullYear(),
    openMonth: null,
    openInvestId: null,
    tab: "recopilado",
    bankFilter: "all",
    usdRate: 0,
    savingsLayout: "compact",
    investLayout: "compact",
    debtsLayout: "compact",
    expandedDebtId: null,
    cardsLayout: "compact",
    expandedCardId: null,
    flowChartsOpen: false,
    treasury: NorteSheet.normalize(null),
    banks: [],
    accounts: [],
    assets: [],
    debts: [],
    cards: [],
    savings: [],
    investments: [],
    years: {}
  };

  // Resumen: qué casilla está elegida (deudas, tarjetas, ahorros o inversiones) y cuál inversión
  let overviewSection = null;
  let overviewInvestId = null;

  const overview = document.getElementById("view-overview");
  const monthView = document.getElementById("view-month");
  const investView = document.getElementById("view-invest");
  const nameInput = document.getElementById("nombre");
  const notesInput = document.getElementById("month-notes");
  const banksModal = document.getElementById("banks-modal");
  const panels = {
    recopilado: document.getElementById("panel-recopilado"),
    meses: document.getElementById("panel-meses"),
    patrimonio: document.getElementById("panel-patrimonio"),
    factura: document.getElementById("panel-factura"),
    tesoreria: document.getElementById("panel-tesoreria")
  };

  function money(value) {
    return Norte.formatMoney(value, CURRENCY);
  }

  function moneyDec(value, currency = CURRENCY) {
    const locale = currency === "COP" ? "es-CO" : "en-US";
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
  }

  function moneyInv(value, pot) {
    if (pot && pot.type === "bolsa") return moneyDec(value, "USD");
    return moneyDec(value, CURRENCY);
  }

  function usdRate() {
    return Math.max(0, Number(state.usdRate) || 0);
  }

  function toCop(usdAmount) {
    return (Number(usdAmount) || 0) * usdRate();
  }

  // Para ahorros, deudas, tarjetas y cuentas (onlyBank) no se propone un broker
  function defaultBankId(onlyBank) {
    const active = activeBankId();
    if (active !== null) return active;
    const usable = state.banks.filter((bank) => !onlyBank || !isBroker(bank));
    return usable[0] ? usable[0].id : "";
  }

  function categoryById(id) {
    if (id === "ahorros" || id === "ahorro" || id === "inversion") {
      return CATEGORIES.find((item) => item.id === "otros");
    }
    return CATEGORIES.find((item) => item.id === id) || CATEGORIES.at(-1);
  }

  function investTypeLabel(type) {
    return (INVEST_TYPES.find((item) => item.id === type) || INVEST_TYPES[0]).label;
  }

  function isPositionType(type) {
    return type === "bolsa" || type === "manual";
  }

  function includeLooseAssets(allBanks) {
    return Boolean(allBanks) || state.bankFilter === "all" || state.bankFilter === "none";
  }

  function assetTotal() {
    return state.assets.reduce((sum, asset) => sum + (Number(asset.value) || 0), 0);
  }

  function daysInMonth(year, month) {
    return new Date(Number(year), Number(month), 0).getDate();
  }

  function compoundedInterest(balance, annualPct, year, month, compounding) {
    const annual = (Number(annualPct) || 0) / 100;
    if (compounding === "diario") {
      const days = daysInMonth(year, month);
      return balance * (Math.pow(1 + annual / 365, days) - 1);
    }
    return balance * (annual / 12);
  }

  function investmentWealthCop(pot) {
    if (pot.type === "bolsa") return bolsaValueCop(pot).available;
    if (pot.type === "manual") return bolsaTotals(pot).available;
    if (pot.type === "cdt") return (Number(pot.initialAmount) || 0) + cdtNetInterest(pot);
    const snap = investmentSnapshot(pot);
    return snap.available != null ? snap.available : potTotal("investment", pot.id);
  }

  function swapVisible(list, visible, item, delta) {
    const pos = visible.findIndex((row) => row.id === item.id);
    const neighbor = visible[pos + delta];
    if (!neighbor) return;
    const from = list.findIndex((row) => row.id === item.id);
    const to = list.findIndex((row) => row.id === neighbor.id);
    if (from < 0 || to < 0) return;
    const current = list[from];
    list[from] = list[to];
    list[to] = current;
  }

  function gmfCompute(items) {
    let counted = 0;
    (items || []).forEach((item) => {
      const amount = Math.abs(Number(item.amount) || 0);
      if (!amount || !item.charged) return;
      counted += amount;
    });
    return { counted, tax: counted * GMF_RATE };
  }

  function gmfBuckets(entry) {
    const buckets = new Map();
    const add = (bankId, amount, charged) => {
      const key = bankId || "";
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ amount, charged: Boolean(charged) });
    };
    const source = entry || emptyMonth();
    (source.debts || []).forEach((row) => add(row.bankId, row.amount, row.gmf));
    (source.contributions || []).forEach((row) => add(row.bankId, row.amount, row.gmf));
    (source.investments || []).forEach((row) => add(row.bankId, row.amount, row.gmf));
    (source.transfers || []).forEach((row) => add(row.fromBankId, row.amount, row.gmf));
    (source.outflows || []).forEach((row) => add(row.bankId, row.amount, row.gmf));
    (source.cardRows || []).forEach((row) => {
      if (row.kind === "pago") add(row.bankId, row.amount, row.gmf);
    });
    return buckets;
  }

  function gmfForRows(entry) {
    const buckets = gmfBuckets(entry);
    const active = activeBankId();
    const keys = active === null ? [...buckets.keys()] : [active];
    const banks = keys.map((bankId) => ({
      bankId,
      ...gmfCompute(buckets.get(bankId) || [])
    }));
    return {
      banks,
      counted: banks.reduce((sum, bank) => sum + bank.counted, 0),
      tax: banks.reduce((sum, bank) => sum + bank.tax, 0)
    };
  }

  function gmfNoteText() {
    return "Es el 0,4% de lo que marcaste «Con 4x1000».";
  }

  function positionUnit(pot) {
    return pot && pot.type === "bolsa" ? "USD" : "COP";
  }

  function bankName(id) {
    if (!id) return "Sin banco";
    const bank = state.banks.find((item) => item.id === id);
    return bank ? bank.name : "Sin banco";
  }

  function matchesBank(bankId) {
    if (state.bankFilter === "all") return true;
    if (state.bankFilter === "none") return !bankId;
    return bankId === state.bankFilter;
  }

  // banco activo para anotar en Movimientos (null = "Todos", no se anota consolidado)
  function activeBankId() {
    if (state.bankFilter === "all") return null;
    if (state.bankFilter === "none") return "";
    return state.bankFilter;
  }

  function monthRequiresBank() {
    return activeBankId() === null;
  }

  // El que se mira es un broker: solo inversiones y movimientos entre mis bancos
  function activeIsBroker() {
    const active = activeBankId();
    return active ? isBroker(state.banks.find((item) => item.id === active)) : false;
  }

  function rowMatchesActiveBank(row) {
    const active = activeBankId();
    if (active === null) return true;
    return (row.bankId || "") === active;
  }

  function filterMonthRows(rows) {
    return (rows || []).filter(rowMatchesActiveBank);
  }

  function monthViewEntry(entry) {
    if (!entry) return emptyMonth();
    const active = activeBankId();
    if (active === null) {
      return {
        notes: entry.notes || "",
        incomes: entry.incomes || [],
        debts: entry.debts || [],
        contributions: entry.contributions || [],
        investments: entry.investments || [],
        transfers: entry.transfers || [],
        outflows: entry.outflows || [],
        cardRows: entry.cardRows || []
      };
    }
    return {
      notes: (entry.notesByBank && entry.notesByBank[active]) || "",
      incomes: filterMonthRows(entry.incomes),
      debts: filterMonthRows(entry.debts),
      contributions: filterMonthRows(entry.contributions),
      investments: filterMonthRows(entry.investments),
      transfers: (entry.transfers || []).filter((row) =>
        (row.fromBankId || "") === active || (row.toBankId || "") === active
      ),
      outflows: filterMonthRows(entry.outflows),
      cardRows: filterMonthRows(entry.cardRows)
    };
  }

  // Rol de una transferencia entre mis bancos según el banco que se mira:
  // "send" = lo envía, "receive" = lo recibe, "internal" = sale y entra al mismo banco.
  function transferRole(row, bankId) {
    const from = row.fromBankId || "";
    const to = row.toBankId || "";
    if (from === to) return from === bankId ? "internal" : "";
    if (from === bankId) return "send";
    if (to === bankId) return "receive";
    return "";
  }

  function transferEffects(rows, bankScope) {
    let inbound = 0;
    let outbound = 0;
    let linkedInvest = 0;
    let investOut = 0;
    (rows || []).forEach((row) => {
      const amount = Math.abs(Number(row.amount) || 0);
      if (!amount) return;
      const linked = Boolean(row.investmentId);
      if (bankScope === null) {
        // En "Todos" las transferencias entre mis bancos se anulan; solo cuenta lo que llega a una inversión
        if (linked) linkedInvest += amount;
        return;
      }
      const role = transferRole(row, bankScope);
      if (role === "internal") {
        if (linked) linkedInvest += amount;
        return;
      }
      if (role === "send") {
        if (linked) investOut += amount;
        else outbound += amount;
      }
      if (role === "receive") {
        // El banco que recibe lo cuenta como un ingreso; si va a una inversión, la inversión lo toma enseguida
        inbound += amount;
        if (linked) linkedInvest += amount;
      }
    });
    return { inbound, outbound, linkedInvest, investOut, net: inbound - outbound };
  }

  function ensureYear(year) {
    const key = String(year);
    if (!state.years[key]) state.years[key] = { months: {} };
    return state.years[key];
  }

  function getMonth(year, key, create) {
    const y = ensureYear(year);
    if (!y.months[key] && create) y.months[key] = emptyMonth();
    if (y.months[key]) normalizeMonth(y.months[key]);
    return y.months[key] || null;
  }

  function currentMonth() {
    if (!state.openMonth) return null;
    return getMonth(state.openMonth.year, state.openMonth.month, true);
  }

  function sumList(rows) {
    return (rows || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  }

  function contribSigned(row) {
    const amount = Math.abs(Number(row.amount) || 0);
    return row.kind === "retiro" ? -amount : amount;
  }

  function sumContribs(rows) {
    return (rows || []).reduce((sum, row) => sum + contribSigned(row), 0);
  }

  function sumDebts(rows) {
    let pay = 0;
    let borrow = 0;
    (rows || []).forEach((row) => {
      const amount = Math.abs(Number(row.amount) || 0);
      if (row.kind === "prestamo") borrow += amount;
      else pay += amount;
    });
    return { pay, borrow };
  }

  function sumCardRows(rows, kind) {
    return (rows || [])
      .filter((row) => row.kind === kind)
      .reduce((sum, row) => sum + Math.abs(Number(row.amount) || 0), 0);
  }

  // Lo que se compró con tarjeta en el mes (el gasto con tipo: café, mercado, ropa…)
  function spendRows(entry) {
    return ((entry && entry.cardRows) || []).filter((row) => row.kind === "compra");
  }

  function monthTotals(entry) {
    const debt = sumDebts(entry && entry.debts);
    const cardBuy = sumCardRows(entry && entry.cardRows, "compra");
    const cardPay = sumCardRows(entry && entry.cardRows, "pago");
    const outflow = sumList(entry && entry.outflows);
    const expense = cardBuy;
    const contrib = sumContribs(entry && entry.contributions);
    const investDirect = sumList(entry && entry.investments);
    const active = activeBankId();
    const xfer = transferEffects(entry && entry.transfers, active);
    const income = sumList(entry && entry.incomes) + xfer.inbound;
    const invest = investDirect + xfer.linkedInvest;
    const aportes = Math.max(contrib, 0);
    const retiros = Math.max(-contrib, 0);
    // Lo que de verdad sale de tus bancos (las compras con tarjeta salen cuando pagas la tarjeta)
    const cashOut = debt.pay + aportes + invest + outflow + cardPay;
    return {
      income,
      expense,
      contrib,
      aportes,
      retiros,
      invest,
      transferIn: xfer.inbound,
      transferOut: xfer.outbound,
      transferNet: xfer.net,
      transferInvest: xfer.investOut,
      outflow,
      cardBuy,
      cardPay,
      cashOut,
      debtPay: debt.pay,
      debtNew: debt.borrow,
      egresos: expense,
      ahorros: contrib,
      inversiones: invest,
      balance: income - cashOut + debt.borrow + retiros - xfer.outbound - xfer.investOut
    };
  }

  function yearTotals(year, onlyMonths) {
    const y = state.years[String(year)];
    const acc = {
      income: 0, expense: 0, contrib: 0, invest: 0,
      egresos: 0, ahorros: 0, inversiones: 0, balance: 0, aportes: 0, retiros: 0,
      transferIn: 0, transferOut: 0, transferNet: 0, transferInvest: 0, debtPay: 0, debtNew: 0,
      outflow: 0, cardBuy: 0, cardPay: 0, cashOut: 0
    };
    if (!y) return acc;
    Object.entries(y.months).forEach(([key, entry]) => {
      if (onlyMonths && !onlyMonths.includes(key)) return;
      const t = monthTotals(monthViewEntry(normalizeMonth(entry)));
      acc.income += t.income;
      acc.expense += t.expense;
      acc.contrib += t.contrib;
      acc.invest += t.invest;
      acc.egresos += t.egresos;
      acc.ahorros += t.ahorros;
      acc.inversiones += t.inversiones;
      acc.aportes += t.aportes;
      acc.retiros += t.retiros;
      acc.transferIn += t.transferIn;
      acc.transferOut += t.transferOut;
      acc.transferNet += t.transferNet;
      acc.transferInvest += t.transferInvest;
      acc.outflow += t.outflow;
      acc.cardBuy += t.cardBuy;
      acc.cardPay += t.cardPay;
      acc.cashOut += t.cashOut;
      acc.debtPay += t.debtPay;
      acc.debtNew += t.debtNew;
      acc.balance += t.balance;
    });
    return acc;
  }

  // Los años que tiene el usuario (los que agregó) más el que está viendo
  function userYears() {
    const keys = Object.keys(state.years).map(Number);
    keys.push(state.viewYear);
    return [...new Set(keys)].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  }

  function allYearsList() {
    const keys = Object.keys(state.years).map(Number);
    keys.push(state.viewYear);
    state.accounts.forEach((acc) => keys.push(acc.openingYear));
    state.investments.forEach((inv) => keys.push(inv.openYear));
    return [...new Set(keys)].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  }

  function potFlow(kind, id, untilYear) {
    const field = kind === "saving" ? "contributions" : "investments";
    const key = kind === "saving" ? "savingId" : "investmentId";
    let total = 0;
    Object.entries(state.years).forEach(([yearKey, year]) => {
      if (untilYear != null && Number(yearKey) > untilYear) return;
      Object.values(year.months || {}).forEach((entry) => {
        (entry[field] || []).forEach((row) => {
          if (row[key] !== id) return;
          total += kind === "saving" ? contribSigned(row) : (Number(row.amount) || 0);
        });
        if (kind === "investment") {
          (entry.transfers || []).forEach((row) => {
            if (row.investmentId !== id) return;
            total += Number(row.amount) || 0;
          });
        }
      });
    });
    return total;
  }

  function potTotal(kind, id) {
    const pot = kind === "saving"
      ? state.savings.find((item) => item.id === id)
      : state.investments.find((item) => item.id === id);
    if (kind === "investment" && pot && isPositionType(pot.type)) {
      return bolsaTotals(pot).invested;
    }
    const initial = pot ? (Number(pot.initialAmount) || 0) : 0;
    return initial + potFlow(kind, id);
  }

  // Saldo al cierre de untilYear (incluye capital inicial + flujos de ese año y anteriores)
  function potTotalUntil(kind, id, untilYear) {
    const pot = kind === "saving"
      ? state.savings.find((item) => item.id === id)
      : state.investments.find((item) => item.id === id);
    if (kind === "investment" && pot && isPositionType(pot.type)) {
      return bolsaStockUntil(pot, untilYear);
    }
    const initial = pot ? (Number(pot.initialAmount) || 0) : 0;
    return initial + potFlow(kind, id, untilYear);
  }

  function debtFlow(id, untilYear) {
    const flow = { paid: 0, borrowed: 0 };
    Object.entries(state.years).forEach(([yearKey, year]) => {
      if (untilYear != null && Number(yearKey) > untilYear) return;
      Object.values(year.months || {}).forEach((entry) => {
        (entry.debts || []).forEach((row) => {
          if (row.debtId !== id) return;
          const amount = Math.abs(Number(row.amount) || 0);
          if (row.kind === "prestamo") flow.borrowed += amount;
          else flow.paid += amount;
        });
      });
    });
    return flow;
  }

  function debtProgress(debt, untilYear) {
    const flow = debtFlow(debt.id, untilYear);
    const owed = (Number(debt.initialAmount) || 0) + flow.borrowed;
    const left = Math.max(0, owed - flow.paid);
    return { ...flow, owed, left, share: owed > 0 ? Math.min(100, (flow.paid / owed) * 100) : 0 };
  }

  function debtBalance(debt, untilYear) {
    return debtProgress(debt, untilYear).left;
  }

  function cardFlow(id, untilYear) {
    const flow = { bought: 0, paid: 0 };
    Object.entries(state.years).forEach(([yearKey, year]) => {
      if (untilYear != null && Number(yearKey) > untilYear) return;
      Object.values(year.months || {}).forEach((entry) => {
        (entry.cardRows || []).forEach((row) => {
          if (row.cardId !== id) return;
          const amount = Math.abs(Number(row.amount) || 0);
          if (row.kind === "pago") flow.paid += amount;
          else flow.bought += amount;
        });
      });
    });
    return flow;
  }

  function cardProgress(card, untilYear) {
    const flow = cardFlow(card.id, untilYear);
    const owed = (Number(card.initialAmount) || 0) + flow.bought;
    const left = Math.max(0, owed - flow.paid);
    return { ...flow, owed, left, share: owed > 0 ? Math.min(100, (flow.paid / owed) * 100) : 0 };
  }

  function cardBalance(card, untilYear) {
    return cardProgress(card, untilYear).left;
  }

  // Cuotas que toca pagar en un mes: cada compra se divide en sus cuotas y la primera se paga el mes siguiente
  function cardDue(cardId, year, month) {
    const target = Number(year) * 12 + Number(month) - 1;
    let due = 0;
    Object.entries(state.years).forEach(([yearKey, y]) => {
      Object.entries(y.months || {}).forEach(([monthKeyValue, entry]) => {
        const bought = Number(yearKey) * 12 + Number(monthKeyValue) - 1;
        (entry.cardRows || []).forEach((row) => {
          if (row.cardId !== cardId || row.kind !== "compra") return;
          const n = Math.max(1, Math.round(Number(row.installments) || 1));
          if (target > bought && target <= bought + n) due += (Math.abs(Number(row.amount) || 0)) / n;
        });
      });
    });
    return due;
  }

  function bolsaStockUntil(pot, untilYear) {
    return (pot.holdings || []).reduce((acc, h) => {
      const base = Number(h.invested) || 0;
      const moves = (h.movements || [])
        .filter((m) => Number(m.year) <= untilYear)
        .reduce((s, m) => s + (Number(m.amount) || 0), 0);
      return acc + base + moves;
    }, 0);
  }

  // Solo flujos de años estrictamente anteriores (sin capital inicial)
  function potFlowBeforeYear(kind, id, year) {
    return potFlow(kind, id, year - 1);
  }

  function carryInTotals(year) {
    let savings = 0;
    let investments = 0;
    let savingsInitial = 0;
    let investmentsInitial = 0;
    state.savings.filter((s) => matchesBank(s.bankId)).forEach((s) => {
      savingsInitial += Number(s.initialAmount) || 0;
      savings += potFlowBeforeYear("saving", s.id, year);
    });
    state.investments.filter((s) => matchesBank(s.bankId)).forEach((s) => {
      if (isPositionType(s.type)) {
        const rate = s.type === "bolsa" ? usdRate() : 1;
        investmentsInitial += (s.holdings || []).reduce((acc, h) => acc + (Number(h.invested) || 0), 0) * rate;
        investments += (s.holdings || []).reduce((acc, h) => acc + (h.movements || [])
          .filter((m) => Number(m.year) < year)
          .reduce((sum, m) => sum + (Number(m.amount) || 0), 0), 0) * rate;
      } else {
        investmentsInitial += Number(s.initialAmount) || 0;
        investments += potFlowBeforeYear("investment", s.id, year);
      }
    });
    return {
      savings,
      investments,
      savingsInitial,
      investmentsInitial,
      opening: savingsInitial + investmentsInitial,
      priorFlow: savings + investments,
      total: savingsInitial + investmentsInitial + savings + investments
    };
  }

  function bolsaValueCop(pot) {
    const snap = bolsaTotals(pot);
    return {
      invested: toCop(snap.invested),
      available: toCop(snap.available),
      commission: toCop(snap.commission),
      returns: toCop(snap.returns)
    };
  }

  function patrimonioBreakdown(year, allBanks) {
    const bankOk = allBanks ? () => true : matchesBank;
    const accountSource = allBanks
      ? state.accounts.filter((acc) => Number(acc.openingYear) <= year)
      : patrimonioVisibleInYear(year);
    const accounts = accountSource
      .filter((acc) => bankOk(acc.bankId))
      .reduce((sum, acc) => sum + (Number(acc.openingBalance) || 0), 0);
    const savings = state.savings
      .filter((s) => bankOk(s.bankId))
      .reduce((sum, s) => sum + potTotalUntil("saving", s.id, year), 0);
    const investments = state.investments
      .filter((s) => bankOk(s.bankId))
      .reduce((sum, s) => sum + investmentWealthCop(s), 0);
    const assets = includeLooseAssets(allBanks) ? assetTotal() : 0;
    const debts = state.debts
      .filter((d) => bankOk(d.bankId))
      .reduce((sum, d) => sum + debtBalance(d, year), 0)
      + state.cards
        .filter((c) => bankOk(c.bankId))
        .reduce((sum, c) => sum + cardBalance(c, year), 0);
    return {
      accounts,
      savings,
      investments,
      assets,
      debts,
      total: accounts + savings + investments + assets - debts
    };
  }

  function filteredAccounts() {
    return state.accounts.filter((acc) => matchesBank(acc.bankId));
  }

  function patrimonioTotal() {
    return patrimonioBreakdown(state.viewYear).total;
  }

  function patrimonioVisibleInYear(year) {
    return filteredAccounts().filter((acc) => Number(acc.openingYear) <= year);
  }

  function expenseSlices(expenses, contrib, invest, debtPay, outflow, transferInvest) {
    const map = {};
    (expenses || []).forEach((row) => {
      const cat = categoryById(row.category).id;
      map[cat] = (map[cat] || 0) + (Number(row.amount) || 0);
    });
    const slices = CATEGORIES.map((category) => ({
      ...category,
      value: map[category.id] || 0
    }));
    if (debtPay > 0) {
      slices.push({ id: "pagos-deuda", label: "Pagos a deudas", color: DEBT_COLOR, value: debtPay });
    }
    if (outflow > 0) {
      slices.push({ id: "terceros", label: "Transferencias y retiros", color: "#7fb3c8", value: outflow });
    }
    if (transferInvest > 0) {
      slices.push({ id: "transferencia-inversion", label: "Transferencias a inversión", color: "#c59bf0", value: transferInvest });
    }
    if (contrib > 0) {
      slices.push({ id: "aportes-ahorro", label: "Aportes a ahorros", color: "#6c9eff", value: contrib });
    }
    if (invest > 0) {
      slices.push({ id: "aportes-inversion", label: "Aportes a inversiones", color: "#a68cf7", value: invest });
    }
    return slices.filter((item) => item.value > 0);
  }

  function yearOutflowSlices(year) {
    const y = state.years[String(year)];
    const expenses = [];
    let contrib = 0;
    let invest = 0;
    let debtPay = 0;
    let outflow = 0;
    let transferInvest = 0;
    if (y) {
      Object.values(y.months).forEach((entry) => {
        const sliced = monthViewEntry(normalizeMonth(entry));
        spendRows(sliced).forEach((row) => expenses.push(row));
        contrib += Math.max(sumContribs(sliced.contributions), 0);
        const t = monthTotals(sliced);
        invest += t.invest;
        debtPay += sumDebts(sliced.debts).pay;
        outflow += t.outflow;
        transferInvest += t.transferInvest;
      });
    }
    return expenseSlices(expenses, contrib, invest, debtPay, outflow, transferInvest);
  }

  function metric(label, value, sub, extraClass, hero) {
    const article = document.createElement("article");
    article.className = hero ? "metric is-hero" : "metric";
    const k = document.createElement("div");
    k.className = "label";
    k.textContent = label;
    const strong = document.createElement("strong");
    if (extraClass) strong.className = extraClass;
    strong.textContent = value;
    article.append(k, strong);
    // Con una lista, cada dato va en su propia línea (así una cifra larga no queda partida a la mitad)
    if (Array.isArray(sub) ? sub.length : sub) {
      const p = document.createElement("p");
      p.className = "sub";
      if (Array.isArray(sub)) {
        sub.forEach((line) => p.appendChild(Object.assign(document.createElement("span"), { className: "sub-line", textContent: line })));
      } else {
        p.textContent = sub;
      }
      article.appendChild(p);
    }
    return article;
  }

  function makeInput(value, onChange, attrs = {}) {
    const input = document.createElement("input");
    input.className = "input";
    input.value = value == null ? "" : value;
    Object.entries(attrs).forEach(([key, val]) => input.setAttribute(key, val));
    input.addEventListener("input", () => onChange(input));
    return input;
  }

  function makeSelect(value, options, onChange) {
    return Norte.menuSelect(value, options, onChange);
  }

  // only = "banco" deja fuera a los brokers (ahorros, deudas y tarjetas no van en un broker);
  // keep conserva el que ya estaba elegido para no perder datos antiguos.
  function bankOptions(includeEmpty, only, keep) {
    const opts = [];
    if (includeEmpty) opts.push({ value: "", label: "Sin banco" });
    state.banks.forEach((bank) => {
      if (only === "banco" && isBroker(bank) && bank.id !== keep) return;
      opts.push({ value: bank.id, label: isBroker(bank) ? `${bank.name} · broker` : bank.name });
    });
    return opts;
  }

  function bankFilterOptions(kind) {
    return state.banks
      .filter((bank) => (kind === "broker") === isBroker(bank))
      .map((bank) => ({ id: bank.id, label: bank.name }));
  }

  function monthOptions() {
    return MONTHS.map((name, index) => ({ value: monthKey(index), label: name }));
  }

  function removeButton(onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "icon-btn";
    button.setAttribute("aria-label", "Eliminar");
    button.textContent = "×";
    button.addEventListener("click", onClick);
    return button;
  }

  function editButton(onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "icon-btn";
    button.setAttribute("aria-label", "Editar");
    button.textContent = "✎";
    button.addEventListener("click", onClick);
    return button;
  }

  function monthHasData(entry) {
    if (!entry) return false;
    const t = monthTotals(entry);
    return t.income > 0 || t.expense > 0 || t.contrib !== 0 || t.invest > 0
      || t.transferIn > 0 || t.transferOut > 0 || t.transferInvest > 0 || t.debtPay > 0 || t.debtNew > 0
      || t.outflow > 0 || t.cardBuy > 0 || t.cardPay > 0;
  }

  function setView(mode) {
    overview.hidden = mode !== "overview";
    monthView.hidden = mode !== "month";
    investView.hidden = mode !== "invest";
  }

  const SIDE_TABS = {
    resumen: "recopilado",
    movimientos: "meses",
    patrimonio: "patrimonio",
    factura: "factura",
    calculos: "tesoreria",
    tesoreria: "tesoreria"
  };

  function selectYear(year) {
    state.viewYear = year;
    ensureYear(year);
    if (state.openMonth) closeMonth();
    else if (state.openInvestId) closeInvest();
    else render();
  }

  function selectBank(id) {
    state.bankFilter = id;
    render();
  }

  // Año y banco también se pueden cambiar desde el menú lateral
  function syncSideContext() {
    if (!Norte.setSideContext) return;
    const years = userYears();
    const nextYear = years[years.length - 1] + 1;
    const brokers = bankFilterOptions("broker");
    const filters = [
      { id: "all", label: "Todos" },
      ...bankFilterOptions("banco"),
      { id: "none", label: "Sin banco" }
    ];
    const brokerPicked = brokers.find((item) => item.id === state.bankFilter);
    const bankLabel = brokerPicked ? "Ninguno" : (filters.find((item) => item.id === state.bankFilter) || filters[0]).label;
    Norte.setSideContext({
      label: "Estás viendo",
      groups: [
        {
          key: "ctx-year",
          label: "Año",
          icon: "calendar",
          value: String(state.viewYear),
          options: years.map((year) => ({ id: year, label: String(year), active: year === state.viewYear })),
          onSelect: (year) => selectYear(Number(year)),
          adds: [
            { label: `Añadir ${nextYear}`, run: () => selectYear(nextYear) },
            { label: "Editar años", icon: "edit", run: () => openYearsModal() }
          ]
        },
        {
          key: "ctx-bank",
          label: "Banco",
          icon: "bank",
          value: bankLabel,
          compact: true,
          options: filters.map((item) => ({ id: item.id, label: item.label, active: item.id === state.bankFilter })),
          onSelect: selectBank,
          adds: [
            { label: "Agregar banco", run: () => addBankEntry("banco") },
            { label: "Editar bancos y brokers", icon: "edit", run: () => openBanksModal() }
          ]
        },
        {
          key: "ctx-broker",
          label: "Broker",
          icon: "broker",
          value: brokerPicked ? brokerPicked.name : (brokers.length ? "Elige uno" : "Ninguno"),
          compact: true,
          options: brokers.map((item) => ({ id: item.id, label: item.label, active: item.id === state.bankFilter })),
          onSelect: selectBank,
          adds: [
            { label: "Agregar broker", run: () => addBankEntry("broker") },
            { label: "Editar bancos y brokers", icon: "edit", run: () => openBanksModal() }
          ]
        }
      ]
    });
  }

  function syncSide() {
    if (!Norte.setSideActive) return;
    const tab = state.openMonth ? "meses" : state.openInvestId ? "recopilado" : state.tab;
    Norte.setSideActive(`fp-${tab}`);
    syncSideContext();
  }

  function goTab(tab) {
    state.openMonth = null;
    state.openInvestId = null;
    state.tab = tab;
    render();
    Norte.scrollTop();
  }

  function setTab(tab) {
    state.tab = tab;
    Object.entries(panels).forEach(([name, node]) => {
      if (!node) return;
      node.hidden = name !== tab;
    });
    document.querySelectorAll(".overview-tabbar [data-tab]").forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    const desc = document.getElementById("tab-desc");
    if (desc) desc.textContent = TAB_DESC[tab] || "";
    syncSide();
    if (tab === "factura") renderInvoice();
    if (tab === "meses") renderMonthGrid();
    if (tab === "patrimonio") renderPatrimonio();
    if (tab === "recopilado") {
      renderDebts();
      renderCards();
      renderSavings();
      renderInvestments();
    }
    if (tab === "tesoreria") renderTreasury();
  }

  let treasurySheet = null;

  function renderTreasury() {
    const box = document.getElementById("treasury-sheet");
    if (!box) return;
    if (!treasurySheet) {
      treasurySheet = NorteSheet.create(box, {
        model: state.treasury,
        toast: (message, type) => Norte.toast(message, type)
      });
      return;
    }
    treasurySheet.refresh();
  }

  function loadTreasury(raw) {
    state.treasury = NorteSheet.normalize(raw);
    if (treasurySheet) treasurySheet.setModel(state.treasury);
  }

  function openMonth(year, key) {
    state.viewYear = Number(year);
    state.openMonth = { year: Number(year), month: key };
    state.openInvestId = null;
    getMonth(year, key, true);
    if (location.hash !== `#${year}-${key}`) location.hash = `${year}-${key}`;
    render();
    Norte.scrollTop();
  }

  function closeMonth() {
    state.openMonth = null;
    state.tab = "meses";
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    render();
    Norte.scrollTop();
  }

  function openInvest(id) {
    overviewSection = "invest";
    overviewInvestId = id;
    state.openInvestId = id;
    state.openMonth = null;
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    render();
    Norte.scrollTop();
  }

  function closeInvest() {
    state.openInvestId = null;
    state.tab = "recopilado";
    render();
    Norte.scrollTop();
  }

  function readTabHash() {
    const name = location.hash.replace(/^#/, "");
    return SIDE_TABS[name] || null;
  }

  function readHash() {
    const match = /^#(\d{4})-(\d{2})$/.exec(location.hash);
    if (!match) return null;
    return { year: Number(match[1]), month: match[2] };
  }

  function renderYearBar() {
    const monthsYear = document.getElementById("months-year");
    if (monthsYear) monthsYear.textContent = String(state.viewYear);
    const usdInput = document.getElementById("usd-rate");
    if (usdInput && document.activeElement !== usdInput) {
      usdInput.value = state.usdRate ? String(state.usdRate) : "";
    }
  }

  // Todos, bancos, brokers y sin banco (los brokers van marcados)
  function bankChipFilters() {
    return [
      { id: "all", label: "Todos" },
      ...bankFilterOptions("banco"),
      ...bankFilterOptions("broker").map((item) => ({ ...item, broker: true })),
      { id: "none", label: "Sin banco" }
    ];
  }

  // Bancos y brokers se ordenan por separado: se intercambia solo con el vecino de su misma clase
  function moveBank(bank, delta) {
    const peers = state.banks.filter((item) => isBroker(item) === isBroker(bank));
    const neighbor = peers[peers.indexOf(bank) + delta];
    if (!neighbor) return;
    const from = state.banks.indexOf(bank);
    const to = state.banks.indexOf(neighbor);
    state.banks[from] = neighbor;
    state.banks[to] = bank;
    renderBanksModal();
    syncSideContext();
  }

  // Cambiar de banco a broker (o al revés) es cambiar la marca del mismo registro: no se mueve ni se borra nada
  function convertBank(bank, kind) {
    bank.kind = kind === "broker" ? "broker" : "banco";
    renderBanksModal();
    syncSideContext();
    Norte.toast(bank.kind === "broker"
      ? `«${bank.name || "Broker"}» ahora es un broker. Tus datos siguen igual.`
      : `«${bank.name || "Banco"}» ahora es un banco. Tus datos siguen igual.`);
  }

  function renderBanksModal() {
    const boxes = {
      banco: document.getElementById("banks-list"),
      broker: document.getElementById("brokers-list")
    };
    Object.values(boxes).forEach((box) => box.replaceChildren());
    const empties = {
      banco: "Añade Bancolombia, Nequi, Davivienda… y filtra patrimonio, ahorros e inversiones.",
      broker: "Aún no tienes brokers. Si ya guardas inversiones en un banco, ábrelo aquí y usa «Pasar a broker»: se conservan todos sus datos."
    };
    Object.entries(boxes).forEach(([kind, box]) => {
      if (state.banks.some((bank) => isBroker(bank) === (kind === "broker"))) return;
      box.appendChild(Object.assign(document.createElement("p"), { className: "empty-note", textContent: empties[kind] }));
    });
    state.banks.forEach((bank) => {
      const peers = state.banks.filter((item) => isBroker(item) === isBroker(bank));
      const index = peers.indexOf(bank);
      const box = isBroker(bank) ? boxes.broker : boxes.banco;
      const card = document.createElement("article");
      card.className = "saving-card bank-card";
      const broker = isBroker(bank);
      const nameField = document.createElement("div");
      nameField.className = "field bank-name";
      const label = document.createElement("label");
      label.textContent = broker ? "Nombre del broker" : "Nombre del banco";
      nameField.append(
        label,
        makeInput(bank.name, (input) => {
          bank.name = input.value;
          syncSideContext();
        }, { type: "text", placeholder: broker ? "Trii, Interactive Brokers…" : "Bancolombia" })
      );
      // Pasar de un tipo a otro no mueve ni borra nada: es el mismo registro, con los mismos datos
      const kindField = document.createElement("div");
      kindField.className = "field bank-kind-field";
      const convert = document.createElement("button");
      convert.type = "button";
      convert.className = "btn btn-outline bank-convert";
      convert.textContent = broker ? "Pasar a banco" : "Pasar a broker";
      convert.addEventListener("click", () => convertBank(bank, broker ? "banco" : "broker"));
      kindField.append(
        Object.assign(document.createElement("label"), { textContent: "Tipo" }),
        convert
      );
      const owns = {
        savings: state.savings.filter((s) => s.bankId === bank.id).length,
        debts: state.debts.filter((d) => d.bankId === bank.id).length,
        cards: state.cards.filter((c) => c.bankId === bank.id).length,
        investments: state.investments.filter((s) => s.bankId === bank.id).length
      };
      const extras = owns.savings + owns.debts + owns.cards;
      let hint = null;
      if (!broker && owns.investments > 0 && extras === 0) {
        hint = document.createElement("div");
        hint.className = "bank-kind-hint";
        hint.append(Object.assign(document.createElement("span"), {
          textContent: "Solo tiene inversiones: ¿es un broker? Usa «Pasar a broker»; se conservan todos sus datos."
        }));
      } else if (broker && extras > 0) {
        hint = document.createElement("div");
        hint.className = "bank-kind-hint";
        hint.append(Object.assign(document.createElement("span"), {
          textContent: `Ya tenía ${owns.savings} ahorros, ${owns.debts} deudas y ${owns.cards} tarjetas. Se conservan y siguen contando; solo se muestran en Movimientos mientras tengan datos.`
        }));
      }
      const order = document.createElement("div");
      order.className = "bank-order";
      const up = document.createElement("button");
      up.type = "button";
      up.className = "btn btn-sm btn-icon";
      up.textContent = "↑";
      up.setAttribute("aria-label", broker ? "Subir broker" : "Subir banco");
      up.disabled = index === 0;
      up.addEventListener("click", () => moveBank(bank, -1));
      const down = document.createElement("button");
      down.type = "button";
      down.className = "btn btn-sm btn-icon";
      down.textContent = "↓";
      down.setAttribute("aria-label", broker ? "Bajar broker" : "Bajar banco");
      down.disabled = index === peers.length - 1;
      down.addEventListener("click", () => moveBank(bank, 1));
      order.append(up, down, removeButton(() => {
        const id = bank.id;
        state.banks.splice(state.banks.indexOf(bank), 1);
        state.accounts.forEach((acc) => { if (acc.bankId === id) acc.bankId = ""; });
        state.savings.forEach((s) => { if (s.bankId === id) s.bankId = ""; });
        state.investments.forEach((s) => { if (s.bankId === id) s.bankId = ""; });
        state.debts.forEach((d) => { if (d.bankId === id) d.bankId = ""; });
        state.cards.forEach((c) => { if (c.bankId === id) c.bankId = ""; });
        if (state.bankFilter === id) state.bankFilter = "all";
        renderBanksModal();
        render();
      }));
      card.append(nameField, kindField, order);
      if (hint) card.appendChild(hint);
      box.appendChild(card);
    });
  }

  function yearHasFlow(totals) {
    return totals.income > 0 || totals.expense > 0 || totals.aportes > 0 || totals.retiros > 0
      || totals.invest > 0 || totals.transferIn > 0 || totals.transferOut > 0
      || totals.debtPay > 0 || totals.debtNew > 0 || totals.transferInvest > 0
      || totals.outflow > 0 || totals.cardBuy > 0 || totals.cardPay > 0;
  }

  function syncFlowCharts(hasFlow) {
    const flowCharts = document.getElementById("overview-charts");
    const flowBtn = document.getElementById("toggle-flow-charts");
    if (flowBtn) {
      flowBtn.hidden = !hasFlow;
      flowBtn.setAttribute("aria-expanded", String(Boolean(hasFlow && state.flowChartsOpen)));
      const label = flowBtn.querySelector("span");
      if (label) label.textContent = state.flowChartsOpen ? "Ocultar gráficas" : "Ver gráficas";
    }
    if (flowCharts) flowCharts.hidden = !hasFlow || !state.flowChartsOpen;
  }

  function isFreshStart() {
    if (state.banks.length || state.accounts.length || state.assets.length || state.savings.length
      || state.investments.length || state.debts.length || state.cards.length) return false;
    return !Object.values(state.years).some((year) => Object.values(year.months || {}).some((entry) =>
      ["incomes", "debts", "contributions", "investments", "transfers", "outflows", "cardRows"].some((field) => (entry[field] || []).length)
    ));
  }

  function renderOverview() {
    const onboarding = document.getElementById("onboarding");
    if (onboarding) onboarding.hidden = !isFreshStart();
    const brokerActive = activeIsBroker();
    const totals = yearTotals(state.viewYear);
    const carry = carryInTotals(state.viewYear);
    const patrimonio = patrimonioBreakdown(state.viewYear);
    const spentShare = totals.income > 0
      ? ((totals.cashOut + totals.transferOut + totals.transferInvest) / totals.income) * 100
      : 0;
    const filterNote = state.bankFilter === "all"
      ? "Todos los bancos"
      : state.bankFilter === "none"
        ? "Sin banco asignado"
        : bankName(state.bankFilter);

    document.getElementById("year-metrics").replaceChildren(
      metric(
        "Patrimonio total",
        money(patrimonio.total),
        patrimonio.debts > 0
          ? `Lo que tienes menos ${money(patrimonio.debts)} en deudas · ${filterNote}`
          : `Todo lo que tienes hoy · ${filterNote}`,
        "",
        true
      ),
      metric("Ingresos del año", money(totals.income), `Lo que entró en ${state.viewYear}`),
      brokerActive && !patrimonio.savings
        ? metric("Invertido este año", money(totals.invest), `Lo que pusiste en tus inversiones en ${state.viewYear}`)
        : metric("Compras con tarjeta", money(totals.egresos), `Lo que compraste con tarjeta en ${state.viewYear}`),
      brokerActive && !patrimonio.savings
        ? metric("Inversiones", money(patrimonio.investments), "Lo que valen hoy")
        : metric(
          "Ahorros e inversiones",
          money(patrimonio.savings + patrimonio.investments),
          carry.priorFlow > 0
            ? "Incluye lo que traes de años anteriores"
            : [`Ahorros ${money(patrimonio.savings)}`, `Inversiones ${money(patrimonio.investments)}`]
        ),
      metric(
        "Te quedó libre",
        money(totals.balance),
        totals.income > 0 ? `Salió el ${Norte.formatPct(spentShare)} de lo que entró` : "Aún no hay ingresos este año",
        totals.balance >= 0 ? "positive" : "negative"
      )
    );

    const hasFlow = yearHasFlow(totals);
    syncFlowCharts(hasFlow);
    if (hasFlow) {
      const months = MONTHS.map((name, index) => {
        const entry = getMonth(state.viewYear, monthKey(index), false);
        return monthTotals(monthViewEntry(entry || emptyMonth()));
      });
      NorteCharts.columns(document.getElementById("year-chart"), {
        labels: MONTHS,
        shortLabels: MONTHS.map((name) => name.slice(0, 3)),
        series: [
          { name: "Ingresos", color: "#3fd49a", stack: "entra", values: months.map((t) => t.income) },
          { name: "Compras con tarjeta", color: "#f07d6e", stack: "sale", values: months.map((t) => t.expense) },
          { name: "A deudas", color: DEBT_COLOR, stack: "sale", values: months.map((t) => t.debtPay) },
          { name: "Transferencias y retiros", color: "#7fb3c8", stack: "sale", values: months.map((t) => t.outflow) },
          { name: "A ahorros", color: "#6c9eff", stack: "sale", values: months.map((t) => t.aportes) },
          { name: "A inversiones", color: "#a68cf7", stack: "sale", values: months.map((t) => t.invest) }
        ].filter((serie) => !["Compras con tarjeta", "A deudas", "Transferencias y retiros"].includes(serie.name) || serie.values.some((value) => value > 0)),
        lines: [{ name: "Te quedó", color: "#f3b65b", values: months.map((t) => t.balance) }],
        format: money,
        formatAxis: (value) => Norte.formatCompact(value, CURRENCY),
        tipTitle: (i) => `${MONTHS[i]} ${state.viewYear}`,
        tipRows: (i) => {
          const t = months[i];
          const rows = [
            { name: "Ingresos", color: "#3fd49a", value: money(t.income) },
            { name: "Compras con tarjeta", color: "#f07d6e", value: money(t.expense) }
          ];
          if (t.debtPay > 0) rows.push({ name: "A deudas", color: DEBT_COLOR, value: money(t.debtPay) });
          if (t.outflow > 0) rows.push({ name: "Transferencias y retiros", color: "#7fb3c8", value: money(t.outflow) });
          if (t.cardPay > 0) rows.push({ name: "Pagos de tarjeta", color: "#8a94a3", value: money(t.cardPay) });
          rows.push(
            { name: "A ahorros", color: "#6c9eff", value: money(t.aportes) },
            { name: "A inversiones", color: "#a68cf7", value: money(t.invest) }
          );
          if (t.debtNew > 0) rows.push({ name: "Te prestaron", color: "#8a94a3", value: money(t.debtNew) });
          if (t.retiros > 0) rows.push({ name: "Sacaste de ahorros", color: "#8a94a3", value: money(t.retiros) });
          if (t.transferOut) rows.push({ name: "Enviado a mis otros bancos", color: "#8a94a3", value: money(t.transferOut) });
          if (t.transferInvest) rows.push({ name: "Transferencias a inversión", color: "#c59bf0", value: money(t.transferInvest) });
          rows.push({ name: "Te quedó", color: "#f3b65b", value: money(t.balance), total: true });
          return rows;
        },
        title: "Ingresos y salidas de cada mes"
      });
      NorteCharts.breakdown(document.getElementById("year-donut"), yearOutflowSlices(state.viewYear), {
        format: money,
        totalLabel: "Salió en total",
        empty: "Aún no hay egresos ni aportes este año."
      });
    }

    renderDebts();
    renderCards();
    renderSavings();
    renderInvestments();
    renderMonthGrid();
    renderPatrimonio();
    renderInvoice();
    setTab(state.tab);
  }

  function layoutToggleLabel(mode) {
    return mode === "compact" ? "Vista completa" : "Vista compacta";
  }

  function syncLayoutToggles() {
    const cardsBtn = document.getElementById("toggle-cards-layout");
    const debtsBtn = document.getElementById("toggle-debts-layout");
    const savingsBtn = document.getElementById("toggle-savings-layout");
    if (cardsBtn) cardsBtn.textContent = layoutToggleLabel(state.cardsLayout);
    if (debtsBtn) debtsBtn.textContent = layoutToggleLabel(state.debtsLayout);
    if (savingsBtn) savingsBtn.textContent = layoutToggleLabel(state.savingsLayout);
  }

  // Resumen: casillas para elegir qué ver (Deudas, Tarjetas de crédito, Ahorros, Inversiones)
  const OVERVIEW_SECTIONS = [
    { id: "debts", label: "Deudas", one: "deuda", many: "deudas", none: "Sin deudas" },
    { id: "cards", label: "Tarjetas de crédito", one: "tarjeta", many: "tarjetas", none: "Sin tarjetas" },
    { id: "savings", label: "Ahorros", one: "ahorro", many: "ahorros", none: "Sin ahorros" },
    { id: "invest", label: "Inversiones", one: "inversión", many: "inversiones", none: "Sin inversiones" }
  ];

  function overviewStats() {
    const mine = (list) => list.filter((item) => matchesBank(item.bankId));
    const debts = mine(state.debts);
    const cards = mine(state.cards);
    const savings = mine(state.savings);
    const invest = mine(state.investments);
    return {
      debts: { count: debts.length, amount: debts.reduce((sum, item) => sum + debtBalance(item), 0) },
      cards: { count: cards.length, amount: cards.reduce((sum, item) => sum + cardBalance(item), 0) },
      savings: { count: savings.length, amount: savings.reduce((sum, item) => sum + potTotal("saving", item.id), 0) },
      invest: { count: invest.length, amount: invest.reduce((sum, item) => sum + investmentWealthCop(item), 0) }
    };
  }

  function renderOverviewPicker(focusActive) {
    const picker = document.getElementById("overview-picker");
    if (!picker) return;
    const stats = overviewStats();
    // Un broker solo muestra inversiones; lo demás aparece solo si ya tenía datos
    const broker = activeIsBroker();
    const visible = OVERVIEW_SECTIONS.filter((section) => !broker || section.id === "invest" || stats[section.id].count > 0);
    // Nada se abre solo: una casilla muestra su detalle al tocarla y se cierra al tocarla otra vez
    const current = visible.find((section) => section.id === overviewSection) || null;
    picker.replaceChildren();
    visible.forEach((section) => {
      const stat = stats[section.id];
      const selected = section === current;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `egreso-tile${selected ? " is-active" : ""}${stat.count ? " has-rows" : ""}`;
      button.setAttribute("aria-expanded", String(selected));
      button.setAttribute("aria-controls", `overview-panel-${section.id}`);
      button.dataset.overview = section.id;
      button.append(
        Object.assign(document.createElement("span"), { className: "egreso-name", textContent: section.label }),
        Object.assign(document.createElement("strong"), { className: "egreso-amount", textContent: money(stat.amount) }),
        Object.assign(document.createElement("span"), {
          className: "egreso-count",
          textContent: stat.count ? `${stat.count} ${stat.count === 1 ? section.one : section.many}` : section.none
        })
      );
      button.addEventListener("click", () => {
        overviewSection = selected ? null : section.id;
        renderOverviewPicker(false);
        const tile = picker.querySelector(`[data-overview="${section.id}"]`);
        if (tile) tile.focus();
      });
      picker.appendChild(button);
    });
    OVERVIEW_SECTIONS.forEach((section) => {
      const panel = document.getElementById(`overview-panel-${section.id}`);
      if (panel) panel.hidden = section !== current;
    });
    const card = picker.closest(".overview-card");
    if (card) card.classList.toggle("has-open", Boolean(current));
    if (focusActive) {
      const tile = picker.querySelector(".egreso-tile.is-active");
      if (tile) tile.focus();
    }
  }

  function reorderControls(list, visible, item, rerender) {
    const pos = visible.findIndex((row) => row.id === item.id);
    const box = document.createElement("div");
    box.className = "bank-order";
    const up = document.createElement("button");
    up.type = "button";
    up.className = "btn btn-sm btn-icon";
    up.textContent = "↑";
    up.setAttribute("aria-label", "Subir");
    up.disabled = pos <= 0;
    up.addEventListener("click", (event) => {
      event.stopPropagation();
      swapVisible(list, visible, item, -1);
      rerender();
    });
    const down = document.createElement("button");
    down.type = "button";
    down.className = "btn btn-sm btn-icon";
    down.textContent = "↓";
    down.setAttribute("aria-label", "Bajar");
    down.disabled = pos < 0 || pos >= visible.length - 1;
    down.addEventListener("click", (event) => {
      event.stopPropagation();
      swapVisible(list, visible, item, 1);
      rerender();
    });
    box.append(up, down);
    return box;
  }

  function paintDebtsTotal(list) {
    renderOverviewPicker();
    const box = document.getElementById("debts-total");
    if (!box) return;
    if (!list.length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    const total = list.reduce((sum, debt) => sum + debtBalance(debt), 0);
    box.hidden = false;
    box.className = "list-total section-total";
    box.replaceChildren(
      Object.assign(document.createElement("span"), { className: "muted", textContent: "Total que debes" }),
      Object.assign(document.createElement("strong"), { textContent: money(total) })
    );
  }

  function removeDebt(debt) {
    const index = state.debts.findIndex((item) => item.id === debt.id);
    if (index >= 0) state.debts.splice(index, 1);
    Object.values(state.years).forEach((year) => {
      Object.values(year.months || {}).forEach((entry) => {
        entry.debts = (entry.debts || []).filter((row) => row.debtId !== debt.id);
      });
    });
    if (state.expandedDebtId === debt.id) state.expandedDebtId = null;
    render();
  }

  function debtStatus(progress) {
    if (progress.owed > 0 && progress.left === 0) return "Pagada";
    if (progress.paid > 0) return `Pagaste ${money(progress.paid)} · ${Norte.formatPct(progress.share)}`;
    return "Aún no anotas pagos";
  }

  function renderDebts() {
    const list = state.debts.filter((d) => matchesBank(d.bankId));
    const box = document.getElementById("debts-list");
    if (!box) return;
    box.replaceChildren();
    syncLayoutToggles();
    if (!list.length) {
      paintDebtsTotal([]);
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: state.debts.length
          ? "No hay deudas en este banco."
          : "Agrega un crédito o un préstamo con lo que debes hoy. Cada pago que anotes en el mes baja el saldo."
      }));
      return;
    }
    list.forEach((debt) => {
      if (state.debtsLayout === "compact" && state.expandedDebtId !== debt.id) {
        const progress = debtProgress(debt);
        const row = document.createElement("article");
        row.className = "compact-row";
        const main = document.createElement("div");
        main.className = "compact-main";
        main.append(
          Object.assign(document.createElement("strong"), { textContent: debt.name || "Sin nombre" }),
          Object.assign(document.createElement("span"), {
            className: "faint",
            textContent: `${bankName(debt.bankId)} · ${debtStatus(progress)}`
          })
        );
        const amount = document.createElement("strong");
        amount.className = "compact-money";
        amount.textContent = money(progress.left);
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-sm";
        edit.textContent = "Editar";
        edit.addEventListener("click", () => {
          state.expandedDebtId = debt.id;
          renderDebts();
        });
        row.append(
          main,
          amount,
          reorderControls(state.debts, list, debt, renderDebts),
          edit,
          removeButton(() => removeDebt(debt))
        );
        box.appendChild(row);
        return;
      }
      const card = document.createElement("article");
      card.className = "saving-card saving-card-rich debt-card";

      const left = document.createElement("strong");
      left.dataset.savingTotal = "1";
      const meta = document.createElement("div");
      meta.className = "saving-meta";
      const bar = document.createElement("div");
      bar.className = "progress";
      const fill = document.createElement("span");
      bar.appendChild(fill);
      const paint = () => {
        const progress = debtProgress(debt);
        left.textContent = money(progress.left);
        meta.textContent = debtStatus(progress);
        fill.style.width = `${progress.share}%`;
        paintDebtsTotal(list);
      };

      const orderLine = reorderControls(state.debts, list, debt, renderDebts);
      orderLine.className = "bank-order row-order";
      if (state.expandedDebtId === debt.id) {
        const close = document.createElement("button");
        close.type = "button";
        close.className = "btn btn-sm btn-ghost";
        close.textContent = "Cerrar";
        close.addEventListener("click", () => {
          state.expandedDebtId = null;
          renderDebts();
        });
        orderLine.appendChild(close);
      }
      orderLine.appendChild(removeButton(() => removeDebt(debt)));

      const done = document.createElement("div");
      done.className = "field";
      done.append(Object.assign(document.createElement("label"), { textContent: "Debes hoy" }), left, meta);

      card.append(
        orderLine,
        fieldWrap("Nombre", makeInput(debt.name, (input) => {
          debt.name = input.value;
        }, { type: "text", placeholder: "Tarjeta de crédito" })),
        fieldWrap("Banco", makeSelect(debt.bankId || "", bankOptions(true, "banco", debt.bankId), (value) => {
          debt.bankId = value;
          render();
        })),
        Object.assign(fieldWrap("Debías al empezar", moneyField(debt.initialAmount, (val) => {
          debt.initialAmount = Math.max(0, val);
          paint();
        })), { className: "field field-money" }),
        done,
        bar
      );
      paint();
      box.appendChild(card);
    });
    paintDebtsTotal(list);
  }

  function paintCardsTotal(list) {
    renderOverviewPicker();
    const box = document.getElementById("cards-total");
    if (!box) return;
    if (!list.length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    const total = list.reduce((sum, card) => sum + cardBalance(card), 0);
    box.hidden = false;
    box.className = "list-total section-total";
    box.replaceChildren(
      Object.assign(document.createElement("span"), { className: "muted", textContent: "Total que debes en tarjetas" }),
      Object.assign(document.createElement("strong"), { textContent: money(total) })
    );
  }

  function removeCard(card) {
    const index = state.cards.findIndex((item) => item.id === card.id);
    if (index >= 0) state.cards.splice(index, 1);
    Object.values(state.years).forEach((year) => {
      Object.values(year.months || {}).forEach((entry) => {
        entry.cardRows = (entry.cardRows || []).filter((row) => row.cardId !== card.id);
      });
    });
    if (state.expandedCardId === card.id) state.expandedCardId = null;
    render();
  }

  function cardStatus(card, progress) {
    const due = cardDue(card.id, now.getFullYear(), now.getMonth() + 1);
    const parts = [];
    if (card.limit > 0) parts.push(`Cupo libre ${money(Math.max(0, card.limit - progress.left))}`);
    if (due > 0) parts.push(`Este mes toca pagar ${money(due)}`);
    else if (progress.owed > 0 && progress.left === 0) parts.push("Al día");
    else if (progress.paid > 0) parts.push(`Pagaste ${money(progress.paid)}`);
    else parts.push("Aún no anotas movimientos");
    return parts.join(" · ");
  }

  function renderCards() {
    const list = state.cards.filter((c) => matchesBank(c.bankId));
    const box = document.getElementById("cards-list");
    if (!box) return;
    box.replaceChildren();
    syncLayoutToggles();
    if (!list.length) {
      paintCardsTotal([]);
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: state.cards.length
          ? "No hay tarjetas en este banco."
          : "Agrega tus tarjetas de crédito. Anota las compras (con sus cuotas) y los pagos de cada mes, y verás cuánto debes."
      }));
      return;
    }
    list.forEach((card) => {
      if (state.cardsLayout === "compact" && state.expandedCardId !== card.id) {
        const progress = cardProgress(card);
        const row = document.createElement("article");
        row.className = "compact-row";
        const main = document.createElement("div");
        main.className = "compact-main";
        main.append(
          Object.assign(document.createElement("strong"), { textContent: card.name || "Sin nombre" }),
          Object.assign(document.createElement("span"), {
            className: "faint",
            textContent: `${bankName(card.bankId)} · ${cardStatus(card, progress)}`
          })
        );
        const amount = document.createElement("strong");
        amount.className = "compact-money";
        amount.textContent = money(progress.left);
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-sm";
        edit.textContent = "Editar";
        edit.addEventListener("click", () => {
          state.expandedCardId = card.id;
          renderCards();
        });
        row.append(
          main,
          amount,
          reorderControls(state.cards, list, card, renderCards),
          edit,
          removeButton(() => removeCard(card))
        );
        box.appendChild(row);
        return;
      }
      const cardEl = document.createElement("article");
      cardEl.className = "saving-card saving-card-rich debt-card";
      const left = document.createElement("strong");
      const meta = document.createElement("div");
      meta.className = "saving-meta";
      const bar = document.createElement("div");
      bar.className = "progress";
      const fill = document.createElement("span");
      bar.appendChild(fill);
      const paint = () => {
        const progress = cardProgress(card);
        left.textContent = money(progress.left);
        meta.textContent = cardStatus(card, progress);
        fill.style.width = `${progress.share}%`;
        paintCardsTotal(list);
      };
      const orderLine = reorderControls(state.cards, list, card, renderCards);
      orderLine.className = "bank-order row-order";
      if (state.expandedCardId === card.id) {
        const close = document.createElement("button");
        close.type = "button";
        close.className = "btn btn-sm btn-ghost";
        close.textContent = "Cerrar";
        close.addEventListener("click", () => {
          state.expandedCardId = null;
          renderCards();
        });
        orderLine.appendChild(close);
      }
      orderLine.appendChild(removeButton(() => removeCard(card)));
      const done = document.createElement("div");
      done.className = "field";
      done.append(Object.assign(document.createElement("label"), { textContent: "Debes hoy" }), left, meta);
      cardEl.append(
        orderLine,
        fieldWrap("Nombre", makeInput(card.name, (input) => {
          card.name = input.value;
        }, { type: "text", placeholder: "Visa Gold" })),
        fieldWrap("Banco", makeSelect(card.bankId || "", bankOptions(true, "banco", card.bankId), (value) => {
          card.bankId = value;
          render();
        })),
        Object.assign(fieldWrap("Cupo", moneyField(card.limit, (val) => {
          card.limit = Math.max(0, val);
          paint();
        })), { className: "field field-money" }),
        Object.assign(fieldWrap("Debías al empezar", moneyField(card.initialAmount, (val) => {
          card.initialAmount = Math.max(0, val);
          paint();
        })), { className: "field field-money" }),
        done,
        bar
      );
      paint();
      box.appendChild(cardEl);
    });
    paintCardsTotal(list);
  }

  function paintSavingsTotal(list) {
    renderOverviewPicker();
    const box = document.getElementById("savings-total");
    if (!box) return;
    if (!list.length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    const total = list.reduce((sum, pot) => sum + potTotal("saving", pot.id), 0);
    box.hidden = false;
    box.className = "list-total section-total";
    box.replaceChildren(
      Object.assign(document.createElement("span"), { className: "muted", textContent: "Total ahorrado" }),
      Object.assign(document.createElement("strong"), { textContent: money(total) })
    );
  }

  function renderSavings() {
    const list = state.savings.filter((s) => matchesBank(s.bankId));
    const box = document.getElementById("savings-list");
    box.replaceChildren();
    syncLayoutToggles();
    if (!list.length) {
      paintSavingsTotal([]);
      const p = document.createElement("p");
      p.className = "empty-note";
      p.textContent = state.savings.length
        ? "No hay ahorros en este banco."
        : "Crea un ahorro, por ejemplo un fondo de emergencia. Escribe lo que ya tienes y anota aportes o retiros en cada mes.";
      box.appendChild(p);
      return;
    }
    list.forEach((pot) => {
      const index = state.savings.findIndex((item) => item.id === pot.id);
      if (state.savingsLayout === "compact" && state.expandedSavingId !== pot.id) {
        const row = document.createElement("article");
        row.className = "compact-row";
        const main = document.createElement("div");
        main.className = "compact-main";
        main.append(
          Object.assign(document.createElement("strong"), { textContent: pot.name || "Sin nombre" }),
          Object.assign(document.createElement("span"), { className: "faint", textContent: bankName(pot.bankId) })
        );
        const amount = document.createElement("strong");
        amount.className = "compact-money";
        amount.textContent = money(potTotal("saving", pot.id));
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn btn-sm";
        edit.textContent = "Editar";
        edit.addEventListener("click", () => {
          state.expandedSavingId = pot.id;
          renderSavings();
        });
        row.append(
          main,
          amount,
          reorderControls(state.savings, list, pot, renderSavings),
          edit,
          removeButton(() => {
            state.savings.splice(index, 1);
            Object.values(state.years).forEach((year) => {
              Object.values(year.months || {}).forEach((entry) => {
                entry.contributions = (entry.contributions || []).filter((item) => item.savingId !== pot.id);
              });
            });
            render();
          })
        );
        box.appendChild(row);
        return;
      }
      const card = document.createElement("article");
      card.className = "saving-card saving-card-rich";

      const paintTotals = () => {
        const total = potTotal("saving", pot.id);
        const carryFlow = potFlowBeforeYear("saving", pot.id, state.viewYear);
        const strong = card.querySelector("[data-saving-total]");
        const meta = card.querySelector("[data-saving-meta]");
        const fill = card.querySelector(".progress span");
        if (strong) strong.textContent = money(total);
        if (meta) {
          meta.textContent = carryFlow > 0
            ? `Traes ${money(carryFlow)} de años anteriores`
            : (pot.target ? `${Norte.formatPct(Math.min((total / pot.target) * 100, 999))} de la meta` : "Sin meta");
        }
        if (fill) {
          fill.style.width = pot.target
            ? `${Math.min(100, (total / pot.target) * 100)}%`
            : (total > 0 ? "100%" : "0%");
        }
      };

      const nameField = document.createElement("div");
      nameField.className = "field";
      nameField.append(
        Object.assign(document.createElement("label"), { textContent: "Nombre" }),
        makeInput(pot.name, (input) => {
          pot.name = input.value;
          if (state.openMonth) renderContribs();
        }, { type: "text", placeholder: "Vehículos / Emergencia" })
      );

      const bankField = document.createElement("div");
      bankField.className = "field";
      bankField.append(
        Object.assign(document.createElement("label"), { textContent: "Banco" }),
        makeSelect(pot.bankId || "", bankOptions(true, "banco", pot.bankId), (value) => {
          pot.bankId = value;
          render();
        })
      );

      const initialField = document.createElement("div");
      initialField.className = "field field-money";
      initialField.append(
        Object.assign(document.createElement("label"), { textContent: "Saldo inicial" }),
        moneyField(pot.initialAmount, (val) => {
          pot.initialAmount = val;
          paintTotals();
        })
      );

      const targetField = document.createElement("div");
      targetField.className = "field field-money field-meta";
      targetField.append(
        Object.assign(document.createElement("label"), { textContent: "Meta" }),
        moneyField(pot.target, (val) => {
          pot.target = val;
          paintTotals();
        })
      );

      const done = document.createElement("div");
      done.className = "field";
      const strong = document.createElement("strong");
      strong.dataset.savingTotal = "1";
      const meta = document.createElement("div");
      meta.className = "saving-meta";
      meta.dataset.savingMeta = "1";
      done.append(
        Object.assign(document.createElement("label"), { textContent: "Llevas" }),
        strong,
        meta
      );

      const bar = document.createElement("div");
      bar.className = "progress";
      bar.appendChild(document.createElement("span"));

      const orderLine = reorderControls(state.savings, list, pot, renderSavings);
      orderLine.className = "bank-order row-order";
      if (state.expandedSavingId === pot.id) {
        const close = document.createElement("button");
        close.type = "button";
        close.className = "btn btn-sm btn-ghost";
        close.textContent = "Cerrar";
        close.addEventListener("click", () => {
          state.expandedSavingId = null;
          renderSavings();
        });
        orderLine.appendChild(close);
      }
      orderLine.appendChild(removeButton(() => {
        state.savings.splice(index, 1);
        Object.values(state.years).forEach((year) => {
          Object.values(year.months || {}).forEach((entry) => {
            entry.contributions = (entry.contributions || []).filter((row) => row.savingId !== pot.id);
          });
        });
        render();
      }));
      card.append(orderLine, nameField, bankField, initialField, targetField, done, bar);
      paintTotals();
      box.appendChild(card);
    });
    paintSavingsTotal(list);
  }

  function renderInvestments() {
    const list = state.investments.filter((s) => matchesBank(s.bankId));
    const box = document.getElementById("invest-list");
    const picker = document.getElementById("invest-picker");
    box.replaceChildren();
    if (picker) picker.replaceChildren();
    if (!list.length) {
      if (picker) picker.hidden = true;
      const p = document.createElement("p");
      p.className = "empty-note";
      p.textContent = state.investments.length
        ? "No hay inversiones en este banco."
        : "Agrega un CDT, una cuenta de alta rentabilidad, acciones o cualquier otra inversión con lo que ya tienes invertido.";
      box.appendChild(p);
      renderInvestPortfolio([]);
      renderOverviewPicker();
      return;
    }
    // Cada inversión tiene su casilla (tipo, nombre y lo que vale hoy); la elegida muestra su resumen
    const selected = list.find((item) => item.id === overviewInvestId) || list[0];
    overviewInvestId = selected.id;
    if (picker) {
      picker.hidden = false;
      list.forEach((item) => {
        const isOpen = item === selected;
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = `holding-tile${isOpen ? " is-active" : ""}`;
        tile.setAttribute("role", "tab");
        tile.setAttribute("aria-selected", String(isOpen));
        tile.append(
          Object.assign(document.createElement("span"), { className: "holding-kind", textContent: investTypeLabel(item.type) }),
          Object.assign(document.createElement("strong"), { className: "holding-name", textContent: item.name || "Sin nombre" }),
          Object.assign(document.createElement("span"), {
            className: "holding-gain",
            textContent: `${money(investmentWealthCop(item))} · ${bankName(item.bankId)}`
          })
        );
        tile.addEventListener("click", () => {
          overviewInvestId = item.id;
          renderInvestments();
          const active = picker.querySelector(".holding-tile.is-active");
          if (active) active.focus();
        });
        picker.appendChild(tile);
      });
    }
    [selected].forEach((pot) => {
      const index = state.investments.findIndex((item) => item.id === pot.id);
      const card = document.createElement("article");
      card.className = "invest-card";
      const total = potTotal("investment", pot.id);
      const snapshot = investmentSnapshot(pot);
      const fmt = (value) => moneyInv(value, pot);
      const cdtNet = pot.type === "cdt" ? cdtNetInterest(pot) : null;
      const outside = pot.type === "cdt"
        ? {
          invested: snapshot.invested,
          available: snapshot.available,
          returns: cdtNet,
          returnsHint: "Al terminar el plazo"
        }
        : {
          invested: snapshot.invested,
          available: snapshot.available,
          returns: snapshot.returns,
          returnsHint: pot.type === "alta_rentabilidad"
            ? (state.viewYear < now.getFullYear() ? `Año ${state.viewYear}` : "Hasta este mes")
            : ""
        };
      const totalLabel = pot.type === "bolsa"
        ? `${fmt(snapshot.available)} · ${money(toCop(snapshot.available))} COP`
        : money(snapshot.available);

      const top = document.createElement("div");
      top.className = "invest-card-top";
      const title = document.createElement("div");
      const h3 = document.createElement("h3");
      h3.textContent = pot.name || "Sin nombre";
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = investTypeLabel(pot.type);
      const sub = document.createElement("p");
      sub.className = "faint";
      sub.textContent = `${bankName(pot.bankId)} · ${isPositionType(pot.type) ? `vale hoy ${totalLabel}` : `invertido ${money(total)}`}`;
      title.append(h3, badge, sub);

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn btn-sm";
      openBtn.textContent = "Abrir";
      openBtn.addEventListener("click", () => openInvest(pot.id));

      top.append(title, reorderControls(state.investments, list, pot, renderInvestments), openBtn);

      const mini = document.createElement("div");
      mini.className = "invest-mini";
      [
        ["Invertido", fmt(outside.invested), ""],
        ["Vale hoy", fmt(outside.available), ""],
        [isPositionType(pot.type) ? "Rendimiento" : "Ganancia", fmt(outside.returns), outside.returnsHint]
      ].forEach(([label, value, hint]) => {
        const cell = document.createElement("div");
        const k = document.createElement("span");
        k.className = "muted";
        k.textContent = label;
        const strong = document.createElement("strong");
        strong.textContent = value;
        cell.append(k, strong);
        if (hint) {
          const note = document.createElement("p");
          note.className = "invest-mini-hint";
          note.textContent = hint;
          cell.appendChild(note);
        }
        mini.appendChild(cell);
      });

      card.append(top, mini, removeButton(() => {
        state.investments.splice(index, 1);
        Object.values(state.years).forEach((year) => {
          Object.values(year.months || {}).forEach((entry) => {
            entry.investments = (entry.investments || []).filter((row) => row.investmentId !== pot.id);
          });
        });
        if (state.openInvestId === pot.id) state.openInvestId = null;
        render();
      }));
      box.appendChild(card);
    });
    renderInvestPortfolio(list);
    renderOverviewPicker();
  }

  function holdingDisplayName(holding) {
    const kind = (BOLSA_KINDS.find((item) => item.id === holding.kind) || BOLSA_KINDS[0]).label;
    return (holding.name || "").trim() || kind;
  }

  const collapsedPortfolioBanks = new Set();

  function renderInvestPortfolio(list) {
    const box = document.getElementById("invest-portfolio");
    if (!box) return;
    box.replaceChildren();
    if (state.bankFilter !== "all" || !list.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.className = "portfolio-block";

    const palette = NorteCharts.palette;
    const tableRows = [];
    const groups = new Map();

    const addGroup = (key, label, bank, value) => {
      if (!groups.has(key)) groups.set(key, { label, value: 0, banks: [] });
      const group = groups.get(key);
      group.value += value;
      const found = group.banks.find((item) => item.label === bank);
      if (found) found.value += value;
      else group.banks.push({ label: bank, value });
    };

    list.forEach((pot) => {
      if (pot.type === "bolsa") {
        (pot.holdings || []).forEach((holding) => {
          const name = holdingDisplayName(holding);
          const cop = toCop(Number(holding.available) || 0);
          addGroup(`bolsa:${name.toLowerCase()}`, name, bankName(pot.bankId), cop);
          tableRows.push({
            product: pot.name || "Bolsa",
            detail: name,
            bank: bankName(pot.bankId),
            bankId: pot.bankId || "",
            invested: `${moneyInv(holdingInvested(holding), pot)} · ${money(toCop(holdingInvested(holding)))}`,
            available: `${moneyInv(Number(holding.available) || 0, pot)} · ${money(cop)}`,
            investedCop: toCop(holdingInvested(holding)),
            availableCop: cop
          });
        });
        return;
      }
      if (pot.type === "manual") {
        (pot.holdings || []).forEach((holding) => {
          const name = holdingDisplayName(holding);
          const value = Number(holding.available) || 0;
          addGroup(`manual:${pot.id}:${holding.id}`, `${name} · ${bankName(pot.bankId)}`, bankName(pot.bankId), value);
          tableRows.push({
            product: pot.name || "Inversión manual",
            detail: name,
            bank: bankName(pot.bankId),
            bankId: pot.bankId || "",
            invested: money(holdingInvested(holding)),
            available: money(value),
            investedCop: holdingInvested(holding),
            availableCop: value
          });
        });
        return;
      }
      const value = investmentWealthCop(pot);
      const investedCop = pot.type === "cdt" ? (Number(pot.initialAmount) || 0) : (investmentSnapshot(pot).invested || 0);
      addGroup(`pot:${pot.id}`, `${pot.name || "Producto"} · ${bankName(pot.bankId)}`, bankName(pot.bankId), value);
      tableRows.push({
        product: pot.name || "Producto",
        detail: investTypeLabel(pot.type),
        bank: bankName(pot.bankId),
        bankId: pot.bankId || "",
        invested: money(investedCop),
        available: money(value),
        investedCop,
        availableCop: value
      });
    });

    const head = document.createElement("div");
    head.className = "list-head portfolio-head";
    const titleWrap = document.createElement("div");
    titleWrap.append(
      Object.assign(document.createElement("h2"), { textContent: "Todo lo invertido" }),
      Object.assign(document.createElement("p"), {
        className: "faint",
        textContent: "Cómo se reparte todo lo que tienes invertido, en pesos."
      })
    );
    head.appendChild(titleWrap);
    box.appendChild(head);

    const layout = document.createElement("div");
    layout.className = "portfolio-layout";
    const chartBox = document.createElement("div");
    chartBox.className = "chart portfolio-chart";
    layout.appendChild(chartBox);
    box.appendChild(layout);

    const slices = [...groups.values()].map((group, index) => ({
      label: group.label,
      color: palette[index % palette.length],
      value: Math.max(0, group.value),
      note: group.banks.length > 1
        ? group.banks.map((bank) => `${bank.label} ${money(bank.value)}`).join(" · ")
        : ""
    }));
    NorteCharts.breakdown(chartBox, slices, {
      format: money,
      totalLabel: "Vale hoy",
      empty: "Cuando tus inversiones tengan valor, verás aquí cómo se reparten."
    });

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap portfolio-table";
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    ["Detalle", "Banco", "Invertido", "Vale hoy"].forEach((text, idx) => {
      const th = document.createElement("th");
      th.textContent = text;
      if (idx < 2) th.style.textAlign = "left";
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    const tbody = document.createElement("tbody");
    const appendCells = (tr, values, leftCount) => {
      values.forEach((text, idx) => {
        const td = document.createElement("td");
        td.textContent = text;
        if (idx < leftCount) td.style.textAlign = "left";
        tr.appendChild(td);
      });
    };
    if (!tableRows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.textContent = "Todavía no hay posiciones para listar.";
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      const byBank = new Map();
      tableRows.forEach((row) => {
        const key = row.bankId || "";
        if (!byBank.has(key)) byBank.set(key, []);
        byBank.get(key).push(row);
      });
      const keys = [...byBank.keys()];
      let totalInvested = 0;
      let totalAvailable = 0;
      keys.forEach((bankId) => {
        const rows = byBank.get(bankId);
        const invested = rows.reduce((sum, row) => sum + (Number(row.investedCop) || 0), 0);
        const available = rows.reduce((sum, row) => sum + (Number(row.availableCop) || 0), 0);
        totalInvested += invested;
        totalAvailable += available;
        const open = !collapsedPortfolioBanks.has(bankId);
        const fold = document.createElement("tr");
        fold.className = "bank-fold";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "bank-fold-btn";
        toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
        toggle.setAttribute("aria-label", `${open ? "Compactar" : "Expandir"} ${bankName(bankId)}`);
        toggle.addEventListener("click", () => {
          if (collapsedPortfolioBanks.has(bankId)) collapsedPortfolioBanks.delete(bankId);
          else collapsedPortfolioBanks.add(bankId);
          renderInvestPortfolio(list);
        });
        const detailCell = document.createElement("td");
        detailCell.style.textAlign = "left";
        detailCell.append(
          toggle,
          document.createTextNode(` ${rows.length} posición${rows.length === 1 ? "" : "es"}`)
        );
        const bankCell = document.createElement("td");
        bankCell.style.textAlign = "left";
        bankCell.textContent = bankName(bankId);
        fold.append(detailCell, bankCell);
        [money(invested), money(available)].forEach((text) => {
          const td = document.createElement("td");
          td.textContent = text;
          fold.appendChild(td);
        });
        tbody.appendChild(fold);
        rows.forEach((row) => {
          const tr = document.createElement("tr");
          tr.className = "portfolio-detail";
          if (!open) tr.hidden = true;
          appendCells(tr, [row.detail, row.bank, row.invested, row.available], 2);
          tbody.appendChild(tr);
        });
      });
      const total = document.createElement("tr");
      total.className = "portfolio-total";
      const totalLabel = document.createElement("td");
      totalLabel.colSpan = 2;
      totalLabel.style.textAlign = "left";
      totalLabel.textContent = "Total en pesos";
      total.appendChild(totalLabel);
      [money(totalInvested), money(totalAvailable)].forEach((text) => {
        const td = document.createElement("td");
        td.textContent = text;
        total.appendChild(td);
      });
      tbody.appendChild(total);
    }
    table.append(thead, tbody);
    tableWrap.appendChild(table);
    layout.appendChild(tableWrap);
  }

  function investmentSnapshot(pot) {
    if (isPositionType(pot.type)) {
      return bolsaTotals(pot);
    }
    const rows = buildInvestSchedule(pot);
    const cap = snapshotCapIndex();
    const visible = rows.filter((row) => ymIndex(row.year, row.month) <= cap);
    const last = visible.at(-1) || {
      invested: Number(pot.initialAmount) || 0,
      commission: 0,
      available: Number(pot.initialAmount) || 0,
      returns: 0,
      periodReturn: 0
    };
    if (pot.type === "alta_rentabilidad") {
      return {
        invested: last.invested,
        commission: last.commission || 0,
        available: last.available,
        returns: visible.reduce((sum, row) => sum + (Number(row.periodReturn) || 0), 0)
      };
    }
    return last;
  }

  function snapshotCapIndex() {
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    if (state.viewYear < currentYear) return ymIndex(state.viewYear, 12);
    if (state.viewYear > currentYear) return ymIndex(state.viewYear, "01") - 1;
    return ymIndex(currentYear, monthKey(currentMonth - 1));
  }

  function bolsaTotals(pot) {
    const holdings = pot.holdings || [];
    return holdings.reduce((acc, h) => {
      acc.invested += holdingInvested(h);
      acc.available += Number(h.available) || 0;
      acc.commission += holdingCommission(h);
      acc.returns += holdingReturns(h, pot);
      return acc;
    }, { invested: 0, available: 0, commission: 0, returns: 0 });
  }

  function ymIndex(year, month) {
    return Number(year) * 12 + (Number(month) - 1);
  }

  function dayOptions() {
    return Array.from({ length: 31 }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1)
    }));
  }

  function cdtOpenDate(pot) {
    const year = Number(pot.openYear) || now.getFullYear();
    const month = Math.max(1, Math.min(12, Number(pot.openMonth) || 1)) - 1;
    const day = Math.max(1, Math.min(31, Number(pot.openDay) || 1));
    return new Date(year, month, day);
  }

  function cdtMaturityDate(pot) {
    const open = cdtOpenDate(pot);
    const days = Math.max(1, Number(pot.termDays) || 180);
    const mature = new Date(open);
    mature.setDate(mature.getDate() + days);
    return mature;
  }

  function cdtGrossInterest(pot) {
    const capital = Number(pot.initialAmount) || 0;
    const rate = (Number(pot.interestRatePct) || 0) / 100;
    const days = Math.max(1, Number(pot.termDays) || 180);
    return capital * rate * (days / 365);
  }

  function cdtImpliedRate(pot) {
    return Number(pot.interestRatePct) || 0;
  }

  function cdtNetInterest(pot) {
    const gross = cdtGrossInterest(pot);
    return gross * (1 - ((Number(pot.taxPct) || 0) / 100));
  }

  function yieldPctForMonth(pot, year, month) {
    const hist = (pot.yieldChanges || [])
      .slice()
      .sort((a, b) => ymIndex(a.year, a.month) - ymIndex(b.year, b.month));
    if (!hist.length) return Number(pot.annualYieldPct) || 0;
    let rate = Number(hist[0].annualYieldPct) || 0;
    const target = ymIndex(year, month);
    hist.forEach((change) => {
      if (ymIndex(change.year, change.month) <= target) {
        rate = Number(change.annualYieldPct) || 0;
      }
    });
    return rate;
  }

  function setAnnualYieldPct(pot, val) {
    const next = Number.isFinite(val) ? val : 0;
    const prev = Number(pot.annualYieldPct) || 0;
    if (!Array.isArray(pot.yieldChanges)) pot.yieldChanges = [];
    if (!pot.yieldChanges.length) {
      pot.yieldChanges.push(normalizeYieldChange({
        year: pot.openYear,
        month: pot.openMonth,
        annualYieldPct: prev
      }));
    }
    const y = now.getFullYear();
    const m = monthKey(now.getMonth());
    const existing = pot.yieldChanges.find((row) => Number(row.year) === y && row.month === m);
    if (existing) existing.annualYieldPct = next;
    else pot.yieldChanges.push(normalizeYieldChange({ year: y, month: m, annualYieldPct: next }));
    pot.annualYieldPct = next;
  }

  function monthsBetweenInclusive(start, end) {
    const rows = [];
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor <= last) {
      rows.push({
        year: cursor.getFullYear(),
        month: monthKey(cursor.getMonth()),
        label: `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return rows.length ? rows : [{
      year: start.getFullYear(),
      month: monthKey(start.getMonth()),
      label: `${MONTHS[start.getMonth()]} ${start.getFullYear()}`
    }];
  }

  function buildInvestSchedule(pot) {
    const start = ymIndex(pot.openYear, pot.openMonth);
    const endYear = Math.max(state.viewYear, pot.openYear, now.getFullYear());
    const end = ymIndex(endYear, 12);
    const monthsCount = Math.max(1, end - start + 1);
    const rows = [];

    if (pot.type === "cdt") {
      const capital = Number(pot.initialAmount) || 0;
      const grossInterest = cdtGrossInterest(pot);
      pot.interestGross = grossInterest;
      const tax = grossInterest * ((Number(pot.taxPct) || 0) / 100);
      const netInterest = grossInterest - tax;
      const open = cdtOpenDate(pot);
      const mature = cdtMaturityDate(pot);
      const periods = monthsBetweenInclusive(open, mature);
      const payout = pot.interestPayout === "mensual" ? "mensual" : "final";
      const n = periods.length;

      periods.forEach((period, i) => {
        const isLast = i === n - 1;
        let gross = 0;
        let net = 0;
        if (payout === "mensual") {
          gross = grossInterest / n;
          net = netInterest / n;
        } else if (isLast) {
          gross = grossInterest;
          net = netInterest;
        }
        const accruedGross = payout === "mensual" ? grossInterest * ((i + 1) / n) : (isLast ? grossInterest : 0);
        const accruedNet = payout === "mensual" ? netInterest * ((i + 1) / n) : (isLast ? netInterest : 0);
        rows.push({
          year: period.year,
          month: period.month,
          label: period.label + (i === 0 ? ` · día ${pot.openDay}` : "") + (isLast ? " · vencimiento" : ""),
          invested: capital,
          commission: 0,
          availableGross: capital + accruedGross,
          available: capital + accruedNet,
          returnsGross: accruedGross,
          returns: accruedNet,
          tax: accruedGross - accruedNet,
          periodGross: gross,
          periodNet: net,
          note: payout === "mensual" ? "Interés del mes" : (isLast ? "Pago al vencimiento" : "Sin pago este mes")
        });
      });
      return rows;
    }

    if (pot.type === "alta_rentabilidad") {
      let balance = Number(pot.initialAmount) || 0;
      let contributed = balance;
      let cumulativeReturns = 0;
      for (let i = 0; i < monthsCount; i += 1) {
        const absolute = start + i;
        const year = Math.floor(absolute / 12);
        const month = (absolute % 12) + 1;
        const key = monthKey(month - 1);
        const entry = getMonth(year, key, false);
        const add = (entry && (entry.investments || [])
          .filter((row) => row.investmentId === pot.id)
          .reduce((sum, row) => sum + (Number(row.amount) || 0), 0)) || 0;
        const transferAdd = (entry && (entry.transfers || [])
          .filter((row) => row.investmentId === pot.id)
          .reduce((sum, row) => sum + (Number(row.amount) || 0), 0)) || 0;
        const interest = compoundedInterest(
          balance,
          yieldPctForMonth(pot, year, key),
          year,
          month,
          pot.compounding
        );
        balance += interest + add + transferAdd;
        contributed += add + transferAdd;
        cumulativeReturns += interest;
        rows.push({
          year,
          month: key,
          label: `${MONTHS[month - 1]} ${year}`,
          invested: contributed,
          commission: 0,
          available: balance,
          returns: interest,
          periodReturn: interest,
          cumulativeReturns,
          note: `Rendimiento mes ${moneyInv(interest, pot)}${add || transferAdd ? ` · aporte ${moneyInv(add + transferAdd, pot)}` : ""} · ${Norte.formatPct(yieldPctForMonth(pot, year, key), 2)} · ${pot.compounding === "diario" ? "diario" : "mensual"}`
        });
      }
      return rows;
    }

    (pot.holdings || []).forEach((h) => {
      const kindLabel = (BOLSA_KINDS.find((k) => k.id === h.kind) || BOLSA_KINDS[0]).label;
      rows.push({
        year: pot.openYear,
        month: pot.openMonth,
        label: `${kindLabel}${h.name ? ` · ${h.name}` : ""}`,
        invested: holdingInvested(h),
        commission: holdingCommission(h),
        available: Number(h.available) || 0,
        returns: holdingReturns(h, pot),
        note: (h.movements || []).length
          ? `${(h.movements || []).length} aporte(s)`
          : "Sin aportes extra"
      });
    });
    return rows;
  }

  function paintPositionCharts(pot, last) {
    const colors = NorteCharts.palette;
    const kindLabel = (h) => (BOLSA_KINDS.find((k) => k.id === h.kind) || BOLSA_KINDS[0]).label;
    const dist = (pot.holdings || []).map((h, i) => ({
      label: h.name || kindLabel(h),
      color: colors[i % colors.length],
      value: Math.max(0, Number(h.available) || 0)
    }));
    NorteCharts.breakdown(document.getElementById("invest-donut"), dist, {
      format: (v) => moneyInv(v, pot),
      totalLabel: "Vale hoy",
      totalValue: moneyInv(last.available, pot),
      empty: "Cuando tus posiciones tengan valor, verás aquí cómo se reparten."
    });
    const bars = (pot.holdings || []).map((h) => ({
      label: h.name || kindLabel(h),
      value: holdingReturns(h, pot),
      color: "#3fd49a"
    }));
    NorteCharts.diverging(document.getElementById("invest-bars"), bars, {
      format: (v) => moneyInv(v, pot),
      empty: "Agrega posiciones para ver cuánto gana o pierde cada una."
    });
  }

  function updateInvestSide(pot) {
    const schedule = buildInvestSchedule(pot);
    const last = investmentSnapshot(pot);
    const positioned = isPositionType(pot.type);

    const charts = document.getElementById("invest-charts");
    const barsPanel = document.getElementById("invest-bars-panel");
    if (charts) charts.hidden = !positioned;
    if (barsPanel) barsPanel.hidden = !positioned || !(pot.holdings || []).length;

    const signClass = (value) => (value > 0 ? "positive" : value < 0 ? "negative" : "");
    const yieldShare = (returns, invested) => (invested > 0 ? Norte.formatPct((returns / invested) * 100, 2) : "—");
    if (pot.type === "cdt") {
      const capital = Number(pot.initialAmount) || 0;
      const gross = cdtGrossInterest(pot);
      const tax = gross * ((Number(pot.taxPct) || 0) / 100);
      const net = gross - tax;
      const rate = Number(pot.interestRatePct) || 0;
      pot.interestGross = gross;
      document.getElementById("invest-metrics").replaceChildren(
        metric("Recibirás en total", moneyInv(capital + net, pot), pot.interestPayout === "mensual" ? "Los intereses te llegan cada mes" : "Al terminar el plazo", "", true),
        metric("Lo que invertiste", moneyInv(capital, pot), `${Number(pot.termDays) || 0} días · desde el día ${pot.openDay}`),
        metric("Intereses que ganas", moneyInv(net, pot), "Después de la retención", "positive"),
        metric("Intereses antes de impuestos", moneyInv(gross, pot), `Tasa ${Norte.formatPct(rate, 2)} efectiva anual`),
        metric("Retención", moneyInv(tax, pot), `${Norte.formatPct(pot.taxPct)} de los intereses`)
      );
    } else if (pot.type === "bolsa") {
      const rateNote = usdRate() ? `Con el dólar a ${moneyDec(usdRate())}` : "Escribe el valor del dólar arriba para verlo en pesos";
      // En pesos, igual que en Rendimiento; sin valor del dólar se deja claro que está en dólares
      const inPesos = (value) => (usdRate() ? `${money(toCop(value))} en pesos` : "En dólares");
      document.getElementById("invest-metrics").replaceChildren(
        metric("Vale hoy en pesos", money(toCop(last.available)), rateNote, "", true),
        metric("Lo que invertiste", moneyInv(last.invested, pot), inPesos(last.invested)),
        metric("Vale hoy", moneyInv(last.available, pot), inPesos(last.available)),
        metric("Comisiones", moneyInv(last.commission, pot), inPesos(last.commission)),
        metric(
          "Rendimiento",
          moneyInv(last.returns, pot),
          usdRate() ? `${money(toCop(last.returns))} en pesos · ${yieldShare(last.returns, last.invested)}` : `Rentabilidad ${yieldShare(last.returns, last.invested)}`,
          signClass(last.returns)
        )
      );
      paintPositionCharts(pot, last);
    } else if (pot.type === "manual") {
      document.getElementById("invest-metrics").replaceChildren(
        metric("Vale hoy", moneyInv(last.available, pot), "Lo que valen todas tus posiciones", "", true),
        metric("Lo que invertiste", moneyInv(last.invested, pot), "Incluye tus aportes"),
        metric("Comisiones", moneyInv(last.commission, pot), "Lo que pagaste al comprar"),
        metric("Rendimiento", moneyInv(last.returns, pot), "Incluye dividendos", signClass(last.returns)),
        metric("Rentabilidad", yieldShare(last.returns, last.invested), "Rendimiento sobre lo invertido", signClass(last.returns))
      );
      paintPositionCharts(pot, last);
    } else {
      const capMonth = state.viewYear < now.getFullYear() ? `Hasta diciembre de ${state.viewYear}` : "Hasta este mes";
      document.getElementById("invest-metrics").replaceChildren(
        metric("Vale hoy", moneyInv(last.available, pot), capMonth, "", true),
        metric("Lo que has puesto", moneyInv(last.invested, pot), "Saldo inicial y aportes"),
        metric("Intereses ganados", moneyInv(last.returns, pot), "Desde que la abriste", "positive"),
        metric("Tasa actual", Norte.formatPct(pot.annualYieldPct, 2), "Efectiva anual"),
        metric("Pago de intereses", pot.compounding === "diario" ? "Diario" : "Mensual", pot.compounding === "diario" ? "Rinde todos los días" : "Rinde una vez al mes")
      );
    }

    const head = document.getElementById("invest-table-head");
    const body = document.getElementById("invest-table-body");
    head.replaceChildren();
    body.replaceChildren();
    const hr = document.createElement("tr");
    const cols = pot.type === "cdt"
      ? ["Mes", "Invertido", "Interés bruto", "Retención", "Interés neto", "Total neto"]
      : isPositionType(pot.type)
        ? ["Posición", "Invertido", "Comisión", "Vale hoy", "Rendimiento"]
        : ["Mes", "Invertido", "Intereses del mes", "Saldo"];
    cols.forEach((text) => {
      const th = document.createElement("th");
      th.textContent = text;
      hr.appendChild(th);
    });
    head.appendChild(hr);

    if (!schedule.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = cols.length;
      td.style.textAlign = "left";
      td.textContent = isPositionType(pot.type)
        ? "Agrega un ETF, una acción o una cripto para ver el detalle."
        : "Aún no hay meses para mostrar.";
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }

    schedule.forEach((row) => {
      const tr = document.createElement("tr");
      const cells = pot.type === "cdt"
        ? [row.label, moneyInv(row.invested, pot), moneyInv(row.returnsGross || 0, pot), moneyInv(row.tax || 0, pot), moneyInv(row.returns || 0, pot), moneyInv(row.available || 0, pot)]
        : isPositionType(pot.type)
          ? [row.label, moneyInv(row.invested, pot), moneyInv(row.commission, pot), moneyInv(row.available, pot), moneyInv(row.returns, pot)]
          : [row.label, moneyInv(row.invested, pot), moneyInv(row.returns, pot), moneyInv(row.available, pot)];
      cells.forEach((text, idx) => {
        const td = document.createElement("td");
        td.textContent = text;
        if (idx === 0) td.style.textAlign = "left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  function fieldWrap(labelText, control) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.textContent = labelText;
    field.append(label, control);
    return field;
  }

  function gmfToggle(row, caption = "Con 4x1000") {
    const label = document.createElement("label");
    label.className = "check gmf-check";
    label.title = "Márcalo si a este movimiento le cobran el 4x1000.";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = Boolean(row.gmf);
    input.addEventListener("change", () => {
      row.gmf = input.checked;
      renderMonthTotals();
    });
    label.append(input);
    if (caption) label.append(document.createTextNode(caption));
    return label;
  }

  function rowEnd(row, remove) {
    const end = document.createElement("div");
    end.className = "row-end";
    if (GMF_ENABLED) end.append(gmfToggle(row));
    end.append(remove);
    return end;
  }

  function moneyField(value, onChange) {
    return makeInput(value === 0 || value ? value : "", (input) => {
      const raw = input.value;
      const parsed = Number.parseFloat(raw);
      onChange(Number.isFinite(parsed) ? parsed : 0, input);
    }, { type: "number", min: "0", step: "0.01", placeholder: "0", inputmode: "decimal" });
  }

  function withPlaceholder(input, text) {
    input.placeholder = text;
    input.setAttribute("aria-label", text);
    return input;
  }

  function pctField(value, onChange) {
    return makeInput(value === 0 || value ? value : "", (input) => {
      const parsed = Number.parseFloat(input.value);
      onChange(Number.isFinite(parsed) ? parsed : 0, input);
    }, { type: "number", min: "0", step: "0.01", placeholder: "0", inputmode: "decimal" });
  }

  // Posición abierta en cada producto (solo para la pantalla, no se guarda en el archivo)
  const openHolding = new Map();

  function holdingKindLabel(holding) {
    return (BOLSA_KINDS.find((k) => k.id === holding.kind) || BOLSA_KINDS[0]).label;
  }

  function paintGain(node, value, pot) {
    node.textContent = moneyInv(value, pot);
    node.classList.toggle("positive", value > 0);
    node.classList.toggle("negative", value < 0);
  }

  // Dividendos de una posición: viven dentro de ella
  function buildHoldingDividends(pot, holding) {
    const box = document.createElement("div");
    box.className = "holding-moves holding-dividends";
    const head = document.createElement("div");
    head.className = "list-head";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn btn-sm btn-outline";
    addBtn.textContent = "Añadir dividendo";
    addBtn.addEventListener("click", () => {
      pot.dividends.push(normalizeDividend({
        holdingId: holding.id,
        year: state.viewYear,
        month: monthKey(now.getMonth()),
        amount: 0,
        reinvested: false
      }));
      renderInvestDetail();
    });
    head.append(Object.assign(document.createElement("h3"), { textContent: "Dividendos" }), addBtn);
    box.appendChild(head);
    const mine = pot.dividends.filter((div) => div.holdingId === holding.id);
    if (!mine.length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no has anotado dividendos de esta posición. Cada dividendo cuenta como rendimiento, no como aporte. Si lo reinvertiste, márcalo: ya está dentro de lo que vale hoy."
      }));
      return box;
    }
    mine.forEach((div) => {
      const row = document.createElement("div");
      row.className = "holding-dividend-row";
      const checkWrap = document.createElement("label");
      checkWrap.className = "check";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = Boolean(div.reinvested);
      check.addEventListener("change", () => {
        div.reinvested = check.checked;
        updateInvestSide(pot);
        renderInvestDetail();
      });
      checkWrap.append(check, document.createTextNode("Reinvertido"));
      row.append(
        makeSelect(String(div.year), allYearsList().map((y) => ({ value: String(y), label: String(y) })), (value) => {
          div.year = Number(value);
        }),
        makeSelect(div.month, monthOptions(), (value) => {
          div.month = value;
        }),
        withPlaceholder(moneyField(div.amount, (val) => {
          div.amount = val;
          updateInvestSide(pot);
        }), `Valor (${positionUnit(pot)})`),
        checkWrap,
        removeButton(() => {
          pot.dividends.splice(pot.dividends.indexOf(div), 1);
          renderInvestDetail();
        })
      );
      box.appendChild(row);
    });
    return box;
  }

  function renderBolsaHoldings(pot, container) {
    if (!Array.isArray(pot.dividends)) pot.dividends = [];
    // Un dividendo siempre pertenece a una posición que exista
    if (pot.holdings.length) {
      pot.dividends.forEach((div) => {
        if (!pot.holdings.some((h) => h.id === div.holdingId)) div.holdingId = pot.holdings[0].id;
      });
    }
    const section = document.createElement("section");
    section.className = "card card-pad holdings-panel";
    const usd = pot.type === "bolsa";
    const unit = positionUnit(pot);
    const head = document.createElement("div");
    head.className = "list-head";
    const titleWrap = document.createElement("div");
    titleWrap.append(
      Object.assign(document.createElement("h2"), { textContent: usd ? "Posiciones en bolsa" : "Posiciones" }),
      Object.assign(document.createElement("p"), {
        className: "faint",
        textContent: usd
          ? "Registra cada posición con lo que invertiste y lo que vale hoy. Cifras en dólares."
          : "Registra cada posición con lo que invertiste y lo que vale hoy. Cifras en pesos."
      })
    );
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn btn-sm btn-outline";
    addBtn.textContent = "Nueva posición";
    const addHolding = () => {
      const fresh = normalizeHolding({ kind: "etf", name: "" });
      pot.holdings.push(fresh);
      openHolding.set(pot.id, fresh.id);
      renderInvestDetail();
      const last = document.querySelector(".holding-card");
      if (last) {
        last.scrollIntoView({ block: "nearest" });
        const input = last.querySelector("input[type=text]");
        if (input) input.focus({ preventScroll: true });
      }
    };
    addBtn.addEventListener("click", addHolding);
    head.append(titleWrap, addBtn);
    section.appendChild(head);

    if (!pot.holdings.length) {
      const empty = document.createElement("p");
      empty.className = "empty-note";
      empty.textContent = "Agrega tu primera posición, por ejemplo un ETF o una acción.";
      section.appendChild(empty);
      container.appendChild(section);
      return;
    }

    // Cada posición tiene su casilla (tipo y nombre); al elegirla se ve todo lo suyo
    const selected = pot.holdings.find((h) => h.id === openHolding.get(pot.id)) || pot.holdings[0];
    openHolding.set(pot.id, selected.id);
    const picker = document.createElement("div");
    picker.className = "holding-picker";
    picker.setAttribute("role", "tablist");
    picker.setAttribute("aria-label", "Posiciones");
    const tiles = new Map();
    pot.holdings.forEach((item) => {
      const isOpen = item === selected;
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = `holding-tile${isOpen ? " is-active" : ""}`;
      tile.setAttribute("role", "tab");
      tile.setAttribute("aria-selected", String(isOpen));
      const nameEl = Object.assign(document.createElement("strong"), {
        className: "holding-name",
        textContent: item.name || "Sin nombre"
      });
      const gainEl = Object.assign(document.createElement("span"), { className: "holding-gain" });
      paintGain(gainEl, holdingReturns(item, pot), pot);
      tile.append(
        Object.assign(document.createElement("span"), { className: "holding-kind", textContent: holdingKindLabel(item) }),
        nameEl,
        gainEl
      );
      tile.addEventListener("click", () => {
        openHolding.set(pot.id, item.id);
        renderInvestDetail();
      });
      tiles.set(item.id, { name: nameEl, gain: gainEl });
      picker.appendChild(tile);
    });
    const addTile = document.createElement("button");
    addTile.type = "button";
    addTile.className = "holding-tile holding-tile-add";
    addTile.append(
      Object.assign(document.createElement("span"), { className: "holding-plus", textContent: "+" }),
      Object.assign(document.createElement("strong"), { textContent: "Nueva posición" })
    );
    addTile.addEventListener("click", addHolding);
    picker.appendChild(addTile);
    section.appendChild(picker);

    {
      const holding = selected;
      const hIndex = pot.holdings.indexOf(holding);
      const card = document.createElement("article");
      card.className = "holding-card";
      const refreshReturns = () => {
        const value = holdingReturns(holding, pot);
        const ret = card.querySelector("[data-holding-returns]");
        if (ret) ret.textContent = moneyInv(value, pot);
        const tile = tiles.get(holding.id);
        if (tile) paintGain(tile.gain, value, pot);
      };

      const grid = document.createElement("div");
      grid.className = "holding-grid";

      const kindField = document.createElement("div");
      kindField.className = "field";
      kindField.append(
        Object.assign(document.createElement("label"), { textContent: "Tipo" }),
        makeSelect(holding.kind, BOLSA_KINDS.map((k) => ({ value: k.id, label: k.label })), (value) => {
          holding.kind = value;
          renderInvestDetail();
        })
      );

      const nameField = document.createElement("div");
      nameField.className = "field";
      nameField.append(
        Object.assign(document.createElement("label"), {
          textContent: holding.kind === "etf" ? "Nombre del ETF" : holding.kind === "cripto" ? "Cripto" : "Acción"
        }),
        makeInput(holding.name, (input) => {
          holding.name = input.value;
          const tile = tiles.get(holding.id);
          if (tile) tile.name.textContent = holding.name || "Sin nombre";
          updateInvestSide(pot);
        }, { type: "text", placeholder: holding.kind === "etf" ? "VOO / QQQ…" : "Nombre" })
      );

      const investedField = document.createElement("div");
      investedField.className = "field field-money";
      investedField.append(
        Object.assign(document.createElement("label"), { textContent: `Lo que invertiste (${unit})` }),
        moneyField(holding.invested, (val) => {
          holding.invested = val;
          updateInvestSide(pot);
          refreshReturns();
        })
      );

      const availableField = document.createElement("div");
      availableField.className = "field field-money";
      availableField.append(
        Object.assign(document.createElement("label"), { textContent: `Vale hoy (${unit})` }),
        moneyField(holding.available, (val) => {
          holding.available = val;
          updateInvestSide(pot);
          refreshReturns();
        })
      );

      const commissionField = document.createElement("div");
      commissionField.className = "field field-money";
      commissionField.append(
        Object.assign(document.createElement("label"), { textContent: `Comisión al comprar (${unit})` }),
        moneyField(holding.commission, (val) => {
          holding.commission = val;
          updateInvestSide(pot);
          refreshReturns();
        })
      );

      const returnsField = document.createElement("div");
      returnsField.className = "field";
      const returnsValue = document.createElement("strong");
      returnsValue.dataset.holdingReturns = "1";
      returnsValue.textContent = moneyInv(holdingReturns(holding, pot), pot);
      const returnsHint = document.createElement("div");
      returnsHint.className = "saving-meta";
      returnsHint.textContent = "Lo que ha rendido, incluidos los dividendos";
      returnsField.append(
        Object.assign(document.createElement("label"), { textContent: "Rendimiento" }),
        returnsValue,
        returnsHint
      );

      grid.append(kindField, nameField, investedField, availableField, commissionField, returnsField);
      card.append(grid, removeButton(() => {
        pot.holdings.splice(hIndex, 1);
        pot.dividends = pot.dividends.filter((div) => div.holdingId !== holding.id);
        openHolding.delete(pot.id);
        renderInvestDetail();
      }));

      const moves = document.createElement("div");
      moves.className = "holding-moves";
      const movesHead = document.createElement("div");
      movesHead.className = "list-head";
      movesHead.append(
        Object.assign(document.createElement("h3"), { textContent: "Aportes" }),
        (() => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn btn-sm btn-outline";
          btn.textContent = "Añadir aporte";
          btn.addEventListener("click", () => {
            holding.movements.push({
              id: uid(),
              year: state.viewYear,
              month: monthKey(now.getMonth()),
              amount: 0,
              commission: 0,
              concept: ""
            });
            renderInvestDetail();
          });
          return btn;
        })()
      );
      moves.appendChild(movesHead);

      if (!holding.movements.length) {
        const hint = document.createElement("p");
        hint.className = "empty-note";
        hint.textContent = "Anota solo los meses en los que pusiste más dinero.";
        moves.appendChild(hint);
      } else {
        const legend = document.createElement("div");
        legend.className = "move-legend";
        ["Año", "Mes", "Aporte", "Comisión", ""].forEach((text) => {
          const span = document.createElement("span");
          span.textContent = text;
          legend.appendChild(span);
        });
        moves.appendChild(legend);

        holding.movements.forEach((mov, mIndex) => {
          const row = document.createElement("div");
          row.className = "holding-move-row";
          row.append(
            makeSelect(String(mov.year), allYearsList().map((y) => ({ value: String(y), label: String(y) })), (value) => {
              mov.year = Number(value);
              updateInvestSide(pot);
            }),
            makeSelect(mov.month, monthOptions(), (value) => {
              mov.month = value;
              updateInvestSide(pot);
            }),
            withPlaceholder(moneyField(mov.amount, (val) => {
              mov.amount = val;
              updateInvestSide(pot);
              refreshReturns();
            }), "Aporte"),
            withPlaceholder(moneyField(mov.commission, (val) => {
              mov.commission = val;
              updateInvestSide(pot);
              refreshReturns();
            }), "Comisión"),
            removeButton(() => {
              holding.movements.splice(mIndex, 1);
              renderInvestDetail();
            })
          );
          moves.appendChild(row);
        });
      }
      card.appendChild(moves);
      card.appendChild(buildHoldingDividends(pot, holding));
      section.appendChild(card);
    }
    container.appendChild(section);
  }

  function cdtPreviewText(pot) {
    const gross = cdtGrossInterest(pot);
    const tax = gross * ((Number(pot.taxPct) || 0) / 100);
    const mature = cdtMaturityDate(pot);
    const date = `${mature.getDate()} de ${MONTHS[mature.getMonth()].toLowerCase()} de ${mature.getFullYear()}`;
    return `Vence el ${date}. Ganarás ${moneyInv(gross - tax, pot)} de intereses después de la retención.`;
  }

  function renderInvestDetail() {
    const pot = state.investments.find((item) => item.id === state.openInvestId);
    if (!pot) {
      closeInvest();
      return;
    }
    if (!Array.isArray(pot.holdings)) pot.holdings = [];

    document.getElementById("invest-title").textContent = pot.name || "Producto";
    document.getElementById("invest-lede").textContent =
      pot.type === "cdt"
        ? "Un CDT con tasa fija. Mira cuánto recibirás al terminar y cómo crecen los intereses mes a mes."
        : pot.type === "alta_rentabilidad"
          ? "Una cuenta que paga intereses. Si el banco cambia la tasa, actualízala: lo que ya ganaste se mantiene."
          : pot.type === "manual"
            ? "Tus posiciones, aportes y dividendos, todo en pesos."
            : "Tus posiciones en bolsa, en dólares. Con el valor del dólar de arriba lo vemos también en pesos.";

    document.getElementById("invest-table-hint").textContent =
      pot.type === "cdt"
        ? "Cómo se acumulan los intereses durante el plazo."
        : isPositionType(pot.type)
          ? "Cada posición con lo que invertiste, lo que vale y lo que ganas."
          : "Lo que tenías, los intereses y el saldo de cada mes.";

    const form = document.getElementById("invest-form");
    form.replaceChildren();

    const card = document.createElement("section");
    card.className = "card card-pad stack-fields";

    const addField = (label, control, extraClass) => {
      const field = document.createElement("div");
      field.className = extraClass ? `field ${extraClass}` : "field";
      field.append(Object.assign(document.createElement("label"), { textContent: label }), control);
      card.appendChild(field);
    };

    addField("Nombre", makeInput(pot.name, (input) => {
      pot.name = input.value;
      document.getElementById("invest-title").textContent = pot.name || "Producto";
    }, { type: "text", placeholder: "Ej. CDT Bancolombia" }));

    addField("Tipo", makeSelect(pot.type, INVEST_TYPES.map((t) => ({ value: t.id, label: t.label })), (value) => {
      pot.type = value;
      renderInvestDetail();
    }));

    addField("Banco o plataforma", makeSelect(pot.bankId || "", bankOptions(true), (value) => {
      pot.bankId = value;
    }));

    addField("Mes de apertura", makeSelect(pot.openMonth, monthOptions(), (value) => {
      pot.openMonth = value;
      updateInvestSide(pot);
    }));

    if (pot.type === "cdt") {
      addField("Día de apertura", makeSelect(String(pot.openDay || 1), dayOptions(), (value) => {
        pot.openDay = Number(value) || 1;
        updateInvestSide(pot);
      }));
    }

    addField("Año de apertura", makeInput(pot.openYear || "", (input) => {
      pot.openYear = Number.parseInt(input.value, 10) || now.getFullYear();
      updateInvestSide(pot);
    }, { type: "number", step: "1" }));

    if (!isPositionType(pot.type)) {
      addField("Lo que ya tienes invertido", moneyField(pot.initialAmount, (val) => {
        pot.initialAmount = val;
        if (pot.type === "cdt") pot.interestGross = cdtGrossInterest(pot);
        updateInvestSide(pot);
      }), "field-money");
    }

    if (pot.type === "cdt") {
      addField("Tasa de interés anual (%)", pctField(pot.interestRatePct, (val) => {
        pot.interestRatePct = val;
        pot.interestGross = cdtGrossInterest(pot);
        updateInvestSide(pot);
      }));
      addField("Retención (%)", pctField(pot.taxPct, (val) => {
        pot.taxPct = Number.isFinite(val) ? val : DEFAULT_TAX_PCT;
        updateInvestSide(pot);
      }));
      addField("Plazo (días)", makeInput(pot.termDays || "", (input) => {
        pot.termDays = Math.max(1, Number.parseInt(input.value, 10) || 180);
        pot.interestGross = cdtGrossInterest(pot);
        updateInvestSide(pot);
      }, { type: "number", min: "1", step: "1" }));
      addField("Pago de intereses", makeSelect(pot.interestPayout || "final", [
        { value: "final", label: "Al final del plazo" },
        { value: "mensual", label: "Cada mes" }
      ], (value) => {
        pot.interestPayout = value;
        updateInvestSide(pot);
      }));

      const preview = document.createElement("p");
      preview.className = "saving-meta";
      preview.id = "cdt-preview";
      preview.textContent = cdtPreviewText(pot);
      card.appendChild(preview);
    }

    if (pot.type === "alta_rentabilidad") {
      addField("Tasa anual (%)", pctField(pot.annualYieldPct, (val) => {
        setAnnualYieldPct(pot, val);
        updateInvestSide(pot);
      }));
      addField("Pago de intereses", makeSelect(pot.compounding || "mensual", [
        { value: "mensual", label: "Mensuales" },
        { value: "diario", label: "Diarios" }
      ], (value) => {
        pot.compounding = value;
        renderInvestDetail();
      }));
      const compoundHint = document.createElement("p");
      compoundHint.className = "saving-meta";
      compoundHint.textContent = pot.compounding === "diario"
        ? "Diarios: el banco paga intereses todos los días."
        : "Mensuales: el banco paga intereses una vez al mes.";
      card.appendChild(compoundHint);
      const hint = document.createElement("p");
      hint.className = "saving-meta";
      hint.textContent = "Si el banco cambia la tasa, actualízala aquí: lo ya ganado se mantiene. Los aportes se anotan en cada mes.";
      card.appendChild(hint);
      if ((pot.yieldChanges || []).length) {
        const hist = document.createElement("div");
        hist.className = "yield-history";
        pot.yieldChanges
          .slice()
          .sort((a, b) => ymIndex(a.year, a.month) - ymIndex(b.year, b.month))
          .forEach((change) => {
            const row = document.createElement("div");
            row.className = "yield-history-row";
            row.append(
              Object.assign(document.createElement("span"), {
                textContent: `Desde ${MONTHS[Number(change.month) - 1] || "?"} ${change.year}`
              }),
              Object.assign(document.createElement("strong"), {
                textContent: Norte.formatPct(change.annualYieldPct, 2)
              })
            );
            hist.appendChild(row);
          });
        card.appendChild(hist);
      }
    }

    form.appendChild(card);

    if (isPositionType(pot.type)) {
      renderBolsaHoldings(pot, form);
    }

    updateInvestSide(pot);

    if (pot.type === "cdt") {
      const preview = document.getElementById("cdt-preview");
      if (preview) {
        const syncPreview = () => {
          preview.textContent = cdtPreviewText(pot);
        };
        card.querySelectorAll("input, select, .pick").forEach((input) => {
          input.addEventListener("input", syncPreview);
          input.addEventListener("change", syncPreview);
        });
      }
    }
  }

  function renderOtherAssets(box) {
    if (!includeLooseAssets(false)) return;
    const section = document.createElement("section");
    section.className = "patrimonio-linked";
    section.append(
      Object.assign(document.createElement("h3"), { textContent: "Otro patrimonio" }),
      Object.assign(document.createElement("p"), {
        className: "faint",
        textContent: "Vehículos, inmuebles u otros bienes. Se ven con el filtro Todos o Sin banco."
      })
    );
    if (!state.assets.length) {
      section.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no tienes otros bienes. Usa «Otro patrimonio» para agregar, por ejemplo, un vehículo."
      }));
    }
    state.assets.forEach((asset, index) => {
      const card = document.createElement("article");
      card.className = "asset-card";
      const nameField = document.createElement("div");
      nameField.className = "field";
      nameField.append(
        Object.assign(document.createElement("label"), { textContent: "Nombre" }),
        makeInput(asset.name, (input) => { asset.name = input.value; }, { type: "text", placeholder: "Vehículo" })
      );
      const kindField = document.createElement("div");
      kindField.className = "field";
      kindField.append(
        Object.assign(document.createElement("label"), { textContent: "Tipo" }),
        makeSelect(asset.kind, ASSET_KINDS.map((item) => ({ value: item.id, label: item.label })), (value) => {
          asset.kind = value;
        })
      );
      const valueField = document.createElement("div");
      valueField.className = "field field-money";
      valueField.append(
        Object.assign(document.createElement("label"), { textContent: "Valor" }),
        moneyField(asset.value, (val) => {
          asset.value = val;
          renderPatrimonioMetrics(document.getElementById("patrimonio-metrics"));
        })
      );
      const notesField = document.createElement("div");
      notesField.className = "field";
      notesField.append(
        Object.assign(document.createElement("label"), { textContent: "Nota" }),
        makeInput(asset.notes, (input) => { asset.notes = input.value; }, { type: "text", placeholder: "Modelo, año…" })
      );
      card.append(nameField, kindField, valueField, notesField, removeButton(() => {
        state.assets.splice(index, 1);
        render();
      }));
      section.appendChild(card);
    });
    box.appendChild(section);
  }

  function renderPatrimonioMetrics(metricsBox) {
    const p = patrimonioBreakdown(state.viewYear);
    const heroSub = [p.debts > 0 ? "Lo que tienes menos lo que debes" : "Todo lo que tienes hoy"];
    if (p.assets) heroSub.push(`incluye ${money(p.assets)} en otros bienes`);
    // En un broker solo se ve lo invertido; cuentas, ahorros o deudas aparecen solo si ya tenía datos
    const broker = activeIsBroker();
    const cards = [
      metric("Patrimonio total", money(p.total), heroSub.join(" · "), "", true),
      !broker || p.accounts ? metric("En cuentas", money(p.accounts), "Dinero disponible en cuentas") : null,
      !broker || p.savings ? metric("Ahorros", money(p.savings), "Lo que llevas ahorrado") : null,
      metric("Inversiones", money(p.investments), broker ? "Lo que vale hoy en este broker" : "Valor actual"),
      !broker || p.debts ? metric("Deudas", money(p.debts), "Lo que te falta pagar", p.debts > 0 ? "negative" : "") : null
    ];
    metricsBox.replaceChildren(...cards.filter(Boolean));
  }

  function renderPatrimonio() {
    const box = document.getElementById("accounts-list");
    const metricsBox = document.getElementById("patrimonio-metrics");
    renderPatrimonioMetrics(metricsBox);

    box.replaceChildren();

    const linked = document.createElement("section");
    linked.className = "patrimonio-linked";
    const linkedTitle = document.createElement("h3");
    const brokerView = activeIsBroker();
    linkedTitle.textContent = "Ahorros, inversiones y deudas";
    linked.appendChild(linkedTitle);
    const linkedGrid = document.createElement("div");
    linkedGrid.className = "patrimonio-linked-grid";

    const savingsPart = document.createElement("div");
    savingsPart.className = "linked-block";
    const sHead = document.createElement("p");
    sHead.className = "faint";
    sHead.textContent = "Ahorros";
    savingsPart.appendChild(sHead);
    const savingsList = state.savings.filter((s) => matchesBank(s.bankId));
    if (!savingsList.length) {
      savingsPart.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Sin ahorros todavía."
      }));
    } else {
      savingsList.forEach((s) => {
        const row = document.createElement("div");
        row.className = "linked-row";
        row.append(
          Object.assign(document.createElement("span"), { textContent: s.name || "Ahorro" }),
          Object.assign(document.createElement("strong"), { textContent: money(potTotal("saving", s.id)) })
        );
        savingsPart.appendChild(row);
      });
    }

    const investPart = document.createElement("div");
    investPart.className = "linked-block";
    const iHead = document.createElement("p");
    iHead.className = "faint";
    iHead.textContent = "Inversiones";
    investPart.appendChild(iHead);
    const investList = state.investments.filter((s) => matchesBank(s.bankId));
    if (!investList.length) {
      investPart.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Sin inversiones todavía."
      }));
    } else {
      investList.forEach((inv) => {
        const row = document.createElement("div");
        row.className = "linked-row";
        row.append(
          Object.assign(document.createElement("span"), {
            textContent: `${inv.name || "Producto"} · ${investTypeLabel(inv.type)}`
          }),
          Object.assign(document.createElement("strong"), {
            textContent: money(investmentWealthCop(inv))
          })
        );
        investPart.appendChild(row);
      });
    }

    const debtPart = document.createElement("div");
    debtPart.className = "linked-block";
    debtPart.appendChild(Object.assign(document.createElement("p"), { className: "faint", textContent: "Deudas" }));
    const debtList = [
      ...state.debts.filter((d) => matchesBank(d.bankId)).map((d) => ({
        name: d.name || "Deuda",
        value: debtBalance(d, state.viewYear)
      })),
      ...state.cards.filter((c) => matchesBank(c.bankId)).map((c) => ({
        name: `${c.name || "Tarjeta"} (tarjeta)`,
        value: cardBalance(c, state.viewYear)
      }))
    ];
    if (!debtList.length) {
      debtPart.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Sin deudas registradas."
      }));
    } else {
      debtList.forEach((debt) => {
        const row = document.createElement("div");
        row.className = "linked-row";
        row.append(
          Object.assign(document.createElement("span"), { textContent: debt.name }),
          Object.assign(document.createElement("strong"), {
            className: "negative",
            textContent: money(-debt.value)
          })
        );
        debtPart.appendChild(row);
      });
    }

    // Un broker solo muestra inversiones; ahorros y deudas aparecen solo si ya tenía datos
    const parts = [];
    if (!brokerView || savingsList.length) parts.push(savingsPart);
    parts.push(investPart);
    if (!brokerView || debtList.length) parts.push(debtPart);
    if (brokerView && parts.length === 1) linkedTitle.textContent = "Inversiones";
    linkedGrid.classList.toggle("is-single", parts.length === 1);
    linkedGrid.append(...parts);
    linked.appendChild(linkedGrid);
    const note = document.createElement("p");
    note.className = "saving-meta";
    note.textContent = brokerView && parts.length === 1
      ? "Lo que tienes invertido en este broker suma a tu patrimonio."
      : "Ahorros e inversiones suman a tu patrimonio; las deudas lo restan. Si un ahorro ya está incluido en el saldo de una cuenta, no lo anotes dos veces.";
    linked.appendChild(note);
    box.appendChild(linked);

    const allFiltered = state.accounts.filter((acc) => matchesBank(acc.bankId));
    // Las cuentas son de los bancos; un broker solo las muestra si ya tenía alguna
    const showAccounts = !brokerView || allFiltered.length > 0;
    const addAccountBtn = document.getElementById("add-account");
    if (addAccountBtn) addAccountBtn.hidden = !showAccounts;
    const patTitle = document.getElementById("patrimonio-title");
    const patSub = document.getElementById("patrimonio-sub");
    if (patTitle) patTitle.textContent = showAccounts ? "Tus cuentas y bienes" : "Tu patrimonio en este broker";
    if (patSub) {
      patSub.textContent = showAccounts
        ? "Registra lo que ya tenías al empezar. Ese saldo no se suma como ingreso del mes."
        : "Aquí ves lo que tienes invertido. Las inversiones se registran en Resumen.";
    }

    const assetBtn = document.getElementById("add-asset");
    if (assetBtn) assetBtn.hidden = !(state.bankFilter === "none" || state.bankFilter === "all");
    renderOtherAssets(box);

    if (!showAccounts) return;

    const accountsHead = document.createElement("div");
    accountsHead.className = "list-head accounts-subhead";
    accountsHead.append(
      Object.assign(document.createElement("h3"), { textContent: "Cuentas bancarias" }),
      Object.assign(document.createElement("p"), {
        className: "faint",
        textContent: "Lo que tenías en cada cuenta al empezar. No se suma como ingreso."
      })
    );
    box.appendChild(accountsHead);

    if (!allFiltered.length) {
      const p = document.createElement("p");
      p.className = "empty-note";
      p.textContent = "Agrega tus cuentas con el saldo que tenían al empezar. Ese saldo no se suma como ingreso.";
      box.appendChild(p);
      return;
    }

    allFiltered.forEach((acc) => {
      const index = state.accounts.findIndex((item) => item.id === acc.id);
      const card = document.createElement("article");
      card.className = "account-card";

      const nameField = document.createElement("div");
      nameField.className = "field";
      nameField.append(
        Object.assign(document.createElement("label"), { textContent: "Nombre de la cuenta" }),
        makeInput(acc.name, (input) => { acc.name = input.value; }, { type: "text", placeholder: "Ahorros nómina" })
      );

      const bankField = document.createElement("div");
      bankField.className = "field";
      bankField.append(
        Object.assign(document.createElement("label"), { textContent: "Banco" }),
        makeSelect(acc.bankId || "", bankOptions(true, "banco", acc.bankId), (value) => {
          acc.bankId = value;
          renderPatrimonio();
          syncSideContext();
        })
      );

      const typeField = document.createElement("div");
      typeField.className = "field";
      typeField.append(
        Object.assign(document.createElement("label"), { textContent: "Tipo" }),
        makeSelect(acc.type, ACCOUNT_TYPES.map((t) => ({ value: t.id, label: t.label })), (value) => {
          acc.type = value;
        })
      );

      const balField = document.createElement("div");
      balField.className = "field field-money";
      balField.append(
        Object.assign(document.createElement("label"), { textContent: "Saldo al empezar" }),
        moneyField(acc.openingBalance, (val) => {
          acc.openingBalance = val;
          renderPatrimonioMetrics(metricsBox);
        })
      );

      const monthField = document.createElement("div");
      monthField.className = "field";
      monthField.append(
        Object.assign(document.createElement("label"), { textContent: "Desde el mes" }),
        makeSelect(acc.openingMonth, monthOptions(), (value) => {
          acc.openingMonth = value;
        })
      );

      const yearField = document.createElement("div");
      yearField.className = "field";
      yearField.append(
        Object.assign(document.createElement("label"), { textContent: "Del año" }),
        makeInput(acc.openingYear || "", (input) => {
          acc.openingYear = Number.parseInt(input.value, 10) || now.getFullYear();
        }, { type: "number", step: "1" })
      );

      const noteLine = document.createElement("p");
      noteLine.className = "saving-meta account-note";
      noteLine.textContent = `Saldo a ${(MONTHS[Number(acc.openingMonth) - 1] || "").toLowerCase()} de ${acc.openingYear}`;

      const remove = removeButton(() => {
        state.accounts.splice(index, 1);
        render();
      });
      remove.classList.add("account-remove");

      card.append(nameField, bankField, typeField, balField, monthField, yearField, noteLine, remove);
      box.appendChild(card);
    });
  }

  function renderMonthGrid() {
    const grid = document.getElementById("month-grid");
    grid.replaceChildren();

    if (monthRequiresBank()) {
      const notice = document.createElement("div");
      notice.className = "bank-required-note";
      const title = document.createElement("h3");
      title.textContent = "Elige un banco para anotar";
      const text = document.createElement("p");
      text.textContent = "Cada mes se anota por banco. El total de todos tus bancos lo ves en Resumen y en Factura.";
      const options = document.createElement("div");
      options.className = "chip-row";
      bankChipFilters().filter((option) => option.id !== "all").forEach((option) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = option.label;
        chip.addEventListener("click", () => {
          state.bankFilter = option.id;
          render();
        });
        options.appendChild(chip);
      });
      const add = document.createElement("button");
      add.type = "button";
      add.className = "chip chip-add";
      add.textContent = "+ Agregar banco";
      add.addEventListener("click", () => addBankEntry("banco"));
      options.appendChild(add);
      notice.append(title, text, options);
      grid.appendChild(notice);
      return;
    }

    const today = { year: now.getFullYear(), month: now.getMonth() };
    MONTHS.forEach((name, index) => {
      const key = monthKey(index);
      const entry = getMonth(state.viewYear, key, false);
      const sliced = monthViewEntry(entry || emptyMonth());
      const t = monthTotals(sliced);
      const filled = monthHasData(sliced);
      const isNow = state.viewYear === today.year && index === today.month;
      const card = document.createElement("article");
      card.className = `month-card${filled ? "" : " is-empty"}${isNow ? " is-now" : ""}`;
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Abrir ${name} de ${state.viewYear}`);

      const head = document.createElement("div");
      head.className = "month-card-head";
      const title = document.createElement("h3");
      title.textContent = name;
      head.appendChild(title);
      if (isNow) head.appendChild(Object.assign(document.createElement("span"), { className: "month-now", textContent: "Este mes" }));

      const body = document.createElement("div");
      body.className = "month-card-body";
      if (filled) {
        const out = t.cashOut + t.transferOut + t.transferInvest;
        const lines = [
          ["Ingresos", money(t.income), ""],
          ["Egresos", money(out), ""],
          ["Te quedó", money(t.balance), t.balance >= 0 ? "positive" : "negative"]
        ];
        lines.forEach(([label, value, cls]) => {
          const line = document.createElement("div");
          line.className = "month-line";
          const strong = document.createElement("strong");
          strong.textContent = value;
          if (cls) strong.className = cls;
          line.append(Object.assign(document.createElement("span"), { textContent: label }), strong);
          body.appendChild(line);
        });
        const top = Math.max(t.income, out, 1);
        const meter = document.createElement("div");
        meter.className = "month-meter";
        meter.setAttribute("aria-hidden", "true");
        [["is-in", t.income], ["is-out", out]].forEach(([cls, value]) => {
          const bar = document.createElement("span");
          bar.className = cls;
          bar.style.width = `${Math.max(value > 0 ? 3 : 0, (value / top) * 100)}%`;
          meter.appendChild(bar);
        });
        body.appendChild(meter);
      } else {
        body.appendChild(Object.assign(document.createElement("p"), {
          className: "month-empty",
          textContent: "Sin movimientos. Toca para anotar."
        }));
      }

      const foot = document.createElement("div");
      foot.className = "month-card-foot";
      foot.appendChild(Object.assign(document.createElement("span"), { className: "month-open", textContent: "Abrir mes →" }));
      if (filled) {
        const factura = document.createElement("button");
        factura.type = "button";
        factura.className = "btn btn-sm btn-ghost month-invoice-btn";
        factura.textContent = "Factura";
        factura.addEventListener("click", (event) => {
          event.stopPropagation();
          openMonthInvoice(state.viewYear, key);
        });
        factura.addEventListener("keydown", (event) => event.stopPropagation());
        foot.appendChild(factura);
      }

      card.append(head, body, foot);
      card.addEventListener("click", () => openMonth(state.viewYear, key));
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openMonth(state.viewYear, key);
        }
      });
      grid.appendChild(card);
    });
  }

  function withBankLabel(name, bankId) {
    return `${name || "Sin nombre"} · ${bankName(bankId)}`;
  }

  function debtInvoiceRow(row, withBank) {
    const debt = state.debts.find((d) => d.id === row.debtId);
    const verb = row.kind === "prestamo" ? "Préstamo" : "Pago";
    const name = `${verb} ${(debt && debt.name) || "Deuda"}${row.concept ? ` · ${row.concept}` : ""}`;
    return {
      name: withBank ? withBankLabel(name, row.bankId || (debt && debt.bankId)) : `${name}${gmfTag(row)}`,
      amount: row.amount
    };
  }

  function addInvoiceRows(box, title, rows) {
    if (!rows.length) return;
    const h = document.createElement("div");
    h.className = "invoice-row invoice-group";
    h.textContent = title;
    box.appendChild(h);
    rows.filter((row) => Number(row.amount) !== 0).forEach((row) => {
      const line = document.createElement("div");
      line.className = "invoice-row indent";
      const left = document.createElement("span");
      left.textContent = row.name || row.label || "Sin nombre";
      const right = document.createElement("span");
      right.textContent = money(row.amount);
      line.append(left, right);
      box.appendChild(line);
    });
  }

  function receivedInvoiceRows(sliced) {
    return receivedTransfers(sliced).map((row) => ({
      name: `Transferencia de ${bankName(row.fromBankId)}${row.concept ? ` · ${row.concept}` : ""}`,
      amount: row.amount
    }));
  }

  function transferInvoiceGroups(block, sliced) {
    const active = activeBankId();
    const mine = (sliced.transfers || []).filter((row) => active === null || transferRole(row, active) !== "receive");
    const label = (row) => `${bankName(row.fromBankId)} → ${bankName(row.toBankId)}${row.concept ? ` · ${row.concept}` : ""}${gmfTag(row)}`;
    addInvoiceRows(block, "Transferencias entre mis bancos", mine.filter((row) => !row.investmentId).map((row) => ({
      name: label(row),
      amount: row.amount
    })));
    addInvoiceRows(block, "Transferencias a inversión", mine.filter((row) => row.investmentId).map((row) => {
      const pot = state.investments.find((item) => item.id === row.investmentId);
      return { name: `${label(row)} · ${(pot && pot.name) || "Inversión"}`, amount: row.amount };
    }));
  }

  function extraInvoiceGroups(block, sliced) {
    addInvoiceRows(block, "Tarjetas de crédito", (sliced.cardRows || []).map((row) => {
      const card = state.cards.find((item) => item.id === row.cardId);
      const n = Math.max(1, Math.round(Number(row.installments) || 1));
      const verb = row.kind === "pago" ? "Pago" : "Compra";
      const extra = row.kind === "compra"
        ? ` · ${categoryById(row.category).label}${n > 1 ? ` · ${n} cuotas` : ""}`
        : "";
      return {
        name: `${verb} ${(card && card.name) || "tarjeta"}${row.concept ? ` · ${row.concept}` : ""}${extra}${gmfTag(row)}`,
        amount: row.amount
      };
    }));
    addInvoiceRows(block, "Transferencias y retiros", (sliced.outflows || []).map((row) => ({
      name: `${row.kind === "retiro" ? "Retiro en cajero" : "Transferencia"}${row.concept ? ` · ${row.concept}` : ""}${gmfTag(row)}`,
      amount: row.amount
    })));
  }

  // Periodo de la factura: vacío = todo el año; con meses marcados = solo esos meses
  const invoicePick = new Set();

  function renderInvoiceScope() {
    const box = document.getElementById("invoice-scope-chips");
    if (!box) return;
    box.replaceChildren();
    const chip = (label, active, onClick, title) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `chip${active ? " is-active" : ""}`;
      button.setAttribute("aria-pressed", String(active));
      if (title) button.title = title;
      button.textContent = label;
      button.addEventListener("click", onClick);
      box.appendChild(button);
    };
    chip("Todo el año", invoicePick.size === 0, () => {
      invoicePick.clear();
      renderInvoice();
    }, "Factura de los doce meses, con patrimonio");
    MONTHS.forEach((name, index) => {
      const key = monthKey(index);
      chip(name.slice(0, 3), invoicePick.has(key), () => {
        if (invoicePick.has(key)) invoicePick.delete(key);
        else invoicePick.add(key);
        renderInvoice();
      }, `${name}: toca para sumar o quitar este mes`);
    });
    const hint = document.getElementById("invoice-scope-hint");
    if (hint) {
      hint.textContent = invoicePick.size === 0
        ? "Toda la factura del año. Toca uno o varios meses para ver solo esos."
        : invoicePick.size === 1
          ? "Solo un mes. Suma otros meses si quieres compararlos."
          : `${invoicePick.size} meses elegidos.`;
    }
  }

  function renderInvoice() {
    const box = document.getElementById("invoice");
    box.replaceChildren();
    renderInvoiceScope();
    const pickedKeys = MONTHS.map((name, index) => monthKey(index)).filter((key) => invoicePick.has(key));
    const partial = pickedKeys.length > 0;
    const pickedNames = pickedKeys.map((key) => MONTHS[Number(key) - 1]);
    const totals = yearTotals(state.viewYear, partial ? pickedKeys : null);
    const allBanks = state.bankFilter === "all";
    const patrimonio = patrimonioBreakdown(state.viewYear, allBanks);
    const carry = carryInTotals(state.viewYear);
    const savingsAll = state.savings.filter((s) => matchesBank(s.bankId));
    const investAll = state.investments.filter((s) => matchesBank(s.bankId));
    const filterLabel = allBanks
      ? "Todos los bancos"
      : state.bankFilter === "none"
        ? "Sin banco"
        : bankName(state.bankFilter);

    const head = document.createElement("div");
    head.className = "invoice-head";
    const left = document.createElement("div");
    left.append(
      Object.assign(document.createElement("div"), { className: "brand-line", textContent: "Norte · Flujo personal" }),
      Object.assign(document.createElement("h2"), {
        textContent: !partial
          ? `Factura ${state.viewYear}`
          : pickedKeys.length === 1
            ? `Factura de ${pickedNames[0]} ${state.viewYear}`
            : `Factura ${state.viewYear} · ${pickedNames.join(", ")}`
      }),
      Object.assign(document.createElement("p"), {
        textContent: state.profile.name
          ? `A nombre de ${state.profile.name} · ${filterLabel}`
          : filterLabel
      })
    );
    const right = document.createElement("div");
    right.className = "invoice-stamp";
    const stamp = document.createElement("p");
    stamp.textContent = partial ? "Te quedó en el periodo" : "Patrimonio total";
    const big = document.createElement("strong");
    big.textContent = money(partial ? totals.balance : patrimonio.total);
    right.append(stamp, big);
    head.append(left, right);
    box.appendChild(head);

    if (!partial) {
      const byBankSection = document.createElement("section");
      byBankSection.className = "invoice-month";
      byBankSection.appendChild(Object.assign(document.createElement("h3"), {
        textContent: allBanks ? "Patrimonio por banco" : `Patrimonio · ${filterLabel}`
      }));
      const bankIds = allBanks
        ? [...new Set([
          ...state.accounts.map((a) => a.bankId || ""),
          ...state.savings.map((s) => s.bankId || ""),
          ...state.investments.map((s) => s.bankId || ""),
          ...state.debts.map((d) => d.bankId || ""),
          ...state.cards.map((c) => c.bankId || "")
        ])]
        : [state.bankFilter === "none" ? "" : state.bankFilter];
      bankIds.forEach((bankId) => {
        if (!allBanks && !matchesBank(bankId)) return;
        const accountsSum = state.accounts
          .filter((a) => (a.bankId || "") === bankId && Number(a.openingYear) <= state.viewYear)
          .reduce((s, a) => s + (Number(a.openingBalance) || 0), 0);
        const savingsSum = state.savings
          .filter((s) => (s.bankId || "") === bankId)
          .reduce((s, pot) => s + potTotal("saving", pot.id), 0);
        const investSum = state.investments
          .filter((s) => (s.bankId || "") === bankId)
          .reduce((s, pot) => s + investmentWealthCop(pot), 0);
        const debtSum = state.debts
          .filter((d) => (d.bankId || "") === bankId)
          .reduce((s, debt) => s + debtBalance(debt, state.viewYear), 0)
          + state.cards
            .filter((c) => (c.bankId || "") === bankId)
            .reduce((s, card) => s + cardBalance(card, state.viewYear), 0);
        const total = accountsSum + savingsSum + investSum - debtSum;
        if (!total && !debtSum) return;
        addInvoiceRows(byBankSection, bankName(bankId), [
          { name: "Cuentas", amount: accountsSum },
          { name: "Ahorros", amount: savingsSum },
          { name: "Inversiones", amount: investSum },
          { name: "Deudas", amount: -debtSum },
          { name: "Subtotal banco", amount: total }
        ].filter((row) => row.amount !== 0 || row.name === "Subtotal banco"));
      });
      if (includeLooseAssets(allBanks)) {
        const assetRows = state.assets
          .filter((asset) => Number(asset.value))
          .map((asset) => {
            const kind = (ASSET_KINDS.find((item) => item.id === asset.kind) || ASSET_KINDS[ASSET_KINDS.length - 1]).label;
            const name = (asset.name || "").trim();
            return {
              name: name ? `Otro patrimonio - ${kind} · ${name}` : `Otro patrimonio - ${kind}`,
              amount: Number(asset.value) || 0
            };
          });
        if (assetRows.length) addInvoiceRows(byBankSection, "Sin banco", assetRows);
      }
      box.appendChild(byBankSection);

      if (carry.opening > 0 || carry.priorFlow > 0) {
        const preamble = document.createElement("section");
        preamble.className = "invoice-month";
        preamble.appendChild(Object.assign(document.createElement("h3"), { textContent: "Con lo que empezaste" }));
        if (carry.opening > 0) {
          addInvoiceRows(preamble, "Lo que ya tenías", [
            { name: "En ahorros", amount: carry.savingsInitial },
            { name: "En inversiones", amount: carry.investmentsInitial }
          ].filter((row) => row.amount !== 0));
        }
        if (carry.priorFlow > 0) {
          addInvoiceRows(preamble, "Traes de años anteriores", [
            { name: "Aportes a ahorros", amount: carry.savings },
            { name: "Aportes a inversiones", amount: carry.investments }
          ].filter((row) => row.amount !== 0));
        }
        box.appendChild(preamble);
      }
    }

    let any = false;
    MONTHS.forEach((name, index) => {
      if (partial && !invoicePick.has(monthKey(index))) return;
      const entry = getMonth(state.viewYear, monthKey(index), false);
      const sliced = monthViewEntry(entry || emptyMonth());
      if (!monthHasData(sliced) && !(sliced.transfers || []).length) return;
      any = true;
      const t = monthTotals(sliced);
      const block = document.createElement("section");
      block.className = "invoice-month";
      block.appendChild(Object.assign(document.createElement("h3"), { textContent: name }));
      addInvoiceRows(block, "Ingresos", [
        ...(sliced.incomes || []).map((row) => ({
          name: withBankLabel(row.name || "Ingreso", row.bankId),
          amount: row.amount
        })),
        ...receivedInvoiceRows(sliced)
      ]);
      extraInvoiceGroups(block, sliced);
      addInvoiceRows(block, "Deudas", (sliced.debts || []).map((row) => debtInvoiceRow(row, true)));
      addInvoiceRows(block, "Ahorros", (sliced.contributions || []).map((row) => {
        const pot = state.savings.find((s) => s.id === row.savingId);
        const verb = row.kind === "retiro" ? "Retiro" : "Aporte";
        const concept = row.concept ? ` · ${row.concept}` : "";
        return {
          name: withBankLabel(`${verb} ${(pot && pot.name) || "Ahorro"}${concept}`, row.bankId || (pot && pot.bankId)),
          amount: contribSigned(row)
        };
      }));
      transferInvoiceGroups(block, sliced);
      addInvoiceRows(block, "Inversiones", (sliced.investments || []).map((row) => {
        const pot = state.investments.find((s) => s.id === row.investmentId);
        return {
          name: withBankLabel(`${(pot && pot.name) || "Inversión"}${row.concept ? ` · ${row.concept}` : ""}`, row.bankId || (pot && pot.bankId)),
          amount: row.amount
        };
      }));
      const sub = document.createElement("div");
      sub.className = "invoice-row total";
      sub.append(
        Object.assign(document.createElement("span"), { textContent: `Te quedó en ${name.toLowerCase()}` }),
        Object.assign(document.createElement("span"), { textContent: money(t.balance) })
      );
      block.appendChild(sub);
      box.appendChild(block);
    });

    if (!any && (partial || patrimonio.total <= 0)) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "invoice-empty",
        textContent: partial
          ? "No hay movimientos en los meses que elegiste."
          : "Aún no hay movimientos este año. Empieza por Patrimonio o por la pestaña Movimientos."
      }));
      return;
    }

    const savingsStock = savingsAll.reduce((sum, s) => sum + potTotal("saving", s.id), 0);
    const investStock = investAll.reduce((sum, s) => sum + investmentWealthCop(s), 0);
    const debtsAll = state.debts.filter((d) => matchesBank(d.bankId));
    const cardsAll = state.cards.filter((c) => matchesBank(c.bankId));
    const debtStock = debtsAll.reduce((sum, d) => sum + debtBalance(d, state.viewYear), 0)
      + cardsAll.reduce((sum, c) => sum + cardBalance(c, state.viewYear), 0);
    const hasDebts = debtsAll.length > 0 || cardsAll.length > 0;
    const foot = document.createElement("section");
    foot.className = "invoice-foot";
    const period = partial ? "en el periodo" : "en el año";
    [
      [partial ? "Ingresos del periodo" : "Ingresos del año", totals.income],
      ...(totals.cardBuy > 0 ? [[`Compras con tarjeta ${period}`, totals.cardBuy]] : []),
      [`Ahorraste ${period}`, totals.ahorros],
      [`Invertiste ${period}`, totals.inversiones],
      ...(debtsAll.length ? [[`Pagaste a deudas ${period}`, totals.debtPay]] : []),
      ...(cardsAll.length ? [[`Pagaste a tarjetas ${period}`, totals.cardPay]] : []),
      ...(totals.outflow > 0 ? [[`Transferencias y retiros ${period}`, totals.outflow]] : []),
      [`Te quedó libre ${period}`, totals.balance],
      ...(partial ? [] : [
        ["Total en ahorros", savingsStock],
        ["Total en inversiones", investStock],
        ...(hasDebts ? [["Total que debes", debtStock]] : []),
        ["Patrimonio total", patrimonio.total]
      ])
    ].forEach(([label, value]) => {
      const row = document.createElement("div");
      row.className = "invoice-row total";
      row.append(
        Object.assign(document.createElement("span"), { textContent: label }),
        Object.assign(document.createElement("span"), { textContent: money(value) })
      );
      foot.appendChild(row);
    });
    box.appendChild(foot);
  }

  function renderIncomes() {
    const box = document.getElementById("income-rows");
    const entry = currentMonth();
    const rows = filterMonthRows(entry.incomes);
    box.replaceChildren();
    if (monthRequiresBank()) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Elige un banco para anotar ingresos."
      }));
      return;
    }
    const received = receivedTransfers(entry);
    if (!rows.length && !received.length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: activeIsBroker()
          ? "Aún no hay ingresos este mes. Lo que llegue de tus otros bancos aparece aquí solo."
          : "Aún no hay ingresos este mes."
      }));
      return;
    }
    rows.forEach((row) => {
      const index = entry.incomes.indexOf(row);
      const wrap = document.createElement("div");
      wrap.className = "row";
      wrap.append(
        makeInput(row.name, (input) => { row.name = input.value; }, { type: "text", placeholder: "Concepto" }),
        moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        }),
        removeButton(() => {
          entry.incomes.splice(index, 1);
          renderIncomes();
          renderMonthTotals();
        })
      );
      box.appendChild(wrap);
    });
    received.forEach((row) => {
      box.appendChild(linkedRow(
        `Transferencia de ${bankName(row.fromBankId)}`,
        `Desde Transferencias entre mis bancos${row.concept ? ` · ${row.concept}` : ""}`,
        row.amount,
        "Recibida"
      ));
    });
  }

  function linkedRow(title, detail, amount, tag) {
    const row = document.createElement("div");
    row.className = "auto-row";
    const main = document.createElement("div");
    main.className = "auto-main";
    main.appendChild(Object.assign(document.createElement("strong"), { textContent: title }));
    if (detail) main.appendChild(Object.assign(document.createElement("small"), { textContent: detail }));
    row.appendChild(main);
    if (tag) row.appendChild(Object.assign(document.createElement("span"), { className: "auto-chip", textContent: tag }));
    row.appendChild(Object.assign(document.createElement("strong"), { className: "auto-amount", textContent: money(amount) }));
    return row;
  }

  function receivedTransfers(entry) {
    const active = activeBankId();
    if (active === null) return [];
    return (entry.transfers || []).filter((row) =>
      transferRole(row, active) === "receive" && Math.abs(Number(row.amount) || 0) > 0
    );
  }

  function emptyCreate(box, text, buttonLabel, onClick) {
    const wrap = document.createElement("div");
    wrap.className = "empty-note empty-create";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-sm btn-outline";
    button.textContent = buttonLabel;
    button.addEventListener("click", onClick);
    wrap.append(Object.assign(document.createElement("p"), { textContent: text }), button);
    box.appendChild(wrap);
  }

  function renderDebtRows() {
    const box = document.getElementById("debt-rows");
    const hint = document.getElementById("debt-hint");
    if (!box) return;
    const entry = currentMonth();
    const active = activeBankId();
    const debts = state.debts.filter((d) => active === null || (d.bankId || "") === active);
    box.replaceChildren();
    if (monthRequiresBank()) {
      hint.textContent = "Elige un banco para anotar pagos de deudas.";
      return;
    }
    hint.textContent = "";
    if (!debts.length) {
      emptyCreate(box, `Aún no tienes deudas en ${bankName(active)}.`, "Crear deuda", () => startMonthRow("debt"));
      return;
    }
    const rows = filterMonthRows(entry.debts);
    if (!rows.length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no hay pagos de deudas este mes."
      }));
    }
    rows.forEach((row) => {
      const index = entry.debts.indexOf(row);
      const wrap = document.createElement("div");
      wrap.className = "row contrib-rich";
      if (!row.debtId || !debts.some((d) => d.id === row.debtId)) row.debtId = debts[0].id;
      if (!row.bankId) row.bankId = active;
      const select = makeSelect(row.debtId, [
        ...debts.map((debt) => ({ value: debt.id, label: debt.name || "Sin nombre" })),
        createOption("debt", active, (debt) => {
          row.debtId = debt.id;
          renderDebtRows();
        })
      ], (value) => {
        row.debtId = value;
      });
      const kind = makeSelect(row.kind || "pago", [
        { value: "pago", label: "Pago" },
        { value: "prestamo", label: "Préstamo" }
      ], (value) => {
        row.kind = value;
        renderMonthTotals();
      });
      wrap.append(
        select,
        kind,
        moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        }),
        makeInput(row.concept || "", (input) => {
          row.concept = input.value;
        }, { type: "text", placeholder: "Detalle (ej. cuota de marzo)" }),
        rowEnd(row, removeButton(() => {
          entry.debts.splice(index, 1);
          renderDebtRows();
          renderMonthTotals();
        }))
      );
      box.appendChild(wrap);
    });
  }

  function renderContribs() {
    const box = document.getElementById("contrib-rows");
    const hint = document.getElementById("contrib-hint");
    const entry = currentMonth();
    const active = activeBankId();
    const pots = state.savings.filter((s) => active === null || (s.bankId || "") === active);
    box.replaceChildren();
    if (monthRequiresBank()) {
      hint.textContent = "Elige un banco para mover sus ahorros.";
      return;
    }
    if (!pots.length) {
      hint.textContent = "";
      emptyCreate(box, `Aún no tienes ahorros en ${bankName(active)}.`, "Crear ahorro", () => startMonthRow("saving"));
      return;
    }
    hint.textContent = "";
    if (!entry.contributions) entry.contributions = [];
    if (!filterMonthRows(entry.contributions).length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no hay aportes ni retiros de ahorro este mes."
      }));
    }
    filterMonthRows(entry.contributions).forEach((row) => {
      const index = entry.contributions.indexOf(row);
      const wrap = document.createElement("div");
      wrap.className = "row contrib-rich";
      if (!row.savingId || !pots.some((p) => p.id === row.savingId)) row.savingId = pots[0].id;
      if (!row.bankId) row.bankId = active;
      const select = makeSelect(row.savingId, [
        ...pots.map((pot) => ({ value: pot.id, label: pot.name || "Sin nombre" })),
        createOption("saving", active, (pot) => {
          row.savingId = pot.id;
          row.bankId = active;
          renderContribs();
        })
      ], (value) => {
        row.savingId = value;
        const pot = pots.find((p) => p.id === value);
        row.bankId = pot ? (pot.bankId || active) : active;
      });
      const kind = makeSelect(row.kind || "aporte", [
        { value: "aporte", label: "Aporte" },
        { value: "retiro", label: "Retiro" }
      ], (value) => {
        row.kind = value;
        renderMonthTotals();
      });
      wrap.append(
        select,
        kind,
        moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        }),
        makeInput(row.concept || "", (input) => {
          row.concept = input.value;
        }, { type: "text", placeholder: "Para qué (ej. gasolina)" }),
        rowEnd(row, removeButton(() => {
          entry.contributions.splice(index, 1);
          renderContribs();
          renderMonthTotals();
        }))
      );
      box.appendChild(wrap);
    });
  }

  function renderPlacements() {
    const box = document.getElementById("placement-rows");
    const hint = document.getElementById("invest-hint");
    const entry = currentMonth();
    const active = activeBankId();
    const pots = state.investments.filter((s) => active === null || (s.bankId || "") === active);
    box.replaceChildren();
    if (monthRequiresBank()) {
      hint.textContent = "Elige un banco para aportar a sus inversiones.";
      return;
    }
    if (!pots.length) {
      hint.textContent = "";
      emptyCreate(box, `Aún no tienes inversiones en ${bankName(active)}.`, "Crear inversión", () => startMonthRow("investment"));
      return;
    }
    hint.textContent = "";
    if (!entry.investments) entry.investments = [];
    if (!filterMonthRows(entry.investments).length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no hay aportes a inversiones este mes."
      }));
    }
    filterMonthRows(entry.investments).forEach((row) => {
      const index = entry.investments.indexOf(row);
      const wrap = document.createElement("div");
      wrap.className = "row placement";
      if (!row.investmentId || !pots.some((p) => p.id === row.investmentId)) row.investmentId = pots[0].id;
      if (!row.bankId) row.bankId = active;
      const select = makeSelect(row.investmentId, [
        ...pots.map((pot) => ({ value: pot.id, label: `${pot.name || "Sin nombre"} · ${investTypeLabel(pot.type)}` })),
        createOption("investment", active, (pot) => {
          row.investmentId = pot.id;
          row.bankId = active;
          renderPlacements();
        })
      ], (value) => {
        row.investmentId = value;
        const pot = pots.find((p) => p.id === value);
        row.bankId = pot ? (pot.bankId || active) : active;
      });
      wrap.append(
        select,
        moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        }),
        makeInput(row.concept || "", (input) => {
          row.concept = input.value;
        }, { type: "text", placeholder: "Concepto (opcional)" }),
        rowEnd(row, removeButton(() => {
          entry.investments.splice(index, 1);
          renderPlacements();
          renderMonthTotals();
        }))
      );
      box.appendChild(wrap);
    });
  }

  function renderTransfers() {
    const box = document.getElementById("transfer-rows");
    const totalEl = document.getElementById("transfer-total");
    if (!box) return;
    const entry = currentMonth();
    if (!Array.isArray(entry.transfers)) entry.transfers = [];
    box.replaceChildren();
    if (monthRequiresBank()) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Elige un banco para anotar transferencias."
      }));
      if (totalEl) totalEl.textContent = money(0);
      return;
    }
    const active = activeBankId();
    const rows = entry.transfers.filter((row) =>
      (row.fromBankId || "") === active || (row.toBankId || "") === active
    );
    if (!rows.length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no hay transferencias entre tus bancos este mes."
      }));
    }
    rows.forEach((row) => {
      const index = entry.transfers.indexOf(row);
      const role = transferRole(row, active);
      const wrap = document.createElement("div");
      wrap.className = "transfer-card";
      const grid = document.createElement("div");
      grid.className = "transfer-grid";
      const destInvestOpts = [
        { value: "", label: "No" },
        ...state.investments
          .filter((s) => (s.bankId || "") === (row.toBankId || ""))
          .map((s) => ({ value: s.id, label: s.name || "Producto" }))
      ];
      grid.append(
        fieldWrap("Desde", makeSelect(row.fromBankId || "", bankOptions(true), (value) => {
          row.fromBankId = value;
          renderTransfers();
          renderMonthTotals();
        })),
        fieldWrap("Hacia", makeSelect(row.toBankId || "", bankOptions(true), (value) => {
          row.toBankId = value;
          if (row.investmentId) {
            const pot = state.investments.find((s) => s.id === row.investmentId);
            if (!pot || (pot.bankId || "") !== value) row.investmentId = "";
          }
          renderTransfers();
          renderMonthTotals();
        })),
        fieldWrap("Monto", moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        })),
        fieldWrap("Concepto", makeInput(row.concept || "", (input) => {
          row.concept = input.value;
        }, { type: "text", placeholder: "Para qué se mueve" })),
        fieldWrap("Transferencia a inversión", makeSelect(row.investmentId || "", destInvestOpts, (value) => {
          row.investmentId = value;
          renderMonthTotals();
        })),
        ...(GMF_ENABLED ? [role === "receive"
          ? Object.assign(fieldWrap("4x1000", Object.assign(document.createElement("p"), {
            className: "faint gmf-none",
            textContent: "No aplica aquí: lo paga el banco que envía."
          })), { className: "field gmf-field" })
          : Object.assign(fieldWrap("4x1000", gmfToggle(row)), { className: "field gmf-field" })] : [])
      );
      const body = document.createElement("div");
      body.className = "transfer-body";
      body.append(grid);
      wrap.append(body, removeButton(() => {
        entry.transfers.splice(index, 1);
        renderTransfers();
        renderMonthTotals();
      }));
      box.appendChild(wrap);
    });
    if (totalEl) {
      const t = monthTotals(monthViewEntry(entry));
      totalEl.textContent = money(t.transferNet);
    }
  }

  const categoryOptions = () => CATEGORIES
    .filter((category) => category.id !== "deudas")
    .map((category) => ({ value: category.id, label: category.label }));

  function renderOutflows() {
    const box = document.getElementById("outflow-rows");
    const totalEl = document.getElementById("outflow-total");
    if (!box) return;
    const entry = currentMonth();
    box.replaceChildren();
    if (monthRequiresBank()) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Elige un banco para anotar transferencias y retiros."
      }));
      if (totalEl) totalEl.textContent = money(0);
      return;
    }
    const rows = filterMonthRows(entry.outflows);
    if (!rows.length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no hay transferencias a otras personas o comercios, ni retiros en cajero."
      }));
    }
    rows.forEach((row) => {
      const index = entry.outflows.indexOf(row);
      const wrap = document.createElement("div");
      wrap.className = "transfer-card";
      const grid = document.createElement("div");
      grid.className = "transfer-grid";
      const retiro = row.kind === "retiro";
      grid.append(
        fieldWrap("Tipo", makeSelect(row.kind, [
          { value: "transferencia", label: "Transferencia a un tercero" },
          { value: "retiro", label: "Retiro en cajero" }
        ], (value) => {
          row.kind = value;
          renderOutflows();
        })),
        fieldWrap("Monto", moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        })),
        fieldWrap(retiro ? "Dónde" : "A quién o a dónde", makeInput(row.concept || "", (input) => {
          row.concept = input.value;
        }, { type: "text", placeholder: retiro ? "Cajero o motivo" : "Persona, comercio u otro banco" })),
        ...(GMF_ENABLED ? [Object.assign(fieldWrap("4x1000", gmfToggle(row)), { className: "field gmf-field" })] : [])
      );
      const body = document.createElement("div");
      body.className = "transfer-body";
      body.append(grid);
      wrap.append(body, removeButton(() => {
        entry.outflows.splice(index, 1);
        renderOutflows();
        renderMonthTotals();
      }));
      box.appendChild(wrap);
    });
    if (totalEl) totalEl.textContent = money(sumList(filterMonthRows(entry.outflows)));
  }

  function renderCardRows() {
    const box = document.getElementById("card-rows");
    const hint = document.getElementById("card-hint");
    const totalEl = document.getElementById("card-total");
    if (!box) return;
    const entry = currentMonth();
    const active = activeBankId();
    const cards = state.cards.filter((c) => active === null || (c.bankId || "") === active);
    box.replaceChildren();
    if (monthRequiresBank()) {
      hint.textContent = "Elige un banco para anotar movimientos de tarjetas.";
      if (totalEl) totalEl.textContent = money(0);
      return;
    }
    const { year, month } = state.openMonth;
    const dues = cards
      .map((card) => ({ card, due: cardDue(card.id, year, month) }))
      .filter((item) => item.due > 0);
    hint.textContent = dues.length
      ? `Este mes te toca pagar: ${dues.map((item) => `${item.card.name || "Tarjeta"} ${money(item.due)}`).join(" · ")}.`
      : "";
    if (!cards.length) {
      emptyCreate(box, `Aún no tienes tarjetas de crédito en ${bankName(active)}.`, "Crear tarjeta", () => startMonthRow("card"));
      if (totalEl) totalEl.textContent = money(0);
      return;
    }
    const rows = filterMonthRows(entry.cardRows);
    if (!rows.length) {
      box.appendChild(Object.assign(document.createElement("p"), {
        className: "empty-note",
        textContent: "Aún no hay compras ni pagos de tarjeta este mes."
      }));
    }
    rows.forEach((row) => {
      const index = entry.cardRows.indexOf(row);
      if (!row.cardId || !cards.some((c) => c.id === row.cardId)) row.cardId = cards[0].id;
      if (!row.bankId) row.bankId = active;
      const compra = row.kind === "compra";
      const wrap = document.createElement("div");
      wrap.className = "transfer-card";
      const grid = document.createElement("div");
      grid.className = "transfer-grid";
      const cardSelect = makeSelect(row.cardId, [
        ...cards.map((card) => ({ value: card.id, label: card.name || "Sin nombre" })),
        createOption("card", active, (card) => {
          row.cardId = card.id;
          renderCardRows();
        })
      ], (value) => {
        row.cardId = value;
        renderCardRows();
        renderMonthTotals();
      });
      grid.append(
        fieldWrap("Tarjeta", cardSelect),
        fieldWrap("Qué anotas", makeSelect(row.kind, [
          { value: "compra", label: "Compra" },
          { value: "pago", label: "Pago de cuotas" }
        ], (value) => {
          row.kind = value;
          if (value === "compra") row.gmf = false;
          renderCardRows();
          renderMonthTotals();
        })),
        fieldWrap(compra ? "Valor de la compra" : "Valor del pago", moneyField(row.amount, (val) => {
          row.amount = val;
          renderMonthTotals();
        }))
      );
      if (compra) {
        const cuota = document.createElement("p");
        cuota.className = "saving-meta card-cuota";
        const paintCuota = () => {
          const n = Math.max(1, Math.round(Number(row.installments) || 1));
          cuota.textContent = n > 1
            ? `Pagas ${n} cuotas de ${money((Number(row.amount) || 0) / n)}, desde el mes siguiente.`
            : "Se paga en una sola cuota, el mes siguiente.";
        };
        paintCuota();
        grid.append(
          fieldWrap("Tipo de gasto", makeSelect(categoryById(row.category).id, categoryOptions(), (value) => {
            row.category = value;
            renderMonthTotals();
          })),
          fieldWrap("Cuotas", makeInput(row.installments, (input) => {
            const parsed = Math.round(Number.parseFloat(input.value));
            row.installments = Number.isFinite(parsed) ? Math.min(60, Math.max(1, parsed)) : 1;
            paintCuota();
          }, { type: "number", min: "1", max: "60", step: "1", inputmode: "numeric", placeholder: "1" })),
          fieldWrap("Detalle", makeInput(row.concept || "", (input) => {
            row.concept = input.value;
          }, { type: "text", placeholder: "Qué compraste" }))
        );
        const body = document.createElement("div");
        body.className = "transfer-body";
        body.append(grid, cuota);
        wrap.append(body);
      } else {
        grid.append(
          fieldWrap("Detalle", makeInput(row.concept || "", (input) => {
            row.concept = input.value;
          }, { type: "text", placeholder: "Ej. cuota de marzo" })),
          ...(GMF_ENABLED ? [Object.assign(fieldWrap("4x1000", gmfToggle(row)), { className: "field gmf-field" })] : [])
        );
        const body = document.createElement("div");
        body.className = "transfer-body";
        body.append(grid);
        wrap.append(body);
      }
      wrap.appendChild(removeButton(() => {
        entry.cardRows.splice(index, 1);
        renderCardRows();
        renderMonthTotals();
      }));
      box.appendChild(wrap);
    });
    if (totalEl) totalEl.textContent = money(sumCardRows(filterMonthRows(entry.cardRows), "pago"));
  }

  function transferNote(t) {
    const parts = [];
    if (t.transferIn) parts.push(`Recibiste ${money(t.transferIn)} (cuenta como ingreso)`);
    if (t.transferInvest) parts.push(`A inversión ${money(t.transferInvest)}`);
    return parts.length ? parts.join(" · ") : "Lo que enviaste a otros bancos tuyos";
  }

  function renderMonthTotals() {
    const entry = currentMonth();
    const sliced = monthViewEntry(entry);
    const t = monthTotals(sliced);
    document.getElementById("income-total").textContent = money(t.income);
    const debtTotal = document.getElementById("debt-total");
    if (debtTotal) debtTotal.textContent = money(t.debtPay);
    document.getElementById("contrib-total").textContent = money(t.contrib);
    document.getElementById("placement-total").textContent = money(t.invest);
    const transferTotal = document.getElementById("transfer-total");
    if (transferTotal) transferTotal.textContent = money(t.transferOut + t.transferInvest);
    const outflowTotal = document.getElementById("outflow-total");
    if (outflowTotal) outflowTotal.textContent = money(t.outflow);
    const cardTotal = document.getElementById("card-total");
    if (cardTotal) cardTotal.textContent = money(t.cardPay);
    const bankLabel = monthRequiresBank() ? "Todos los bancos" : bankName(activeBankId());
    const slices = expenseSlices(spendRows(sliced), t.aportes, t.invest, t.debtPay, t.outflow, t.transferInvest);
    const onlyBroker = activeIsBroker();
    const metrics = [
      metric("Te quedó este mes", money(t.balance), bankLabel, t.balance >= 0 ? "positive" : "negative", true),
      metric("Ingresos", money(t.income), "Lo que entró"),
      metric("Egresos", money(t.cashOut + t.transferOut + t.transferInvest), "Lo que salió de tus bancos"),
      // En un broker solo se ven inversiones y movimientos entre mis bancos (y lo demás si ya tenía datos)
      ...(onlyBroker && !(t.debtPay || t.debtNew) ? [] : [metric("Deudas", money(t.debtPay), t.debtNew ? `Te prestaron ${money(t.debtNew)}` : "Lo que pagaste")]),
      ...(onlyBroker && !(t.contrib || t.retiros) ? [] : [metric("Ahorraste", money(t.contrib), t.retiros ? `Sacaste ${money(t.retiros)}` : "Neto del mes")]),
      ...(onlyBroker && !(t.cardPay || t.cardBuy) ? [] : [metric("Tarjetas de crédito", money(t.cardPay), t.cardBuy ? `Pagaste · compraste ${money(t.cardBuy)}` : "Lo que pagaste a tus tarjetas")]),
      ...(onlyBroker && !t.outflow ? [] : [metric("Transferencias y retiros", money(t.outflow), "A terceros y en cajeros")]),
      metric("Entre mis bancos", money(t.transferOut), transferNote(t)),
      metric("Invertiste", money(t.invest), "En tus inversiones")
    ];
    if (GMF_ENABLED) {
      const gmf = gmfForRows(entry);
      const gmfMetric = metric("Calculadora de 4x1000", money(gmf.counted), gmfNoteText());
      gmfMetric.classList.add("metric-gmf");
      gmfMetric.insertBefore(
        Object.assign(document.createElement("p"), { className: "metric-tax", textContent: `Cálculo de impuesto: ${money(gmf.tax)}` }),
        gmfMetric.querySelector(".sub")
      );
      metrics.push(gmfMetric);
    }
    document.getElementById("month-metrics").replaceChildren(...metrics);
    NorteCharts.breakdown(document.getElementById("month-donut"), slices, {
      format: money,
      totalLabel: "Salió este mes",
      empty: "Anota egresos para ver en qué se fue el dinero."
    });
    renderEgresos(t, sliced);
  }

  function openMonthInvoice(year, month) {
    const dialog = document.getElementById("month-invoice-modal");
    const box = document.getElementById("month-invoice");
    if (!dialog || !box) return;
    const entry = normalizeMonth(getMonth(year, month, false) || emptyMonth());
    const sliced = monthViewEntry(entry);
    const t = monthTotals(sliced);
    const title = `${MONTHS[Number(month) - 1]} ${year} · ${bankName(activeBankId())}`;
    box.replaceChildren();
    const head = document.createElement("div");
    head.className = "invoice-head";
    head.append(
      Object.assign(document.createElement("div"), { className: "brand-line", textContent: "Norte · Factura del mes" }),
      Object.assign(document.createElement("h2"), { textContent: title })
    );
    box.appendChild(head);
    const block = document.createElement("section");
    block.className = "invoice-month";
    addInvoiceRows(block, "Ingresos", [
      ...(sliced.incomes || []).map((row) => ({
        name: row.name || "Ingreso",
        amount: row.amount
      })),
      ...receivedInvoiceRows(sliced)
    ]);
    extraInvoiceGroups(block, sliced);
    addInvoiceRows(block, "Deudas", (sliced.debts || []).map((row) => debtInvoiceRow(row, false)));
    addInvoiceRows(block, "Ahorros", (sliced.contributions || []).map((row) => {
      const pot = state.savings.find((item) => item.id === row.savingId);
      const verb = row.kind === "retiro" ? "Retiro" : "Aporte";
      return {
        name: `${verb} ${(pot && pot.name) || "Ahorro"}${row.concept ? ` · ${row.concept}` : ""}${gmfTag(row)}`,
        amount: contribSigned(row)
      };
    }));
    transferInvoiceGroups(block, sliced);
    addInvoiceRows(block, "Inversiones", (sliced.investments || []).map((row) => {
      const pot = state.investments.find((item) => item.id === row.investmentId);
      return {
        name: `${(pot && pot.name) || "Inversión"}${row.concept ? ` · ${row.concept}` : ""}${gmfTag(row)}`,
        amount: row.amount
      };
    }));
    const foot = document.createElement("section");
    foot.className = "invoice-foot";
    const summary = [{ label: "Te quedó este mes", text: money(t.balance), total: true }];
    if (GMF_ENABLED) {
      const gmf = gmfForRows(entry);
      if (gmf.banks.length > 1) {
        gmf.banks.forEach((bank) => {
          summary.push({
            label: `4x1000 · ${bankName(bank.bankId)}`,
            text: `${money(bank.counted)} · impuesto ${money(bank.tax)}`,
            total: false
          });
        });
      } else {
        summary.push({ label: "Movimientos con 4x1000", text: money(gmf.counted), total: false });
      }
      summary.push({ label: "Impuesto 4x1000 pagado", text: money(gmf.tax), total: true });
    }
    summary.forEach((item) => {
      const row = document.createElement("div");
      row.className = item.total ? "invoice-row total" : "invoice-row";
      row.append(
        Object.assign(document.createElement("span"), { textContent: item.label }),
        Object.assign(document.createElement("span"), { textContent: item.text })
      );
      foot.appendChild(row);
    });
    if (GMF_ENABLED) {
      const note = document.createElement("p");
      note.className = "saving-meta";
      note.textContent = gmfNoteText();
      foot.appendChild(note);
    }
    box.append(block, foot);
    if (typeof dialog.showModal === "function") dialog.showModal();
  }

  function shiftMonth(delta) {
    if (!state.openMonth) return;
    const index = ymIndex(state.openMonth.year, state.openMonth.month) + delta;
    const year = Math.floor(index / 12);
    openMonth(year, monthKey(index % 12));
  }

  // Egresos del mes: un rectángulo para elegir el tipo y, debajo, solo la lista de ese tipo.
  const EGRESO_TYPES = [
    { id: "card", label: "Tarjetas de crédito" },
    { id: "outflow", label: "Transferencias y retiros" },
    { id: "transfer", label: "Entre mis bancos" },
    { id: "debt", label: "Deudas" },
    { id: "saving", label: "Ahorros" },
    { id: "invest", label: "Inversiones" }
  ];
  let egresoType = "card";

  function renderEgresos(t, sliced, focusActive) {
    const picker = document.getElementById("egreso-picker");
    if (!picker) return;
    const active = activeBankId();
    const stats = {
      card: { amount: t.cardPay, count: (sliced.cardRows || []).length },
      outflow: { amount: t.outflow, count: (sliced.outflows || []).length },
      transfer: {
        amount: t.transferOut + t.transferInvest,
        count: (sliced.transfers || []).filter((row) => active === null || transferRole(row, active) !== "receive").length
      },
      debt: { amount: t.debtPay, count: (sliced.debts || []).length },
      saving: { amount: t.contrib, count: (sliced.contributions || []).length },
      invest: { amount: t.invest, count: (sliced.investments || []).length }
    };
    // En un broker solo hay inversiones y movimientos entre mis bancos.
    // Si ese broker ya tenía datos de otro tipo, su casilla sigue visible para no perderlos de vista.
    const broker = activeIsBroker();
    const visible = EGRESO_TYPES.filter((type) => !broker || type.id === "transfer" || type.id === "invest" || stats[type.id].count > 0);
    if (!visible.some((type) => type.id === egresoType)) {
      const preferred = broker ? visible.find((type) => type.id === "invest") : null;
      egresoType = (preferred || visible[0]).id;
    }
    picker.replaceChildren();
    visible.forEach((type) => {
      const stat = stats[type.id];
      const selected = type.id === egresoType;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `egreso-tile${selected ? " is-active" : ""}${stat.count ? " has-rows" : ""}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(selected));
      button.setAttribute("aria-controls", `egreso-panel-${type.id}`);
      button.dataset.egreso = type.id;
      button.append(
        Object.assign(document.createElement("span"), { className: "egreso-name", textContent: type.label }),
        Object.assign(document.createElement("strong"), { className: "egreso-amount", textContent: money(stat.amount) }),
        Object.assign(document.createElement("span"), {
          className: "egreso-count",
          textContent: stat.count ? `${stat.count} ${stat.count === 1 ? "movimiento" : "movimientos"}` : "Sin movimientos"
        })
      );
      button.addEventListener("click", () => {
        egresoType = type.id;
        renderEgresos(t, sliced, true);
      });
      picker.appendChild(button);
    });
    EGRESO_TYPES.forEach((type) => {
      const panel = document.getElementById(`egreso-panel-${type.id}`);
      if (panel) panel.hidden = type.id !== egresoType;
    });
    const total = document.getElementById("egreso-total");
    if (total) total.textContent = money(t.cashOut + t.transferOut + t.transferInvest);
    if (focusActive) {
      const current = picker.querySelector(".egreso-tile.is-active");
      if (current) current.focus();
    }
  }

  function renderMonthBankChips() {
    const box = document.getElementById("month-bank-chips");
    if (!box) return;
    box.replaceChildren();
    bankChipFilters().forEach((filter) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `chip${filter.broker ? " chip-broker" : ""}${state.bankFilter === filter.id ? " is-active" : ""}`;
      if (filter.broker) button.title = "Broker";
      button.textContent = filter.label;
      button.addEventListener("click", () => {
        state.bankFilter = filter.id;
        render();
      });
      box.appendChild(button);
    });
  }

  function renderMonth() {
    const { year, month } = state.openMonth;
    document.getElementById("month-title").textContent = `${MONTHS[Number(month) - 1]} ${year}`;
    renderMonthBankChips();
    const entry = currentMonth();
    const active = activeBankId();
    if (active === null) {
      notesInput.value = entry.notes || "";
      notesInput.disabled = true;
      notesInput.placeholder = "Elige un banco para escribir notas.";
    } else {
      notesInput.disabled = false;
      notesInput.placeholder = "Metas, recordatorios, pendientes…";
      notesInput.value = (entry.notesByBank && entry.notesByBank[active]) || "";
    }
    const locked = monthRequiresBank();
    ["add-income", "add-card-row", "add-debt-row", "add-contrib", "add-outflow", "add-placement", "add-transfer"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = locked;
    });
    const banner = document.getElementById("month-bank-banner");
    if (banner) banner.hidden = !locked;
    renderIncomes();
    renderCardRows();
    renderDebtRows();
    renderContribs();
    renderOutflows();
    renderTransfers();
    renderPlacements();
    renderMonthTotals();
  }

  function render() {
    nameInput.value = state.profile.name || "";
    renderYearBar();
    if (state.openInvestId) {
      setView("invest");
      renderInvestDetail();
    } else if (state.openMonth) {
      setView("month");
      renderMonth();
    } else {
      setView("overview");
      renderOverview();
    }
    syncSide();
  }

  function snapshot() {
    return {
      profile: { ...state.profile },
      viewYear: state.viewYear,
      bankFilter: state.bankFilter,
      usdRate: Number(state.usdRate) || 0,
      treasury: JSON.parse(JSON.stringify(state.treasury)),
      banks: state.banks.map((row) => ({ ...row })),
      accounts: state.accounts.map((row) => ({ ...row })),
      assets: state.assets.map((row) => ({ ...row })),
      debts: state.debts.map((row) => ({ ...row })),
      cards: state.cards.map((row) => ({ ...row })),
      savings: state.savings.map((row) => ({ ...row })),
      investments: state.investments.map((row) => ({
        ...row,
        holdings: (row.holdings || []).map((h) => ({
          ...h,
          movements: (h.movements || []).map((m) => ({ ...m }))
        })),
        dividends: (row.dividends || []).map((d) => ({ ...d })),
        yieldChanges: (row.yieldChanges || []).map((y) => ({ ...y }))
      })),
      years: JSON.parse(JSON.stringify(state.years))
    };
  }

  function applySnapshot(data) {
    if (!data) return;
    if (data.years) {
      state.profile = { name: (data.profile && data.profile.name) || "" };
      state.viewYear = Number(data.viewYear) || state.viewYear;
      state.bankFilter = data.bankFilter || "all";
      state.usdRate = Number(data.usdRate) || 0;
      loadTreasury(data.treasury);
      state.banks = Array.isArray(data.banks) ? data.banks.map(normalizeBank) : [];
      state.accounts = Array.isArray(data.accounts) ? data.accounts.map(normalizeAccount) : [];
      state.assets = Array.isArray(data.assets) ? data.assets.map(normalizeAsset) : [];
      state.debts = Array.isArray(data.debts) ? data.debts.map(normalizeDebt) : [];
      state.cards = Array.isArray(data.cards) ? data.cards.map(normalizeCard) : [];
      state.savings = Array.isArray(data.savings) ? data.savings.map(normalizeSaving) : [];
      state.investments = Array.isArray(data.investments) ? data.investments.map(normalizeInvestment) : [];
      state.years = data.years;
      Object.values(state.years).forEach((year) => {
        Object.keys((year && year.months) || {}).forEach((key) => {
          year.months[key] = normalizeMonth(year.months[key]);
        });
      });
      state.openMonth = null;
      state.openInvestId = null;
      state.expandedDebtId = null;
      state.expandedCardId = null;
    } else if (data.incomes || data.expenses) {
      const period = (data.profile && data.profile.period) || `${state.viewYear}-01`;
      const [year, month] = period.split("-");
      state.profile.name = (data.profile && data.profile.name) || "";
      state.viewYear = Number(year) || state.viewYear;
      state.usdRate = 0;
      loadTreasury(null);
      state.banks = [];
      state.accounts = [];
      state.assets = [];
      state.debts = [];
      state.cards = [];
      state.savings = [];
      state.investments = [];
      state.years = {
        [year]: {
          months: {
            [month]: {
              notes: (data.profile && data.profile.notes) || "",
              incomes: data.incomes || [],
              expenses: data.expenses || [],
              debts: [],
              contributions: [],
              investments: [],
              transfers: []
            }
          }
        }
      };
    }
    Object.values(state.years).forEach((year) => {
      Object.keys((year && year.months) || {}).forEach((key) => {
        year.months[key] = normalizeMonth(year.months[key]);
      });
    });
    render();
  }

  function loadExample() {
    const bank1 = uid();
    const bank2 = uid();
    const broker1 = uid();
    const a = uid();
    const b = uid();
    const c = uid();
    const d = uid();
    const e = uid();
    const card = uid();
    const loan = uid();
    const visa = uid();
    const year = String(now.getFullYear());
    const month = monthKey(now.getMonth());
    state.profile = { name: "Ana" };
    state.viewYear = Number(year);
    state.openMonth = null;
    state.openInvestId = null;
    state.tab = "recopilado";
    state.bankFilter = "all";
    state.usdRate = 4200;
    state.banks = [
      { id: bank1, name: "Bancolombia", kind: "banco" },
      { id: bank2, name: "Nequi", kind: "banco" },
      { id: broker1, name: "Mi broker", kind: "broker" }
    ];
    state.accounts = [
      {
        id: uid(),
        name: "Cuenta nómina",
        bankId: bank1,
        type: "ahorros",
        openingBalance: 8500000,
        openingYear: Number(year),
        openingMonth: month,
        notes: ""
      },
      {
        id: uid(),
        name: "Bolsillo",
        bankId: bank2,
        type: "ahorros",
        openingBalance: 1200000,
        openingYear: Number(year),
        openingMonth: month,
        notes: ""
      }
    ];
    state.debts = [
      { id: card, name: "Crédito de estudio", bankId: bank1, initialAmount: 2400000 },
      { id: loan, name: "Crédito de libre inversión", bankId: bank1, initialAmount: 9000000 }
    ];
    state.expandedDebtId = null;
    state.cards = [
      { id: visa, name: "Visa Clásica", bankId: bank1, limit: 6000000, initialAmount: 800000 }
    ];
    state.expandedCardId = null;
    state.savings = [
      { id: a, name: "Fondo de emergencia", target: 10000000, bankId: bank1, initialAmount: 3500000 },
      { id: b, name: "Vehículos", target: 4500000, bankId: bank1, initialAmount: 800000 }
    ];
    state.investments = [
      normalizeInvestment({
        id: c,
        name: "Broker bolsa",
        type: "bolsa",
        bankId: broker1,
        openYear: Number(year),
        openMonth: "01",
        holdings: [
          {
            id: uid(),
            kind: "etf",
            name: "VOO",
            invested: 1200,
            available: 1380,
            commission: 8.5,
            movements: [
              { id: uid(), year: Number(year), month: "02", amount: 200, commission: 2.5, concept: "Aporte febrero" }
            ]
          },
          {
            id: uid(),
            kind: "acciones",
            name: "AAPL",
            invested: 450,
            available: 510,
            commission: 3,
            movements: []
          }
        ],
        dividends: []
      }),
      normalizeInvestment({
        id: d,
        name: "CDT 180 días",
        type: "cdt",
        bankId: bank1,
        initialAmount: 10000000,
        interestRatePct: 13.2,
        taxPct: 4,
        termDays: 180,
        openDay: 15,
        interestPayout: "final",
        openYear: Number(year),
        openMonth: month
      }),
      normalizeInvestment({
        id: e,
        name: "Alta rentabilidad",
        type: "alta_rentabilidad",
        bankId: bank2,
        initialAmount: 2000000,
        annualYieldPct: 9.5,
        openYear: Number(year),
        openMonth: "01"
      }),
      normalizeInvestment({
        id: uid(),
        name: "Acciones locales",
        type: "manual",
        bankId: bank2,
        openYear: Number(year),
        openMonth: "01",
        holdings: [
          {
            id: uid(),
            kind: "acciones",
            name: "Éxito",
            invested: 1500000,
            available: 1620000,
            commission: 12000,
            movements: []
          },
          {
            id: uid(),
            kind: "etf",
            name: "HCOL",
            invested: 800000,
            available: 760000,
            commission: 5000,
            movements: []
          }
        ],
        dividends: []
      })
    ];
    state.years = {
      [year]: {
        months: {
          "01": {
            notes: "Arranque de año.",
            notesByBank: {},
            incomes: [{ id: uid(), name: "Salario", amount: 4800000, bankId: bank1 }],
            debts: [
              { id: uid(), debtId: card, kind: "pago", amount: 600000, concept: "Cuota de enero", bankId: bank1, gmf: true },
              { id: uid(), debtId: loan, kind: "pago", amount: 450000, concept: "", bankId: bank1 }
            ],
            contributions: [
              { id: uid(), savingId: a, amount: 500000, kind: "aporte", concept: "Aporte mensual", bankId: bank1 }
            ],
            investments: [],
            transfers: [
              {
                id: uid(),
                fromBankId: bank1,
                toBankId: bank2,
                amount: 200000,
                concept: "Fondeo alta rentabilidad",
                investmentId: e,
                gmf: true
              }
            ],
            outflows: [
              { id: uid(), kind: "transferencia", amount: 1600000, concept: "Arriendo", bankId: bank1, gmf: true },
              { id: uid(), kind: "retiro", amount: 200000, concept: "Cajero del centro", bankId: bank1, gmf: true },
              { id: uid(), kind: "transferencia", amount: 150000, concept: "Mamá", bankId: bank1, gmf: true }
            ],
            cardRows: [
              { id: uid(), cardId: visa, kind: "compra", amount: 1200000, concept: "Audífonos", category: "otros", installments: 6, bankId: bank1, gmf: false },
              { id: uid(), cardId: visa, kind: "compra", amount: 820000, concept: "Mercado", category: "alimentacion", installments: 1, bankId: bank1, gmf: false },
              { id: uid(), cardId: visa, kind: "compra", amount: 58000, concept: "Café y cine", category: "ocio", installments: 1, bankId: bank1, gmf: false }
            ]
          },
          "02": {
            notes: "",
            notesByBank: {},
            incomes: [{ id: uid(), name: "Salario", amount: 4800000, bankId: bank1 }],
            debts: [
              { id: uid(), debtId: card, kind: "pago", amount: 600000, concept: "Cuota de febrero", bankId: bank1, gmf: true },
              { id: uid(), debtId: loan, kind: "pago", amount: 450000, concept: "", bankId: bank1 }
            ],
            contributions: [
              { id: uid(), savingId: b, amount: 150000, kind: "retiro", concept: "Gasolina", bankId: bank1 }
            ],
            investments: [
              { id: uid(), investmentId: e, amount: 150000, concept: "", bankId: bank2 }
            ],
            transfers: [
              { id: uid(), fromBankId: bank1, toBankId: bank2, amount: 300000, concept: "Pasar para el mes", investmentId: "", gmf: true },
              { id: uid(), fromBankId: bank1, toBankId: broker1, amount: 400000, concept: "Para comprar ETF", investmentId: c, gmf: false }
            ],
            outflows: [
              { id: uid(), kind: "transferencia", amount: 1600000, concept: "Arriendo", bankId: bank1, gmf: true }
            ],
            cardRows: [
              { id: uid(), cardId: visa, kind: "compra", amount: 790000, concept: "Mercado", category: "alimentacion", installments: 1, bankId: bank1, gmf: false },
              { id: uid(), cardId: visa, kind: "compra", amount: 38000, concept: "Domicilio", category: "alimentacion", installments: 1, bankId: bank1, gmf: false },
              { id: uid(), cardId: visa, kind: "pago", amount: 400000, concept: "Cuota de febrero", category: "otros", installments: 1, bankId: bank1, gmf: true }
            ]
          }
        }
      }
    };
    loadTreasury(exampleTreasury());
    render();
    Norte.toast("Cargamos un ejemplo para que explores.");
  }

  function exampleTreasury() {
    const cells = {
      "0:0": { v: "Presupuesto mensual", b: 1 },
      "2:0": { v: "Concepto", b: 1, bg: "slate" },
      "2:1": { v: "Valor", b: 1, bg: "slate", a: "right" },
      "2:2": { v: "% del salario", b: 1, bg: "slate", a: "right" },
      "3:0": { v: "Salario" },
      "3:1": { v: "4800000", f: "money" }
    };
    [["Arriendo", 1600000], ["Mercado", 820000], ["Servicios", 350000], ["Transporte", 280000]].forEach(([concept, amount], index) => {
      const r = 4 + index;
      cells[`${r}:0`] = { v: concept };
      cells[`${r}:1`] = { v: String(amount), f: "money" };
      cells[`${r}:2`] = { v: `=B${r + 1}/$B$4`, f: "pct" };
    });
    cells["9:0"] = { v: "Total gastos", b: 1 };
    cells["9:1"] = { v: "=SUMA(B5:B8)", f: "money", b: 1 };
    cells["9:2"] = { v: "=B10/$B$4", f: "pct", b: 1 };
    cells["10:0"] = { v: "Te queda", b: 1, bg: "green" };
    cells["10:1"] = { v: "=B4-B10", f: "money", b: 1, bg: "green" };
    cells["10:2"] = { v: "=B11/$B$4", f: "pct", b: 1, bg: "green" };
    return { sheets: [{ name: "Presupuesto", cells, widths: { 0: 190, 1: 140, 2: 130 } }] };
  }

  document.querySelectorAll(".overview-tabbar [data-tab]").forEach((button) => {
    button.addEventListener("click", () => setTab(button.dataset.tab));
  });
  document.querySelectorAll("#onboarding [data-go]").forEach((button) => {
    button.addEventListener("click", () => {
      const go = button.dataset.go;
      if (go === "banks") addBankEntry("banco");
      else setTab(go);
    });
  });
  nameInput.addEventListener("input", () => { state.profile.name = nameInput.value; });
  notesInput.addEventListener("input", () => {
    const entry = currentMonth();
    if (!entry) return;
    const active = activeBankId();
    if (active === null) {
      entry.notes = notesInput.value;
      return;
    }
    if (!entry.notesByBank) entry.notesByBank = {};
    entry.notesByBank[active] = notesInput.value;
  });
  // Crea un banco o un broker nuevo y abre la ventana para ponerle nombre
  function addBankEntry(kind) {
    state.banks.push(normalizeBank({ kind, name: kind === "broker" ? "Nuevo broker" : "Nuevo banco" }));
    renderBanksModal();
    syncSideContext();
    if (!banksModal.open) banksModal.showModal();
    focusLastBank(kind);
  }
  document.getElementById("add-bank").addEventListener("click", () => addBankEntry("banco"));
  document.getElementById("add-broker").addEventListener("click", () => addBankEntry("broker"));
  banksModal.addEventListener("close", () => render());
  function openBanksModal() {
    renderBanksModal();
    if (!banksModal.open) banksModal.showModal();
  }

  // ---- Años: agregar cualquiera (también uno que ya pasó) o eliminar uno ya agregado ----
  const yearsModal = document.getElementById("years-modal");
  const YEAR_MIN = 1990;
  const YEAR_MAX = 2100;
  let yearToDelete = null;

  function yearRowCount(year) {
    const data = state.years[String(year)];
    if (!data) return 0;
    return Object.values(data.months || {}).filter((entry) =>
      ["incomes", "debts", "contributions", "investments", "transfers", "outflows", "cardRows"].some((field) => (entry[field] || []).length)
    ).length;
  }

  function showYearError(message) {
    const box = document.getElementById("year-error");
    if (!box) return;
    box.textContent = message || "";
    box.hidden = !message;
  }

  function addYear(raw) {
    const year = Number.parseInt(raw, 10);
    if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) {
      showYearError(`Escribe un año entre ${YEAR_MIN} y ${YEAR_MAX}.`);
      return false;
    }
    if (userYears().includes(year)) {
      showYearError(`El ${year} ya está agregado.`);
      return false;
    }
    showYearError("");
    ensureYear(year);
    yearToDelete = null;
    renderYearsModal();
    syncSideContext();
    Norte.toast(`Agregaste el ${year}.`);
    return true;
  }

  function deleteYear(year) {
    const years = userYears();
    if (years.length <= 1) return;
    const rest = years.filter((item) => item !== year);
    if (state.viewYear === year) {
      state.viewYear = rest.reduce((best, item) => (Math.abs(item - year) < Math.abs(best - year) ? item : best), rest[0]);
      ensureYear(state.viewYear);
    }
    delete state.years[String(year)];
    if (state.openMonth && state.openMonth.year === year) {
      state.openMonth = null;
      state.tab = "meses";
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    }
    yearToDelete = null;
    renderYearsModal();
    render();
    Norte.toast(`Eliminaste el ${year}.`);
  }

  function renderYearsModal() {
    const box = document.getElementById("years-list");
    if (!box) return;
    box.replaceChildren();
    const years = userYears();
    years.forEach((year) => {
      const rows = yearRowCount(year);
      const card = document.createElement("article");
      card.className = "saving-card year-card";
      const info = document.createElement("div");
      info.className = "year-info";
      const title = document.createElement("strong");
      title.textContent = String(year);
      if (year === state.viewYear) {
        title.appendChild(Object.assign(document.createElement("span"), { className: "badge", textContent: "Estás viendo" }));
      }
      info.append(
        title,
        Object.assign(document.createElement("span"), {
          className: "faint",
          textContent: rows ? `${rows} ${rows === 1 ? "mes con movimientos" : "meses con movimientos"}` : "Sin movimientos"
        })
      );
      const actions = document.createElement("div");
      actions.className = "year-actions";
      if (year !== state.viewYear) {
        const view = document.createElement("button");
        view.type = "button";
        view.className = "btn btn-sm btn-outline";
        view.textContent = "Ver";
        view.addEventListener("click", () => {
          yearsModal.close();
          selectYear(year);
        });
        actions.appendChild(view);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-sm btn-ghost year-delete";
      if (years.length <= 1) {
        remove.disabled = true;
        remove.textContent = "Eliminar";
        remove.title = "Debe quedar al menos un año";
      } else if (yearToDelete === year) {
        remove.classList.add("is-confirm");
        remove.textContent = rows ? `Confirmar: se borran ${rows} ${rows === 1 ? "mes" : "meses"}` : "Confirmar";
        remove.addEventListener("click", () => deleteYear(year));
      } else {
        remove.textContent = "Eliminar";
        remove.addEventListener("click", () => {
          if (!rows) {
            deleteYear(year);
            return;
          }
          yearToDelete = year;
          renderYearsModal();
        });
      }
      actions.appendChild(remove);
      card.append(info, actions);
      if (yearToDelete === year && years.length > 1) {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "btn btn-sm btn-ghost";
        cancel.textContent = "Cancelar";
        cancel.addEventListener("click", () => {
          yearToDelete = null;
          renderYearsModal();
        });
        actions.appendChild(cancel);
      }
      box.appendChild(card);
    });
  }

  function openYearsModal() {
    yearToDelete = null;
    showYearError("");
    const input = document.getElementById("year-new");
    if (input) input.value = "";
    renderYearsModal();
    if (!yearsModal.open) yearsModal.showModal();
  }

  document.getElementById("year-add-btn").addEventListener("click", () => {
    const input = document.getElementById("year-new");
    if (addYear(input.value)) input.value = "";
    input.focus();
  });
  document.getElementById("year-new").addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    document.getElementById("year-add-btn").click();
  });
  yearsModal.addEventListener("close", () => {
    yearToDelete = null;
    render();
  });

  const POT_COPY = {
    saving: {
      title: "Nuevo ahorro",
      option: "+ Crear ahorro nuevo",
      placeholder: "Ej. Fondo de emergencia",
      amount: "Lo que ya tienes ahorrado",
      fallback: "Nuevo ahorro",
      note: "La meta y los demás detalles los puedes cambiar en Resumen."
    },
    investment: {
      title: "Nueva inversión",
      option: "+ Crear inversión nueva",
      placeholder: "Ej. CDT 90 días",
      amount: "Lo que ya tienes invertido",
      fallback: "Nueva inversión",
      note: "La tasa, el plazo y los demás detalles los completas al abrirla desde Resumen."
    },
    debt: {
      title: "Nueva deuda",
      option: "+ Crear deuda nueva",
      placeholder: "Ej. Crédito de libre inversión",
      amount: "Lo que debes hoy",
      fallback: "Nueva deuda",
      note: "Cada pago que anotes en el mes baja lo que debes."
    },
    card: {
      title: "Nueva tarjeta de crédito",
      option: "+ Crear tarjeta nueva",
      placeholder: "Ej. Visa Gold",
      amount: "Lo que debes hoy en la tarjeta",
      fallback: "Nueva tarjeta",
      note: "El cupo y los demás detalles los puedes cambiar en Resumen."
    }
  };
  const potModal = document.getElementById("pot-modal");
  const potName = document.getElementById("pot-name");
  const potAmount = document.getElementById("pot-amount");
  const potTypeBox = document.getElementById("pot-type");
  const potAmountField = document.getElementById("pot-amount-field");
  const potPending = { kind: "saving", bankId: "", type: "alta_rentabilidad", done: null };

  function syncPotAmount() {
    potAmountField.hidden = potPending.kind === "investment" && isPositionType(potPending.type);
  }

  function createOption(kind, bankId, onCreate) {
    return { label: POT_COPY[kind].option, action: () => openPotModal(kind, bankId, onCreate) };
  }

  function openPotModal(kind, bankId, onCreate) {
    const copy = POT_COPY[kind];
    potPending.kind = kind;
    potPending.bankId = bankId || "";
    potPending.done = onCreate;
    document.getElementById("pot-modal-title").textContent = copy.title;
    document.getElementById("pot-modal-desc").textContent = `Se crea en ${bankName(bankId)} y también aparece en Resumen.`;
    document.getElementById("pot-amount-label").textContent = copy.amount;
    document.getElementById("pot-modal-note").textContent = copy.note;
    potName.value = "";
    potName.placeholder = copy.placeholder;
    potAmount.value = "";
    document.getElementById("pot-type-field").hidden = kind !== "investment";
    if (kind === "investment") {
      potTypeBox.replaceChildren(makeSelect(potPending.type, INVEST_TYPES.map((type) => ({ value: type.id, label: type.label })), (value) => {
        potPending.type = value;
        syncPotAmount();
      }));
    }
    syncPotAmount();
    if (typeof potModal.showModal === "function") potModal.showModal();
    potName.focus();
  }

  function createPot() {
    const { kind, bankId, type } = potPending;
    const done = potPending.done;
    potPending.done = null;
    const name = potName.value.trim() || POT_COPY[kind].fallback;
    const parsed = Number.parseFloat(potAmount.value);
    const amount = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    let item;
    if (kind === "saving") {
      item = normalizeSaving({ id: uid(), name, target: 0, bankId, initialAmount: amount });
      state.savings.push(item);
    } else if (kind === "investment") {
      const opened = state.openMonth || { year: state.viewYear, month: monthKey(now.getMonth()) };
      item = normalizeInvestment({
        id: uid(),
        name,
        type,
        bankId,
        initialAmount: isPositionType(type) ? 0 : amount,
        openYear: opened.year,
        openMonth: opened.month,
        taxPct: DEFAULT_TAX_PCT,
        holdings: []
      });
      state.investments.push(item);
    } else if (kind === "card") {
      item = normalizeCard({ id: uid(), name, bankId, initialAmount: amount });
      state.cards.push(item);
    } else {
      item = normalizeDebt({ id: uid(), name, bankId, initialAmount: amount });
      state.debts.push(item);
    }
    if (potModal.open) potModal.close();
    if (done) done(item);
    Norte.toast(`Creamos «${name}» en ${bankName(bankId)}.`);
  }

  function addMonthRow(kind, potId) {
    const entry = currentMonth();
    const bankId = activeBankId();
    if (kind === "saving") {
      entry.contributions.push({ id: uid(), savingId: potId, amount: 0, kind: "aporte", concept: "", bankId, gmf: false });
      renderContribs();
    } else if (kind === "investment") {
      entry.investments.push({ id: uid(), investmentId: potId, amount: 0, concept: "", bankId, gmf: false });
      renderPlacements();
    } else if (kind === "card") {
      entry.cardRows.push({ id: uid(), cardId: potId, kind: "compra", amount: 0, concept: "", category: "otros", installments: 1, bankId, gmf: false });
      renderCardRows();
    } else {
      entry.debts.push({ id: uid(), debtId: potId, kind: "pago", amount: 0, concept: "", bankId, gmf: false });
      renderDebtRows();
    }
    renderMonthTotals();
  }

  function startMonthRow(kind) {
    if (monthRequiresBank()) {
      Norte.toast("Selecciona un banco antes de anotar el mes.", "error");
      return;
    }
    const source = kind === "saving"
      ? state.savings
      : kind === "investment"
        ? state.investments
        : kind === "card" ? state.cards : state.debts;
    const bankId = activeBankId();
    const pots = source.filter((item) => (item.bankId || "") === bankId);
    if (!pots.length) {
      openPotModal(kind, bankId, (pot) => addMonthRow(kind, pot.id));
      return;
    }
    addMonthRow(kind, pots[0].id);
  }

  document.getElementById("pot-form").addEventListener("submit", (event) => {
    event.preventDefault();
    createPot();
  });
  document.getElementById("pot-cancel").addEventListener("click", () => {
    potPending.done = null;
    potModal.close();
  });
  potModal.addEventListener("close", () => {
    potPending.done = null;
  });

  function focusLastBank(kind) {
    const inputs = document.querySelectorAll(kind === "broker" ? "#brokers-list input" : "#banks-list input");
    const last = inputs[inputs.length - 1];
    if (!last) return;
    last.focus();
    last.select();
    last.scrollIntoView({ block: "nearest" });
  }
  document.getElementById("add-saving").addEventListener("click", () => {
    state.savings.push({
      id: uid(),
      name: "Nuevo ahorro",
      target: 0,
      bankId: defaultBankId(true),
      initialAmount: 0
    });
    overviewSection = "savings";
    render();
  });
  document.getElementById("add-invest").addEventListener("click", () => {
    const pot = normalizeInvestment({
      id: uid(),
      name: "Nueva inversión",
      type: "bolsa",
      bankId: defaultBankId(),
      initialAmount: 0,
      openYear: state.viewYear,
      openMonth: monthKey(now.getMonth()),
      taxPct: DEFAULT_TAX_PCT,
      holdings: []
    });
    state.investments.push(pot);
    openInvest(pot.id);
  });
  document.getElementById("add-debt").addEventListener("click", () => {
    const debt = normalizeDebt({ name: "Nueva deuda", bankId: defaultBankId(true), initialAmount: 0 });
    state.debts.push(debt);
    state.expandedDebtId = debt.id;
    overviewSection = "debts";
    render();
  });
  document.getElementById("add-card").addEventListener("click", () => {
    const card = normalizeCard({ name: "Nueva tarjeta", bankId: defaultBankId(true) });
    state.cards.push(card);
    state.expandedCardId = card.id;
    overviewSection = "cards";
    render();
  });
  document.getElementById("toggle-cards-layout").addEventListener("click", () => {
    state.cardsLayout = state.cardsLayout === "compact" ? "full" : "compact";
    state.expandedCardId = null;
    renderCards();
  });
  document.getElementById("toggle-debts-layout").addEventListener("click", () => {
    state.debtsLayout = state.debtsLayout === "compact" ? "full" : "compact";
    state.expandedDebtId = null;
    renderDebts();
  });
  document.getElementById("toggle-savings-layout").addEventListener("click", () => {
    state.savingsLayout = state.savingsLayout === "compact" ? "full" : "compact";
    state.expandedSavingId = null;
    renderSavings();
  });
  document.getElementById("toggle-flow-charts").addEventListener("click", () => {
    state.flowChartsOpen = !state.flowChartsOpen;
    syncFlowCharts(true);
  });
  document.getElementById("btn-month-invoice").addEventListener("click", () => {
    if (!state.openMonth) return;
    if (monthRequiresBank()) {
      Norte.toast("Selecciona un banco para ver la factura del mes.", "error");
      return;
    }
    openMonthInvoice(state.openMonth.year, state.openMonth.month);
  });
  document.getElementById("add-asset").addEventListener("click", () => {
    state.assets.push(normalizeAsset({ name: "Nuevo bien", kind: "vehiculo", value: 0 }));
    if (state.bankFilter !== "none" && state.bankFilter !== "all") state.bankFilter = "none";
    render();
    setTab("patrimonio");
  });
  document.getElementById("add-account").addEventListener("click", () => {
    state.accounts.push(normalizeAccount({
      id: uid(),
      name: "Nueva cuenta",
      bankId: defaultBankId(true),
      type: "ahorros",
      openingBalance: 0,
      openingYear: state.viewYear,
      openingMonth: monthKey(now.getMonth())
    }));
    renderPatrimonio();
  });
  const usdInput = document.getElementById("usd-rate");
  if (usdInput) {
    usdInput.addEventListener("input", () => {
      const parsed = Number.parseFloat(usdInput.value);
      state.usdRate = Number.isFinite(parsed) ? parsed : 0;
      if (!state.openMonth && !state.openInvestId) renderOverview();
      else if (state.openInvestId) {
        const pot = state.investments.find((item) => item.id === state.openInvestId);
        if (pot) updateInvestSide(pot);
      }
    });
  }
  document.getElementById("add-transfer").addEventListener("click", () => {
    if (monthRequiresBank()) {
      Norte.toast("Selecciona un banco antes de anotar el mes.", "error");
      return;
    }
    const active = activeBankId();
    const other = state.banks.find((b) => b.id !== active);
    const entry = currentMonth();
    if (!Array.isArray(entry.transfers)) entry.transfers = [];
    entry.transfers.push({
      id: uid(),
      fromBankId: active || "",
      toBankId: other ? other.id : "",
      amount: 0,
      concept: "",
      investmentId: ""
    });
    renderTransfers();
    renderMonthTotals();
  });
  document.getElementById("add-income").addEventListener("click", () => {
    if (monthRequiresBank()) {
      Norte.toast("Selecciona un banco antes de anotar el mes.", "error");
      return;
    }
    currentMonth().incomes.push({ id: uid(), name: "", amount: 0, bankId: activeBankId() });
    renderIncomes();
  });
  document.getElementById("add-outflow").addEventListener("click", () => {
    if (monthRequiresBank()) {
      Norte.toast("Selecciona un banco antes de anotar el mes.", "error");
      return;
    }
    currentMonth().outflows.push({ id: uid(), kind: "transferencia", amount: 0, concept: "", bankId: activeBankId(), gmf: false });
    renderOutflows();
    renderMonthTotals();
  });
  document.getElementById("add-card-row").addEventListener("click", () => startMonthRow("card"));
  document.getElementById("add-debt-row").addEventListener("click", () => startMonthRow("debt"));
  document.getElementById("add-contrib").addEventListener("click", () => startMonthRow("saving"));
  document.getElementById("add-placement").addEventListener("click", () => startMonthRow("investment"));
  document.getElementById("btn-back").addEventListener("click", closeMonth);
  document.getElementById("month-prev").addEventListener("click", () => shiftMonth(-1));
  document.getElementById("month-next").addEventListener("click", () => shiftMonth(1));
  const printBtn = document.getElementById("btn-print-invoice");
  if (printBtn) printBtn.addEventListener("click", () => window.print());
  document.getElementById("btn-back-invest").addEventListener("click", closeInvest);
  // Con la sesión iniciada, reemplazar todo (ejemplo o archivo) pisaría lo guardado en la cuenta: se pide confirmar.
  let replaceGuard = null;
  function guardedApply(data) {
    if (replaceGuard && !replaceGuard()) throw new Error("Carga cancelada. Tus datos no cambiaron.");
    applySnapshot(data);
  }
  document.getElementById("btn-ejemplo").addEventListener("click", () => {
    if (replaceGuard && !replaceGuard()) return;
    loadExample();
  });
  document.getElementById("btn-guardar").addEventListener("click", () => {
    Norte.downloadSnapshot(FEATURE, snapshot());
  });
  Norte.bindFileInput(document.getElementById("file-input"), FEATURE, guardedApply);
  document.getElementById("btn-cargar").addEventListener("click", () => {
    document.getElementById("file-input").click();
  });
  Norte.enableDrop(document.body, FEATURE, guardedApply);
  window.addEventListener("hashchange", () => {
    const hash = readHash();
    const tab = readTabHash();
    if (hash) openMonth(hash.year, hash.month);
    else if (tab) goTab(tab);
    else {
      state.openMonth = null;
      render();
    }
  });
  // Los accesos del menú lateral cambian de pestaña sin recargar, esté donde esté la persona
  document.addEventListener("click", (event) => {
    const link = event.target.closest && event.target.closest("[data-side-tab]");
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) return;
    const tab = SIDE_TABS[link.dataset.sideTab];
    if (!tab) return;
    event.preventDefault();
    history.replaceState(null, "", `${location.pathname}${location.search}#${link.dataset.sideTab}`);
    goTab(tab);
    if (Norte.closeSide) Norte.closeSide();
  });

  ensureYear(state.viewYear);
  const initialTab = readTabHash();
  if (initialTab) state.tab = initialTab;
  const initial = readHash();
  if (initial) {
    state.viewYear = initial.year;
    state.openMonth = initial;
    getMonth(initial.year, initial.month, true);
  }
  render();

  // Punto de enlace para el inicio de sesión opcional (nube.js). Sin él, la página funciona igual.
  window.FinanzasApi = Object.freeze({
    snapshot,
    applySnapshot,
    setReplaceGuard(fn) {
      replaceGuard = typeof fn === "function" ? fn : null;
    }
  });
})();
