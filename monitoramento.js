/* Página "Chuva dia a dia": chuva em cada estação no mês escolhido. */
(function () {
  "use strict";
  const O = window.OBS, D = O.D;
  if (!D) return;
  const { h, el, $, fmt, dataLonga, mediana, MESES } = O;
  // dia com o mês por extenso curto: "18/set" (e "18/set/2026" quando pedir o ano)
  const dataCurta = (iso, comAno) => `${iso.slice(8, 10)}/${MESES[+iso.slice(5, 7) - 1]}${comAno ? "/" + iso.slice(0, 4) : ""}`;

  // ⚠ FAIXAS PROVISÓRIAS, em mm por 24 horas: só descrevem a chuva, não são níveis de alerta.
  // Quando a Defesa Civil definir os níveis oficiais, troque só esta lista (limite superior de cada faixa).
  const FAIXAS = [
    { ate: 10, nome: "Fraca", cor: "var(--bom)", classe: "ok" },
    { ate: 30, nome: "Moderada", cor: "var(--primaria)", classe: "info" },
    { ate: 60, nome: "Forte", cor: "#e0a800", classe: "parcial" },
    { ate: 100, nome: "Muito forte", cor: "var(--serie-cemaden)", classe: "laranja" },
    { ate: Infinity, nome: "Extrema", cor: "var(--critico)", classe: "critico" },
  ];
  const faixaDe = (v) => FAIXAS.find((f) => v < f.ate);
  const nomeFaixa = (v) => (v > 0 ? faixaDe(v).nome : "Sem chuva");
  const textoFaixa = (f, i) => i === 0 ? `menos de ${f.ate} mm` : f.ate === Infinity ? `${FAIXAS[i - 1].ate} mm ou mais` : `${FAIXAS[i - 1].ate} a ${f.ate} mm`;

  const JANELAS = [[1, "1 dia"], [3, "72 h"], [7, "7 dias"], ["mes", "Mês inteiro"]];

  // ------------------------------------------------------------------ dia a dia por estação
  const porEstacao = {};                        // id -> { "2026-09-03": total }
  for (const [id, lista] of Object.entries(D.diario || {})) {
    porEstacao[id] = Object.fromEntries(lista.map(([dia, v]) => [dia, v]));
  }
  const todosDias = [...new Set(Object.values(D.diario || {}).flatMap((l) => l.map(([d]) => d)))].sort();
  if (!todosDias.length) { $("cartoes").textContent = "Sem dados diários."; return; }
  const medianaDia = (d) => {
    const v = O.medicao.map((e) => porEstacao[e.id]?.[d]).filter((x) => x != null);
    return v.length ? mediana(v) : null;
  };

  const pedido = new URLSearchParams(location.search).get("dia");   // ex.: monitoramento.html?dia=2026-09-18
  if (todosDias.includes(pedido)) O.trocarMes(pedido.slice(0, 7));
  let mes = O.mesAtual();
  let dias = todosDias.filter((d) => d.startsWith(mes));   // dias do mês escolhido
  const estado = { dia: dias.includes(pedido) ? pedido : dias.at(-1) ?? null, janela: "mes", comparar: [] };

  function textoSubtitulo() {
    $("subtitulo").textContent = `Quanto choveu em cada pluviômetro em ${O.nomeMesLongo(mes)}. ` +
      "Não é tempo real: os dados do CEMADEN chegam uma vez por mês e os do INMET, uma vez por ano.";
  }

  // ------------------------------------------------------------------ filtros
  const selDia = $("dia");
  function listarDias() {
    selDia.replaceChildren(...[...dias].reverse().map((d) => h("option", { value: d, text: dataCurta(d, true) })));
    selDia.value = estado.dia;
  }
  selDia.addEventListener("change", () => { estado.dia = selDia.value; desenhar(); });
  const botoesJanela = JANELAS.map(([n, t]) => {
    const b = h("button", { type: "button", "aria-pressed": String(n === estado.janela), text: t });
    b.addEventListener("click", () => {
      estado.janela = n;
      for (const x of botoesJanela) x.setAttribute("aria-pressed", String(x === b));
      desenhar();
    });
    return b;
  });
  // atalho: o dia mais chuvoso do período (chuva típica da cidade)
  let maisChuvoso = null;
  const atalho = h("button", { type: "button", class: "botao claro" });
  function acharMaisChuvoso() {
    maisChuvoso = dias.length ? dias.reduce((a, b) => ((medianaDia(b) ?? -1) > (medianaDia(a) ?? -1) ? b : a)) : null;
    atalho.hidden = !maisChuvoso;
    if (maisChuvoso) atalho.textContent = `Ir para o dia mais chuvoso (${dataCurta(maisChuvoso)})`;
  }
  atalho.addEventListener("click", () => {
    estado.dia = maisChuvoso; selDia.value = maisChuvoso;
    estado.janela = 1; botoesJanela.forEach((x, i) => x.setAttribute("aria-pressed", String(i === 0)));
    desenhar();
  });
  $("janela").replaceChildren(...botoesJanela);
  $("janela").parentElement.after(atalho);

  const diasDaJanela = () => {
    if (estado.janela === "mes") return dias.filter((d) => d <= estado.dia);
    // 72 h e 7 dias podem começar no mês anterior
    const fim = todosDias.indexOf(estado.dia);
    return todosDias.slice(Math.max(0, fim - estado.janela + 1), fim + 1);
  };
  /** Chuva de uma estação na janela que termina no dia escolhido. */
  function naJanela(id) {
    const janela = diasDaJanela();
    const vals = janela.map((d) => porEstacao[id]?.[d]);
    const medidos = vals.filter((v) => v != null);
    const ultimo = Object.keys(porEstacao[id] || {}).filter((d) => porEstacao[id][d] != null && d <= estado.dia).sort().at(-1);
    return { soma: medidos.length ? medidos.reduce((s, v) => s + v, 0) : null,
      completo: medidos.length === janela.length, faltam: janela.length - medidos.length, n: janela.length, ultimo };
  }
  const nomeJanela = () => estado.janela === 1 ? `em ${dataLonga(estado.dia)}`
    : estado.janela !== "mes" ? `nos ${estado.janela} dias até ${dataCurta(estado.dia)}`
    : estado.dia === dias.at(-1) ? `em ${O.nomeMesLongo(mes)}`
    : `de ${dataCurta(dias[0])} a ${dataCurta(estado.dia)}`;

  // ------------------------------------------------------------------ resumo do período (a conclusão vem primeiro)
  function resumo() {
    const e = O.estacaoAtual();
    const janela = diasDaJanela();
    const todas = O.medicao.map((x) => ({ e: x, ...naJanela(x.id) }));
    const completas = todas.filter((x) => x.soma != null && x.completo);
    const tipica = completas.length ? mediana(completas.map((x) => x.soma)) : null;
    const cartao = (rotulo, valor, unidade, detalhe) => h("div", { class: "cartao" }, [
      h("h3", { text: rotulo }),
      h("p", { class: "valor" }, [valor, unidade && valor !== "—" ? h("small", { text: unidade }) : null]),
      h("p", { class: "sec", text: detalhe }),
    ]);
    const maiorDia = (valorDe) => janela.reduce((m, d) => {
      const v = valorDe(d);
      return v != null && (!m || v > m.v) ? { d, v } : m;
    }, null);
    let cartoes;
    if (e) {
      const r = naJanela(e.id);
      const dia = maiorDia((d) => porEstacao[e.id]?.[d]);
      const dif = r.soma != null && r.completo && tipica ? Math.round((r.soma / tipica - 1) * 100) : null;
      cartoes = [
        cartao(`Chuva em ${e.nome}`, r.soma != null ? fmt(r.soma, 1) : "—", r.completo ? "mm" : "mm*", `Chuva ${nomeJanela()}`),
        cartao("Comparada à cidade", dif == null ? "—" : `${dif > 0 ? "+" : ""}${fmt(dif)}%`, null,
          tipica != null ? `chuva típica: ${fmt(tipica, 1)} mm` : "sem chuva típica neste período"),
        cartao("Dia mais chuvoso", dia ? fmt(dia.v, 1) : "—", "mm", dia ? dataLonga(dia.d) : "sem dias medidos"),
        cartao("Dias medidos", `${r.n - r.faltam} de ${r.n}`, null, r.ultimo ? `último dia com dado: ${dataCurta(r.ultimo)}` : "sem dado neste período"),
      ];
    } else {
      const mais = completas.length ? completas.reduce((a, b) => (b.soma > a.soma ? b : a)) : null;
      const dia = maiorDia(medianaDia);
      const choveu = (x, v) => x && v > 0;      // sem chuva no período não há "onde choveu mais"
      cartoes = [
        cartao("Chuva típica da cidade", tipica != null ? fmt(tipica, 1) : "—", "mm", `Chuva ${nomeJanela()}`),
        cartao("Onde choveu mais", choveu(mais, mais?.soma) ? fmt(mais.soma, 1) : "—", "mm",
          choveu(mais, mais?.soma) ? mais.e.nome : mais ? "sem chuva no período" : "nenhuma estação completa"),
        cartao("Dia mais chuvoso", choveu(dia, dia?.v) ? fmt(dia.v, 1) : "—", "mm",
          choveu(dia, dia?.v) ? `típica em ${dataLonga(dia.d)}` : dia ? "sem chuva no período" : "sem dias medidos"),
        cartao("Estações com dados", `${todas.filter((x) => x.soma != null).length} de ${O.medicao.length}`, null,
          `${completas.length} com o período completo`),
      ];
    }
    $("resumo").replaceChildren(...cartoes);
    $("nota-resumo").textContent = `Chuva ${nomeJanela()}`;
  }

  // ------------------------------------------------------------------ régua
  /** Régua e faixas só valem para a chuva de um dia; sem elas, os cartões usam a largura toda. */
  function mostrarFaixas(sim) {
    $("secao-regua").hidden = $("cartao-faixas").hidden = !sim;
    $("grade-cartoes").classList.toggle("sem-lateral", !sim);
  }
  function regua() {
    const caixa = $("regua");
    // as faixas valem para a chuva de um dia: nos outros períodos, régua e faixas ficam escondidas
    mostrarFaixas(estado.janela === 1);
    if (estado.janela !== 1) return;
    const lista = O.medicao.map((e) => ({ e, v: porEstacao[e.id]?.[estado.dia] })).filter((x) => x.v != null);
    $("texto-regua").textContent = lista.length
      ? `Chuva em ${dataLonga(estado.dia)}: a típica da cidade (o valor do meio entre ${lista.length} estações) e a estação que mais choveu.`
      : `Nenhuma estação mediu o dia ${dataLonga(estado.dia)} inteiro.`;
    if (!lista.length) { caixa.replaceChildren(); return; }
    const tipica = mediana(lista.map((x) => x.v));
    const pico = lista.reduce((a, b) => (b.v > a.v ? b : a));
    // cada faixa ocupa a mesma largura; dentro dela a posição é proporcional
    const pos = (v) => {
      const i = FAIXAS.indexOf(faixaDe(v)), de = i ? FAIXAS[i - 1].ate : 0;
      const ate = FAIXAS[i].ate === Infinity ? de * 1.5 : FAIXAS[i].ate;
      return ((i + Math.min(1, (v - de) / (ate - de))) / FAIXAS.length) * 100;
    };
    const marcador = (v, texto, classe) => {
      const m = h("div", { class: `regua-marca ${classe}` }, [h("span", { text: `${texto}: ${fmt(v, 1)} mm` })]);
      m.style.left = `${pos(v)}%`;
      // etiqueta não sai pela borda
      m.firstChild.style.transform = pos(v) < 12 ? "translateX(-10px)" : pos(v) > 88 ? "translateX(calc(-100% + 10px))" : "translateX(-50%)";
      return m;
    };
    caixa.replaceChildren(h("div", { class: "regua" }, [
      h("div", { class: "regua-faixas" }, FAIXAS.map((f, i) => {
        const s = h("div", { title: `${f.nome}: ${textoFaixa(f, i)}` }); s.style.background = f.cor; return s;
      })),
      h("div", { class: "regua-escala" }, FAIXAS.slice(0, -1).map((f, i) => {
        const s = h("span", { text: `${f.ate} mm` }); s.style.left = `${((i + 1) / FAIXAS.length) * 100}%`; return s;
      })),
      marcador(tipica, "Típica", "tipica"),
      pico.v > 0 ? marcador(pico.v, `Mais chuva: ${pico.e.nome}`, "pico") : null,
    ]));
    O.legenda("legenda-regua", [["ponto", "var(--tinta)", `típica: ${fmt(tipica, 1)} mm (${nomeFaixa(tipica)})`],
      ...(pico.v > 0 ? [["ponto", "var(--serie-cemaden)", `pico: ${fmt(pico.v, 1)} mm, ${pico.e.nome}`]] : [])]);
  }

  // ------------------------------------------------------------------ cartões das estações
  function pilulaStatus(e) {
    const b = D.mensal[e.id]?.[mes];
    if (!b) { const p = O.semDadoPorque(e, mes); return h("span", { class: "pilula sem-ponto", text: p.curto, title: p.longo }); }
    if (b[3] === "ok") return h("span", { class: "pilula ok", text: "mês completo" });
    if (b[3] === "incompleto") return h("span", { class: "pilula parcial", text: "mês incompleto" });
    return h("span", { class: "pilula critico", text: "não confirmado" });
  }
  function legendaCartoes() {
    const itens = estado.janela === 1
      ? FAIXAS.map((f, i) => ["ponto", f.cor, `${f.nome} (${textoFaixa(f, i)})`])
      : [["ponto", "var(--bom)", "mês completo"], ["ponto", "var(--atencao)", "mês incompleto"], ["ponto", "var(--critico)", "não confirmado"]];
    itens.push(["", "var(--primaria)", "barra: cobertura do mês ≥ 90%"], ["", "var(--atencao)", "barra: cobertura < 90%"]);
    O.legenda("legenda-cartoes", itens);
    $("nota-legenda").textContent = (estado.janela === 1
      ? "A etiqueta colorida de cada estação é a faixa da chuva naquele dia. "
      : "Em períodos de mais de 1 dia, a etiqueta mostra como está o mês da estação. ") +
      "mm* = faltou medir algum dia do período, então o valor pode estar abaixo do real. " +
      "Ponto verde: data do último dia com dado.";
  }
  function cartoes() {
    legendaCartoes();
    const escolhida = O.estacaoAtual();
    const lista = (escolhida ? [escolhida] : O.medicao).map((e) => ({ e, ...naJanela(e.id), b: D.mensal[e.id]?.[mes] }))
      .sort((a, b) => (b.soma ?? -1) - (a.soma ?? -1));
    $("nota-cartoes").textContent = `Chuva ${nomeJanela()}`;
    const medidas = lista.filter((x) => x.soma != null);
    const semMedida = lista.filter((x) => x.soma == null);
    $("cartoes").replaceChildren(...medidas.map((x) => {
      const pil = estado.janela === 1
        ? h("span", { class: `pilula ${faixaDe(x.soma).classe}`, text: nomeFaixa(x.soma) })
        : pilulaStatus(x.e);
      const cob = x.b && x.b[2] != null ? x.b[2] : 0;
      return h("article", { class: "cartao cartao-estacao" }, [
        h("div", { class: "topo-cartao" }, [h("h3", { text: x.e.nome }), pil]),
        h("p", { class: "valor" }, [fmt(x.soma, 1), h("small", { text: x.completo ? "mm" : "mm*" })]),
        !x.completo ? h("p", { class: "nota", style: "margin:0 0 .4rem", text: `* falta${x.faltam > 1 ? "m" : ""} ${x.faltam} de ${x.n} dias` }) : null,
        h("div", { class: "linha-cob" }, [h("span", { text: `Cobertura em ${O.nomeMes(mes)}` }), h("span", { text: x.b ? `${fmt(cob, 1)}%` : "—" })]),
        h("i", { class: "cob" }, h("b", { style: `width:${cob}%; background:${cob >= 90 ? "var(--primaria)" : "var(--atencao)"}` })),
        h("p", { class: "ultimo" }, [h("span", { class: "ponto-status", style: "background:var(--bom)" }), `Último dia com dado: ${dataCurta(x.ultimo)}`]),
      ].filter(Boolean));
    }));
    // estações sem medição no período: uma linha só, que abre a lista (e continua aberta ao trocar o período)
    $("sem-dados").hidden = !semMedida.length;
    $("sem-dados-titulo").textContent = `${semMedida.length} ${semMedida.length > 1 ? "estações" : "estação"} sem dados neste período`;
    $("sem-dados-lista").replaceChildren(...semMedida.map((x) => h("li", {}, [h("span", { text: x.e.nome }), pilulaStatus(x.e)])));
  }

  // ------------------------------------------------------------------ faixas e cobertura da rede
  $("faixas").replaceChildren(...FAIXAS.map((f, i) => h("div", { class: "faixa" }, [
    h("span", { class: "ponto-status", style: `background:${f.cor}` }), h("strong", { text: f.nome }), h("span", { text: textoFaixa(f, i) })])));
  function coberturaRede() {
    const ok = O.medicao.filter((e) => D.mensal[e.id]?.[mes]?.[3] === "ok").length;
    const comDado = O.medicao.filter((e) => D.mensal[e.id]?.[mes]).length;
    const pct = (ok / O.medicao.length) * 100;
    $("cobertura-rede").replaceChildren(
      h("div", {}, [h("h3", { text: `Situação das estações em ${O.nomeMes(mes)}` }),
        h("strong", { style: "color: var(--bom)", text: `${ok} de ${O.medicao.length} com o mês completo` })]),
      h("i", { class: "cob", style: "height:8px" }, h("b", { style: `width:${pct}%; background: var(--bom)` })),
      h("div", { class: "linha-cob" }, [h("span", { text: `${comDado - ok} sem medição completa` }),
        h("span", { text: `${O.medicao.length - comDado} sem dado` })]));
  }

  // ------------------------------------------------------------------ comparar estações
  // uma cor fixa para cada estação (não muda quando marca ou desmarca outra)
  const corDe = Object.fromEntries(O.medicao.filter((e) => porEstacao[e.id]).map((e, i) => [e.id, `var(--cat-${(i % 14) + 1})`]));
  const totalMes = (id) => dias.reduce((s, d) => s + (porEstacao[id]?.[d] ?? 0), 0);
  let comDado = [], chipsComparar = [];         // estações com algum dia medido no mês escolhido
  const compararPadrao = () => {
    const e = O.estacaoAtual();
    return e && comDado.includes(e) ? [e.id] : [...comDado].sort((a, b) => totalMes(b.id) - totalMes(a.id)).slice(0, 3).map((x) => x.id);
  };
  const montarChips = () => { chipsComparar = comDado.map((e) => {
    const bola = h("span", { class: "bola" }); bola.style.background = corDe[e.id];
    const b = h("button", { type: "button", "aria-pressed": "false" }, [bola, e.nome]);
    b.addEventListener("click", () => {
      const i = estado.comparar.indexOf(e.id);
      if (i >= 0) estado.comparar.splice(i, 1); else estado.comparar.push(e.id);
      desenharComparar();
    });
    b.dataset.id = e.id;
    return b;
  }); $("escolha-comparar").replaceChildren(...chipsComparar); };
  const todas = h("button", { type: "button", class: "botao claro pequeno", text: "Marcar todas" });
  const limpar = h("button", { type: "button", class: "botao claro pequeno", text: "Desmarcar todas" });
  todas.addEventListener("click", () => { estado.comparar = comDado.map((e) => e.id); desenharComparar(); });
  limpar.addEventListener("click", () => { estado.comparar = []; desenharComparar(); });
  $("acoes-comparar").replaceChildren(todas, limpar);

  const caixaComp = $("grafico-comparar");
  function desenharComparar() {
    for (const b of chipsComparar) {
      const marcado = estado.comparar.includes(b.dataset.id);
      b.setAttribute("aria-pressed", String(marcado));
      b.style.borderColor = marcado ? corDe[b.dataset.id] : "";
    }
    // na ordem da lista de estações, para a legenda não pular
    const series = comDado.filter((e) => estado.comparar.includes(e.id)).map((e) => ({ e, cor: corDe[e.id] }));
    O.legenda("legenda-comparar", [...series.map((s) => ["cheia", s.cor, s.e.nome]), ["linha", "var(--tinta-3)", "típica do dia"]]);
    if (!dias.length) { caixaComp.textContent = `Sem dados diários em ${O.nomeMesLongo(mes)}.`; return; }
    const W = Math.max(320, caixaComp.clientWidth), H = 280;
    const m = { t: 26, r: W < 500 || series.length > 6 ? 12 : 120, b: 28, l: 36 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const maxV = Math.max(10, ...series.flatMap((s) => dias.map((d) => porEstacao[s.e.id]?.[d] ?? 0)));
    const { topo, ticks } = O.escalaBonita(maxV, maxV > 60 ? 20 : maxV > 25 ? 10 : 5);
    const x = (i) => m.l + (i / Math.max(1, dias.length - 1)) * iw;
    const y = (v) => m.t + ih - (v / topo) * ih;
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": `Chuva por dia: ${series.map((s) => s.e.nome).join(", ")}` });
    for (const t of ticks) {
      el("line", { x1: m.l, x2: m.l + iw, y1: y(t), y2: y(t), class: t ? "linha-grade" : "linha-base" }, svg);
      el("text", { x: m.l - 6, y: y(t) + 4, "text-anchor": "end", class: "eixo-texto" }, svg).textContent = fmt(t);
    }
    el("text", { x: m.l - 6, y: m.t - 14, "text-anchor": "end", class: "eixo-texto" }, svg).textContent = "mm";
    const passo = W < 500 ? 7 : 3;
    dias.forEach((d, i) => {
      if (i % passo === 0 || i === dias.length - 1)
        el("text", { x: x(i), y: H - 8, "text-anchor": i === dias.length - 1 && m.r < 60 ? "end" : "middle", class: "eixo-texto" }, svg).textContent = dataCurta(d);
    });
    // linha com buracos: dia sem dado interrompe
    const caminho = (valores) => {
      let dd = "", aberto = false;
      valores.forEach((v, i) => {
        if (v == null) { aberto = false; return; }
        dd += `${aberto ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; aberto = true;
      });
      return dd;
    };
    el("path", { d: caminho(dias.map(medianaDia)), fill: "none", style: "stroke: var(--tinta-3); stroke-width: 1.5; stroke-dasharray: 4 4" }, svg);
    const finais = [];
    for (const s of series) {
      const vals = dias.map((d) => porEstacao[s.e.id]?.[d] ?? null);
      el("path", { d: caminho(vals), fill: "none", style: `stroke: ${s.cor}; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round` }, svg);
      const iu = vals.findLastIndex((v) => v != null);
      if (iu >= 0 && m.r > 60 && series.length <= 6) finais.push({ s, yy: y(vals[iu]), xx: x(iu) });
    }
    // rótulos no fim das linhas, sem se sobrepor
    finais.sort((a, b) => a.yy - b.yy);
    for (let i = 1; i < finais.length; i++) finais[i].yy = Math.max(finais[i].yy, finais[i - 1].yy + 14);
    const desce = finais.length ? finais.at(-1).yy - (m.t + ih) : 0;   // não passar do eixo
    if (desce > 0) for (const f of finais) f.yy -= desce;
    for (const f of finais) {
      el("circle", { cx: f.xx, cy: y(porEstacao[f.s.e.id][dias.findLast((d) => porEstacao[f.s.e.id]?.[d] != null)]), r: 3.5,
        style: `fill: ${f.s.cor}; stroke: var(--superficie); stroke-width: 2` }, svg);
      el("text", { x: m.l + iw + 8, y: f.yy + 4, class: "eixo-texto", style: "fill: var(--tinta-2)" }, svg).textContent = f.s.e.nome;
    }
    // mira (crosshair) + dica
    const mira = el("line", { y1: m.t, y2: m.t + ih, style: "stroke: var(--eixo); stroke-width: 1", visibility: "hidden" }, svg);
    const alvo = el("rect", { x: m.l, y: m.t, width: iw, height: ih, fill: "transparent", tabindex: 0,
      "aria-label": "Passe o mouse para ver a chuva de cada dia" }, svg);
    let iAtual = dias.length - 1;
    O.comDica(alvo, () => {
      const d = dias[iAtual];
      mira.setAttribute("x1", x(iAtual)); mira.setAttribute("x2", x(iAtual)); mira.setAttribute("visibility", "visible");
      return [dataLonga(d), [...series.map((s) => ({ cor: s.cor, valor: porEstacao[s.e.id]?.[d] != null ? `${fmt(porEstacao[s.e.id][d], 1)} mm` : "sem dado", nome: s.e.nome })),
        { cor: "var(--tinta-3)", valor: medianaDia(d) != null ? `${fmt(medianaDia(d), 1)} mm` : "—", nome: "típica do dia" }]];
    });
    alvo.addEventListener("pointermove", (ev) => {
      const r = alvo.getBoundingClientRect();
      iAtual = Math.max(0, Math.min(dias.length - 1, Math.round(((ev.clientX - r.left) / r.width) * (dias.length - 1))));
    }, { capture: true });
    alvo.addEventListener("pointerleave", () => mira.setAttribute("visibility", "hidden"));
    caixaComp.replaceChildren(svg);
  }

  // ------------------------------------------------------------------ baixar CSV
  $("baixar").addEventListener("click", () => {
    const linhas = [["dia", ...O.medicao.map((e) => e.nome), "tipica_mediana"]];
    for (const d of dias) linhas.push([d, ...O.medicao.map((e) => porEstacao[e.id]?.[d] ?? null),
      medianaDia(d) != null ? Math.round(medianaDia(d) * 10) / 10 : null]);
    O.baixarCSV(`chuva_diaria_${dias[0]}_a_${dias.at(-1)}.csv`, linhas);
  });

  function desenhar() {
    const vazio = !estado.dia;
    if (vazio) {
      const aviso = () => h("p", { class: "sec", text: `Sem dados diários em ${O.nomeMesLongo(mes)}.` });
      $("resumo").replaceChildren(h("div", { class: "cartao" }, aviso()));
      $("cartoes").replaceChildren();
      $("nota-cartoes").textContent = $("nota-resumo").textContent = "";
      mostrarFaixas(false); $("sem-dados").hidden = true;
      return;
    }
    resumo(); regua(); cartoes();
  }
  /** Prepara a página para o mês escolhido: dias, atalho, cobertura e comparação. */
  function aplicarMes() {
    textoSubtitulo(); listarDias(); acharMaisChuvoso(); coberturaRede();
    comDado = O.medicao.filter((e) => dias.some((d) => porEstacao[e.id]?.[d] != null));
    montarChips();
    estado.comparar = compararPadrao();
    desenhar();
    desenharComparar();
  }
  aplicarMes();
  O.aoTrocarEstacao(() => { estado.comparar = compararPadrao(); desenhar(); desenharComparar(); });
  O.aoTrocarMes(() => {
    mes = O.mesAtual();
    dias = todosDias.filter((d) => d.startsWith(mes));
    estado.dia = dias.at(-1) ?? null;
    // mês novo abre inteiro: ficar em "1 dia" mostraria só o último dia dele
    estado.janela = "mes";
    botoesJanela.forEach((b, i) => b.setAttribute("aria-pressed", String(JANELAS[i][0] === "mes")));
    aplicarMes();
  });
  O.aoRedimensionar(caixaComp, desenharComparar);
})();
