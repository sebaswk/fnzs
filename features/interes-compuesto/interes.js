(() => {
  const FEATURE = "inversiones";
  const PRESETS = {
    USD: [
      { id: "us", label: "EE. UU. 2,5%", value: 2.5, hint: "Promedio de largo plazo en Estados Unidos. No es un dato en vivo." },
      { id: "eu", label: "Eurozona 2,0%", value: 2, hint: "Promedio de largo plazo en la Eurozona. No es un dato en vivo." },
      { id: "custom", label: "Otra", value: null, hint: "Escribe la inflación anual que quieras usar." }
    ],
    COP: [
      { id: "co", label: "Colombia 5,5%", value: 5.5, hint: "Promedio de largo plazo en Colombia. No es un dato en vivo." },
      { id: "custom", label: "Otra", value: null, hint: "Escribe la inflación anual que quieras usar." }
    ]
  };

  const state = {
    currency: "USD",
    USD: {
      principal: 2500,
      monthly: 300,
      rate: 8,
      years: 12,
      inflation: 2.5,
      preset: "us",
      changes: []
    },
    COP: {
      principal: 8000000,
      monthly: 400000,
      rate: 11,
      years: 10,
      inflation: 5.5,
      preset: "co",
      changes: []
    }
  };

  const form = document.getElementById("calc-form");
  const fields = {
    principal: document.getElementById("principal"),
    monthly: document.getElementById("monthly"),
    rate: document.getElementById("rate"),
    years: document.getElementById("years"),
    inflation: document.getElementById("inflation")
  };
  const presetBox = document.getElementById("inflation-presets");
  const hint = document.getElementById("inflation-hint");
  const metrics = document.getElementById("metrics");
  const yearBody = document.getElementById("year-body");
  const chart = document.getElementById("chart");
  const tabUsd = document.getElementById("tab-usd");
  const tabCop = document.getElementById("tab-cop");
  const changesBox = document.getElementById("changes");
  const addChangeBtn = document.getElementById("add-change");
  const thMonthly = document.getElementById("th-monthly");

  function current() {
    return state[state.currency];
  }

  function readNumber(input) {
    const value = Number.parseFloat(input.value);
    return Number.isFinite(value) ? value : 0;
  }

  function newId() {
    return Math.random().toString(36).slice(2, 10);
  }

  function normalizeChanges(list) {
    if (!Array.isArray(list)) return [];
    return list.map((change) => ({
      id: change.id || newId(),
      type: change.type === "once" ? "once" : "monthly",
      amount: Math.max(0, Number(change.amount) || 0),
      year: Math.max(1, Math.round(Number(change.year)) || 1),
      month: Math.min(12, Math.max(1, Math.round(Number(change.month)) || 1))
    }));
  }

  // Cambios de aporte: no están siempre; aparecen cuando agregas uno
  const CHANGE_TYPES = [
    { id: "monthly", label: "Nuevo aporte mensual" },
    { id: "once", label: "Aporte único" }
  ];
  let notePainters = [];

  function paintChangeNotes() {
    notePainters.forEach((paint) => paint());
  }

  function renderChanges() {
    const data = current();
    const list = data.changes;
    changesBox.replaceChildren();
    notePainters = [];
    changesBox.hidden = !list.length;
    addChangeBtn.textContent = list.length ? "+ Agregar otro cambio" : "+ Cambiar el aporte más adelante";

    list.forEach((change, index) => {
      const card = document.createElement("div");
      card.className = "change-card";

      const top = document.createElement("div");
      top.className = "change-top";
      const types = document.createElement("div");
      types.className = "chip-row";
      types.setAttribute("role", "group");
      types.setAttribute("aria-label", "Tipo de cambio");
      CHANGE_TYPES.forEach((type) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `chip${change.type === type.id ? " is-active" : ""}`;
        chip.textContent = type.label;
        chip.setAttribute("aria-pressed", String(change.type === type.id));
        chip.addEventListener("click", () => {
          change.type = type.id;
          renderChanges();
          render();
        });
        types.appendChild(chip);
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-btn";
      remove.setAttribute("aria-label", "Quitar este cambio");
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        data.changes.splice(index, 1);
        renderChanges();
        render();
      });
      top.append(types, remove);

      const numberField = (labelText, value, suffix, attrs, onInput) => {
        const field = document.createElement("div");
        field.className = "field";
        const id = `change-${change.id}-${suffix}`;
        const label = document.createElement("label");
        label.htmlFor = id;
        label.textContent = labelText;
        const wrap = document.createElement("div");
        wrap.className = "input-suffix";
        const input = document.createElement("input");
        input.id = id;
        input.type = "number";
        input.inputMode = attrs.inputMode || "decimal";
        input.min = attrs.min;
        if (attrs.max) input.max = attrs.max;
        input.step = attrs.step;
        input.value = value;
        input.addEventListener("input", () => onInput(input));
        const unit = document.createElement("em");
        unit.textContent = suffix === "amount" ? state.currency : suffix === "year" ? "año" : "mes";
        wrap.append(input, unit);
        field.append(label, wrap);
        return field;
      };

      const once = change.type === "once";
      const amountField = numberField(
        once ? "Cuánto aportas esa vez" : "Cuánto aportarás cada mes",
        change.amount,
        "amount",
        { min: "0", step: "any" },
        (input) => {
          change.amount = Math.max(0, readNumber(input));
          render();
        }
      );
      const pair = document.createElement("div");
      pair.className = "field-pair";
      pair.append(
        numberField(once ? "En el año" : "Desde el año", change.year, "year", { min: "1", max: "50", step: "1", inputMode: "numeric" }, (input) => {
          change.year = Math.max(1, Math.round(readNumber(input)) || 1);
          paintChangeNotes();
          render();
        }),
        numberField("Del mes", change.month, "month", { min: "1", max: "12", step: "1", inputMode: "numeric" }, (input) => {
          change.month = Math.min(12, Math.max(1, Math.round(readNumber(input)) || 1));
          render();
        })
      );

      const note = document.createElement("p");
      note.className = "hint change-note";
      const paintNote = () => {
        const years = Math.max(1, Math.round(current().years));
        note.hidden = change.year <= years;
        note.textContent = `El año ${change.year} queda fuera de tus ${years} ${years === 1 ? "año" : "años"}: este cambio no se cuenta.`;
      };
      notePainters.push(paintNote);
      paintNote();

      card.append(top, amountField, pair, note);
      changesBox.appendChild(card);
    });
  }

  function syncFormFromState() {
    const data = current();
    Object.keys(fields).forEach((key) => {
      fields[key].value = data[key];
    });
    document.getElementById("principal-suffix").textContent = state.currency;
    document.getElementById("monthly-suffix").textContent = state.currency;
    renderPresets();
    renderChanges();
  }

  function syncStateFromForm() {
    const data = current();
    data.principal = readNumber(fields.principal);
    data.monthly = readNumber(fields.monthly);
    data.rate = readNumber(fields.rate);
    data.years = Math.max(1, Math.round(readNumber(fields.years)));
    data.inflation = readNumber(fields.inflation);
    const preset = PRESETS[state.currency].find((item) => item.id === data.preset);
    if (preset && preset.value !== null && Math.abs(preset.value - data.inflation) > 0.001) {
      data.preset = "custom";
    }
    renderPresets();
  }

  function renderPresets() {
    const data = current();
    presetBox.replaceChildren();
    PRESETS[state.currency].forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `chip${data.preset === item.id ? " is-active" : ""}`;
      button.textContent = item.label;
      button.addEventListener("click", () => {
        data.preset = item.id;
        if (item.value !== null) {
          data.inflation = item.value;
          fields.inflation.value = item.value;
        }
        hint.textContent = item.hint;
        renderPresets();
        render();
      });
      presetBox.appendChild(button);
    });
    const active = PRESETS[state.currency].find((item) => item.id === data.preset) || PRESETS[state.currency].at(-1);
    hint.textContent = active.hint;
  }

  // Cambios de aporte que caen dentro del plazo, ordenados por el mes en que empiezan
  function activeChanges(data) {
    const months = Math.max(1, Math.round(data.years)) * 12;
    return (data.changes || [])
      .map((change) => ({
        type: change.type,
        amount: Number(change.amount) || 0,
        month: (change.year - 1) * 12 + change.month
      }))
      .filter((change) => change.month >= 1 && change.month <= months)
      .sort((a, b) => a.month - b.month);
  }

  function project(data) {
    const months = Math.max(1, Math.round(data.years)) * 12;
    const monthlyRate = (data.rate || 0) / 100 / 12;
    const inflation = (data.inflation || 0) / 100;
    const changes = activeChanges(data);
    let balance = data.principal || 0;
    let monthly = data.monthly || 0;
    let contributed = data.principal || 0;
    const points = [{
      month: 0,
      year: 0,
      nominal: balance,
      real: balance,
      contributed,
      monthly,
      interest: 0,
      monthInterest: 0,
      realMonthInterest: 0
    }];

    for (let month = 1; month <= months; month += 1) {
      // Un cambio empieza en su mes: el aporte mensual nuevo rige desde ese mes y el aporte único entra ese mes
      let extra = 0;
      changes.forEach((change) => {
        if (change.month !== month) return;
        if (change.type === "once") extra += change.amount;
        else monthly = change.amount;
      });
      const monthInterest = balance * monthlyRate;
      balance += monthInterest + monthly + extra;
      contributed += monthly + extra;
      const yearsElapsed = month / 12;
      const real = inflation > 0 ? balance / (1 + inflation) ** yearsElapsed : balance;
      const deflator = (1 + inflation) ** yearsElapsed || 1;
      points.push({
        month,
        year: month / 12,
        nominal: balance,
        real,
        contributed,
        monthly,
        interest: balance - contributed,
        monthInterest,
        realMonthInterest: monthInterest / deflator
      });
    }
    return points;
  }

  function yearlyRows(points) {
    return points.filter((point) => point.month > 0 && point.month % 12 === 0);
  }

  function metric(label, value, sub, extraClass, hero) {
    const article = document.createElement("article");
    article.className = `metric${hero ? " is-hero" : ""}`;
    const k = document.createElement("div");
    k.className = "label";
    k.textContent = label;
    const strong = document.createElement("strong");
    if (extraClass) strong.className = extraClass;
    strong.textContent = value;
    article.append(k, strong);
    if (sub) {
      const p = document.createElement("p");
      p.className = "sub";
      p.textContent = sub;
      article.appendChild(p);
    }
    return article;
  }

  function render() {
    const currency = state.currency;
    const data = current();
    const points = project(data);
    const last = points.at(-1);
    const money = (value) => Norte.formatMoney(value, currency);
    const compact = (value) => `${value < 0 ? "−" : ""}$${Norte.formatCompact(Math.abs(value), currency)}`;
    const nominalEffective = (1 + (data.rate || 0) / 100 / 12) ** 12 - 1;
    const realAnnual = ((1 + nominalEffective) / (1 + (data.inflation || 0) / 100) - 1) * 100;
    const years = Math.max(1, Math.round(data.years));
    document.getElementById("chart-caption").textContent =
      `Lo que aportas y lo que ganas en intereses, año por año. Descontando la inflación, tu dinero crece cerca de ${Norte.formatPct(realAnnual)} al año.`;

    metrics.replaceChildren(
      metric(
        `Tendrás en ${years} ${years === 1 ? "año" : "años"}`,
        money(last.nominal),
        `Aportaste ${money(last.contributed)} y ganaste ${money(last.interest)} en intereses.`,
        "",
        true
      ),
      metric("En dinero de hoy", money(last.real), `Lo que podrías comprar con ese dinero, con inflación de ${Norte.formatPct(data.inflation)} al año.`),
      metric("Intereses ganados", money(last.interest), `Unos ${money(last.interest / (years * 12))} al mes en promedio.`, "positive"),
      metric("Ganancia del último mes", money(last.monthInterest), `En dinero de hoy: ${money(Math.max(last.realMonthInterest, 0))}.`)
    );

    const rows = yearlyRows(points);
    NorteCharts.columns(chart, {
      labels: rows.map((_, index) => `Año ${index + 1}`),
      series: [
        { name: "Lo que aportaste", color: "#6c9eff", values: rows.map((row) => row.contributed), stack: "valor" },
        { name: "Intereses ganados", color: "#3fd49a", values: rows.map((row) => Math.max(0, row.interest)), stack: "valor" }
      ],
      lines: [
        { name: "En dinero de hoy", color: "#f3b65b", values: rows.map((row) => row.real), dashed: true }
      ],
      format: money,
      formatAxis: compact,
      title: "Crecimiento del dinero por año",
      tipRows: (i) => [
        { name: "Lo que aportaste", color: "#6c9eff", value: money(rows[i].contributed) },
        { name: "Intereses ganados", color: "#3fd49a", value: money(rows[i].interest) },
        { name: "Valor total", value: money(rows[i].nominal), total: true },
        { name: "En dinero de hoy", color: "#f3b65b", value: money(rows[i].real) }
      ]
    });

    // Si el aporte cambia en el tiempo, la tabla muestra cuánto aportabas cada mes al cerrar cada año
    const showMonthly = activeChanges(data).some((change) => change.type === "monthly");
    if (thMonthly) thMonthly.hidden = !showMonthly;
    yearBody.replaceChildren();
    rows.forEach((row, index) => {
      const tr = document.createElement("tr");
      const cells = [
        `Año ${index + 1}`,
        ...(showMonthly ? [money(row.monthly)] : []),
        money(row.contributed),
        money(row.interest),
        money(row.nominal),
        money(row.real)
      ];
      cells.forEach((text, cellIndex) => {
        const td = document.createElement("td");
        td.textContent = text;
        if (cellIndex === 0) td.style.textAlign = "left";
        tr.appendChild(td);
      });
      yearBody.appendChild(tr);
    });
  }

  function setCurrency(currency) {
    state.currency = currency;
    tabUsd.classList.toggle("is-active", currency === "USD");
    tabCop.classList.toggle("is-active", currency === "COP");
    tabUsd.setAttribute("aria-selected", String(currency === "USD"));
    tabCop.setAttribute("aria-selected", String(currency === "COP"));
    syncFormFromState();
    render();
  }

  function snapshot() {
    return {
      currency: state.currency,
      USD: { ...state.USD, changes: state.USD.changes.map((change) => ({ ...change })) },
      COP: { ...state.COP, changes: state.COP.changes.map((change) => ({ ...change })) }
    };
  }

  function applySnapshot(data) {
    if (!data) return;
    // Los archivos guardados antes de existir los cambios de aporte no los traen: quedan sin cambios
    if (data.USD) Object.assign(state.USD, data.USD, { changes: normalizeChanges(data.USD.changes) });
    if (data.COP) Object.assign(state.COP, data.COP, { changes: normalizeChanges(data.COP.changes) });
    if (data.currency === "USD" || data.currency === "COP") {
      setCurrency(data.currency);
    } else {
      syncFormFromState();
      render();
    }
  }

  tabUsd.addEventListener("click", () => setCurrency("USD"));
  tabCop.addEventListener("click", () => setCurrency("COP"));
  // Lo que se escribe en un cambio de aporte lo maneja el propio cambio
  changesBox.addEventListener("input", (event) => event.stopPropagation());
  form.addEventListener("input", () => {
    syncStateFromForm();
    paintChangeNotes();
    render();
  });
  addChangeBtn.addEventListener("click", () => {
    const data = current();
    const years = Math.max(1, Math.round(data.years));
    const last = data.changes.at(-1);
    data.changes.push({
      id: newId(),
      type: "monthly",
      amount: last && last.type === "monthly" ? last.amount : data.monthly,
      year: Math.min(years, last ? last.year + 1 : 2),
      month: 1
    });
    renderChanges();
    render();
    const inputs = changesBox.querySelectorAll("input");
    const first = inputs[inputs.length - 3];
    if (first) first.focus();
  });

  document.getElementById("btn-guardar").addEventListener("click", () => {
    Norte.downloadSnapshot(FEATURE, snapshot());
  });
  Norte.bindFileInput(document.getElementById("file-input"), FEATURE, applySnapshot);
  document.getElementById("btn-cargar").addEventListener("click", () => {
    document.getElementById("file-input").click();
  });
  Norte.enableDrop(document.body, FEATURE, applySnapshot);

  syncFormFromState();
  render();
})();
