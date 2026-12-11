/* Página inicial (Início). */
(function () {
  "use strict";
  const O = window.OBS, D = O.D;
  if (!D) return;
  const { h, el, $, fmt, nomeMes, nomeMesLongo, dataCurta, dataLonga, mediana } = O;

  let mes = O.mesAtual();                       // mês escolhido acima do resumo
  const nomeDe = (p) => O.MESES_LONGOS[+p.slice(5) - 1];
  let nomeDoMes = nomeDe(mes);
  const doMes = (iso) => iso.startsWith(mes);

  // ------------------------------------------------------------------ números do projeto
  (function numeros() {
    const ICONES = {
      ano: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
      gota: '<path d="M12 3c-3 4.5-6 7.6-6 11a6 6 0 0 0 12 0c0-3.4-3-6.5-6-11z"/>',
      mes: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    };
    const cobertos = O.todosMeses.filter((p) => O.medicao.some((e) => O.totalOk(e.id, p) != null));
    const itens = [
      ["ano", O.anos.length, "anos de dados", `${O.anoInicial} a ${O.anoFinal}`],
      ["gota", O.medicao.length, "pluviômetros", `${O.cemaden.length} do CEMADEN e 1 do INMET`],
      ["mes", O.todosMeses.length, "meses verificados", `${cobertos.length} com medição completa`],
    ];
    $("numeros").replaceChildren(...itens.map(([ic, n, rot, dica]) =>
      h("li", { title: dica }, [h("span", { class: "chip-icone", html: `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[ic]}</svg>` }),
        h("strong", { text: fmt(n) }), ` ${rot}`])));
  })();

  // ------------------------------------------------------------------ dia a dia (dados.js → diario)
  const porDia = {};                            // "2026-09-03" -> [{ e, v, a72 }]
  for (const [id, lista] of Object.entries(D.diario || {})) {
    for (const [dia, v, a72] of lista) (porDia[dia] ||= []).push({ e: O.porId[id], v, a72 });
  }
  const dias = Object.keys(porDia).sort();
  const maiorDoMes = (campo, id) => {
    let melhor = null;
    for (const d of dias.filter(doMes)) for (const x of porDia[d]) {
      if (id && x.e.id !== id) continue;
      if (x[campo] != null && (!melhor || x[campo] > melhor.valor)) melhor = { valor: x[campo], dia: d, e: x.e };
    }
    return melhor;
  };
  const medianaDia = (d) => { const v = (porDia[d] || []).map((x) => x.v).filter((x) => x != null); return v.length ? mediana(v) : null; };
  const escolhida = () => O.estacaoAtual();     // null = Maceió inteira
  /** Chuva do dia: a da estação escolhida ou, sem escolha, a típica da cidade. */
  const valorDia = (d) => {
    const e = escolhida();
    return e ? (porDia[d] || []).find((x) => x.e.id === e.id)?.v ?? null : medianaDia(d);
  };

  // ------------------------------------------------------------------ síntese do mês escolhido
  function sintese() {
    $("resumo-mes").textContent = nomeMesLongo(mes);
    $("resumo-etiqueta").hidden = mes !== O.mesPadrao;
    const e = escolhida();
    if (e) return sinteseEstacao(e);
    const m = O.medianaCemaden(mes);
    const inmet = O.totalOk(O.INMET, mes);
    $("sintese-desc").textContent = "Chuva típica em Maceió";
    $("sintese-comparacao").textContent = "";
    if (!m) {
      $("sintese-valor").textContent = "—";
      $("sintese-par").replaceChildren();
      $("sintese-nota").textContent = `Nenhuma estação do CEMADEN com o mês completo em ${nomeMesLongo(mes)}.` +
        (inmet != null ? ` O INMET A303 marcou ${fmt(inmet, 1)} mm.` : "");
      return;
    }
    $("sintese-valor").replaceChildren(fmt(m.v), h("small", { text: "mm" }));
    // comparação com o mesmo mês dos outros anos (série combinada)
    const antes = O.anos.filter((a) => a !== +mes.slice(0, 4))
      .map((a) => O.valorSerie("COMBINADA", O.anoMes(a, +mes.slice(5))).v).filter((v) => v != null);
    if (antes.length >= 3) {
      const media = antes.reduce((s, v) => s + v, 0) / antes.length;
      const dif = Math.round((m.v / media - 1) * 100);
      $("sintese-comparacao").textContent = Math.abs(dif) < 5
        ? `Perto da média de ${nomeDoMes} dos outros anos (${fmt(media)} mm, ${antes.length} anos).`
        : `${fmt(Math.abs(dif))}% ${dif > 0 ? "acima" : "abaixo"} da média de ${nomeDoMes} dos outros anos (${fmt(media)} mm, ${antes.length} anos).`;
    }
    $("sintese-par").replaceChildren(
      h("div", {}, [h("p", { class: "rotulo", text: "Mais chuva no mês" }), h("strong", { text: m.maxNome }),
        h("span", { class: "sec", text: `${fmt(m.max, 1)} mm · CEMADEN` })]),
      h("div", {}, [h("p", { class: "rotulo", text: "Menos chuva no mês" }), h("strong", { text: m.minNome }),
        h("span", { class: "sec", text: `${fmt(m.min, 1)} mm · CEMADEN` })]));
    $("sintese-nota").textContent = `Chuva típica da cidade: o valor do meio entre as ${m.n} estações com o mês completo` +
      (inmet != null ? `; o INMET A303 marcou ${fmt(inmet, 1)} mm.`
        : O.ultimoMesDe(O.INMET) < mes ? `. Os dados do INMET de ${nomeDoMes} ainda não estão disponíveis.` : ". A estação do INMET não tem o mês completo.") +
      " Estações sem medição completa no mês ficam de fora.";
  }
  function sinteseEstacao(e) {
    const total = O.totalOk(e.id, mes);
    const bruto = D.mensal[e.id]?.[mes];
    const cidade = O.medianaCemaden(mes);
    $("sintese-valor").replaceChildren(...(total != null ? [fmt(total), h("small", { text: "mm" })] : ["—"]));
    $("sintese-desc").textContent = `Chuva em ${e.nome}`;
    const antes = O.anos.filter((a) => a !== +mes.slice(0, 4)).map((a) => O.totalOk(e.id, O.anoMes(a, +mes.slice(5)))).filter((v) => v != null);
    let comparacao = "";
    if (total != null && antes.length >= 3) {
      const media = antes.reduce((s, v) => s + v, 0) / antes.length;
      const dif = Math.round((total / media - 1) * 100);
      comparacao = Math.abs(dif) < 5
        ? `Perto da média de ${nomeDoMes} desta estação nos outros anos (${fmt(media)} mm, ${antes.length} anos).`
        : `${fmt(Math.abs(dif))}% ${dif > 0 ? "acima" : "abaixo"} da média de ${nomeDoMes} desta estação nos outros anos (${fmt(media)} mm, ${antes.length} anos).`;
    }
    $("sintese-comparacao").textContent = comparacao;
    $("sintese-par").replaceChildren(
      h("div", {}, [h("p", { class: "rotulo", text: "Chuva típica da cidade" }), h("strong", { text: cidade ? `${fmt(cidade.v)} mm` : "—" }),
        h("span", { class: "sec", text: "chuva típica da cidade no mês" })]),
      h("div", {}, [h("p", { class: "rotulo", text: "Dias medidos no mês" }), h("strong", { text: bruto?.[2] != null ? `${fmt(bruto[2])}%` : "—" }),
        h("span", { class: "sec", text: e.rede })]));
    const porque = O.semDadoPorque(e, mes);
    $("sintese-nota").textContent = porque ? `${porque.longo}`
      : bruto?.[3] === "ok" ? "Mês completo nesta estação."
      : bruto?.[3] === "incompleto" ? "Faltaram dias de medição neste mês, então não mostramos o total."
      : "O valor deste mês não foi confirmado e não entra nas contas.";
  }
  sintese();

  // ------------------------------------------------------------------ cartões pequenos com faísca
  function faisca(valores, destaque) {
    const W = 120, H = 36, max = Math.max(1, ...valores.map((v) => v ?? 0));
    const svg = el("svg", { class: "faisca", viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
    const bw = W / valores.length;
    valores.forEach((v, i) => {
      if (v == null) return;
      const alt = Math.max(1, (v / max) * (H - 2));
      el("rect", { x: i * bw + .5, y: H - alt, width: Math.max(1, bw - 1), height: alt, rx: 1,
        style: `fill: ${i === destaque ? "var(--primaria)" : "var(--seq-2)"}` }, svg);
    });
    return svg;
  }
  function mini() {
    const diasMes = dias.filter(doMes);
    const e = escolhida();
    const cartoes = [
      ["Maior chuva em um dia", maiorDoMes("v", e?.id), "v"],
      ["Maior chuva em 72 horas", maiorDoMes("a72", e?.id), "a72"],
    ].filter(([, x]) => x).map(([rot, x, campo]) => {
      const serie = diasMes.map((d) => campo === "v" ? valorDia(d)
        : (porDia[d].find((y) => y.e.id === x.e.id) || {}).a72 ?? null);
      return h("div", { class: "cartao" }, [
        h("div", {}, [h("h3", { text: rot }),
          h("p", { class: "valor" }, [fmt(x.valor, 1), h("small", { text: "mm" })])]),
        faisca(serie, diasMes.indexOf(x.dia)),
        h("p", { class: "sec", text: `${x.e.nome}, ${campo === "v" ? "em" : "terminando em"} ${dataLonga(x.dia)}` }),
      ]);
    });
    $("mini").replaceChildren(...(cartoes.length ? cartoes
      : [h("div", { class: "cartao" }, h("p", { class: "sec", text: `Sem dias medidos em ${nomeMes(mes)}${e ? " nesta estação" : ""}.` }))]));
  }
  mini();

  // ------------------------------------------------------------------ mapa
  const FAIXAS = [[50, "#e8f0fc"], [150, "#b9d2f6"], [250, "#78a9ec"], [350, "#2f74d6"], [Infinity, "#163f85"]];
  const corDoTotal = (v) => (v == null ? "#5b6577" : FAIXAS.find(([lim]) => v < lim)[1]);
  const marcadores = {};
  let mapa = null, selecionada = null, maisChuvaNoMes = null;

  function infoEstacao(e) {
    const bruto = D.mensal[e.id]?.[mes];
    const total = O.totalOk(e.id, mes);
    return { bruto, total, status: bruto ? bruto[3] : null,
      dia: maiorDoMes("v", e.id), a72: maiorDoMes("a72", e.id) };
  }

  function rotuloMapa(e, comNome) {
    const t = O.totalOk(e.id, mes);
    const v = t != null ? `${fmt(t)} mm` : "sem total no mês";
    return comNome ? `${e.nome}: ${v}` : v;
  }

  function mostrarPainel(e, rotulo = "Estação selecionada") {
    selecionada = e;
    const i = infoEstacao(e);
    const pilula = !i.bruto ? h("span", { class: "pilula critico", text: O.semDadoPorque(e, mes).curto, title: O.semDadoPorque(e, mes).longo })
      : i.status === "ok" ? h("span", { class: "pilula ok", text: "mês completo" })
      : i.status === "incompleto" ? h("span", { class: "pilula parcial", text: "incompleto", title: `${fmt(i.bruto[2])}% dos dias medidos` })
      : h("span", { class: "pilula critico", text: "não confirmado" });
    const total = i.total != null ? fmt(i.total, 1) : i.bruto && i.status === "incompleto" ? `${fmt(i.bruto[1], 1)}*` : "—";
    $("painel").replaceChildren(...[
      h("p", { class: "rotulo", text: rotulo }),
      h("h3", { text: e.nome }),
      h("p", { class: "tipo", text: e.rede === "INMET" ? "Estação meteorológica automática · INMET A303" : `Pluviômetro automático · CEMADEN ${e.id}` }),
      pilula,
      h("div", { class: "par", style: "margin-top:.75rem" }, [
        h("div", {}, [h("span", { class: "sec", text: `Total em ${nomeMes(mes)}` }), h("strong", {}, [total, h("small", { text: " mm" })])]),
        h("div", {}, [h("span", { class: "sec", text: "Maior em 1 dia" }), h("strong", {}, [i.dia ? fmt(i.dia.valor, 1) : "—", h("small", { text: " mm" })])]),
      ]),
      i.dia ? h("p", { class: "nota", text: `Dia mais chuvoso: ${dataLonga(i.dia.dia)}.` + (i.a72 ? ` Maior em 72 h: ${fmt(i.a72.valor, 1)} mm.` : "") }) : null,
      i.status === "incompleto" ? h("p", { class: "nota", text: "* soma dos dias medidos, não é o total do mês." }) : null,
      h("a", { class: "botao", href: `historico.html?estacao=${encodeURIComponent(e.id)}`, text: "Ver o histórico desta estação →" }),
    ].filter(Boolean));
    for (const [id, m] of Object.entries(marcadores)) {
      m.setStyle({ weight: id === e.id ? 4 : 2, color: id === e.id ? "#f0b43c" : "#ffffff" });
      m.setTooltipContent(rotuloMapa(O.porId[id], id === e.id));
      if (id === e.id) m.bringToFront();
    }
  }
  /** Painel do mapa: a estação escolhida ou, sem escolha, a que mais choveu no mês. */
  const atualizarPainel = () => {
    const e = escolhida();
    if (e && e.lat != null) mostrarPainel(e);
    else if (maisChuvaNoMes) mostrarPainel(maisChuvaNoMes, O.totalOk(maisChuvaNoMes.id, mes) != null ? "Mais chuva no mês" : "Sem total neste mês");
  };

  const comLugar = O.medicao.filter((e) => e.lat != null);
  /** Cores e rótulos dos marcadores conforme o mês escolhido. */
  function pintarMapa() {
    $("mapa-mes").textContent = nomeMesLongo(mes);
    maisChuvaNoMes = comLugar.reduce((a, b) => ((O.totalOk(b.id, mes) ?? -1) > (O.totalOk(a.id, mes) ?? -1) ? b : a), comLugar[0]);
    for (const e of comLugar) {
      const m = marcadores[e.id], total = O.totalOk(e.id, mes);
      if (!m) continue;
      const vizinhaAntes = comLugar.find((o) => o !== e && o.nome < e.nome && Math.hypot(o.lat - e.lat, o.lon - e.lon) < 0.02);
      m.setStyle({ fillColor: corDoTotal(total), dashArray: total == null ? "3 3" : null });
      m.unbindTooltip();
      m.bindTooltip(rotuloMapa(e, false), {
        permanent: total != null, direction: vizinhaAntes ? "left" : "right", offset: [vizinhaAntes ? -8 : 8, 0], className: "rotulo-mapa" });
    }
  }

  (function montarMapa() {
    const caixa = $("mapa");
    if (!window.L) {
      pintarMapa();
      caixa.classList.add("mapa-falhou");
      caixa.style.color = "#b8cbe6";
      caixa.textContent = "O mapa precisa de internet para carregar. Use a escolha acima do resumo para ver uma estação.";
      atualizarPainel();
      return;
    }
    mapa = L.map(caixa, { scrollWheelZoom: false, zoomControl: true, zoomSnap: 0.25 });
    // Esri: aceita a página aberta direto do computador (os servidores do OSM e da CARTO recusam)
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16, attribution: "Mapa base &copy; Esri, HERE, Garmin, &copy; colaboradores do OpenStreetMap" }).addTo(mapa);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16 }).addTo(mapa);
    for (const e of comLugar) {
      const m = L.circleMarker([e.lat, e.lon], { radius: e.rede === "INMET" ? 9 : 8, color: "#ffffff", weight: 2, fillOpacity: 1 }).addTo(mapa);
      m.on("click", () => O.trocarEstacao(e.id));
      m.on("mouseover", () => m.setTooltipContent(rotuloMapa(e, true)));
      m.on("mouseout", () => m.setTooltipContent(rotuloMapa(e, e === selecionada)));
      marcadores[e.id] = m;
    }
    mapa.fitBounds(comLugar.map((e) => [e.lat, e.lon]), { paddingTopLeft: [20, 20], paddingBottomRight: [innerWidth > 600 ? 290 : 20, 20] });
    pintarMapa();
    atualizarPainel();
  })();

  O.legenda("legenda-mapa", [
    ...O.FAIXAS_MES.map(([, nome, txt], i) => ["ponto", FAIXAS[i][1], `${nome} (${txt} mm)`]),
    ["ponto", "#5b6577", "sem total no mês"],
  ]);

  // ------------------------------------------------------------------ gráfico dia a dia
  const REFS = [[30, "var(--atencao)", "30 mm"], [50, "var(--serie-cemaden)", "50 mm"], [100, "var(--critico)", "100 mm"]];
  const caixaDia = $("grafico-diario");
  function textoDiario() {
    const ultimos = dias.filter(doMes), e = escolhida();
    $("diario-mes").textContent = nomeMesLongo(mes);
    if (!ultimos.length) { $("diario-texto").textContent = ""; return; }
    $("diario-texto").textContent = `De ${dataLonga(ultimos[0])} a ${dataLonga(ultimos.at(-1))}. ` +
      (e ? `Cada barra é a chuva do dia em ${e.nome}.` : "Cada barra é a chuva típica do dia (o valor do meio entre as estações com o dia completo).");
  }
  textoDiario();

  function desenharDiario() {
    const ultimos = dias.filter(doMes);
    if (!ultimos.length) {
      caixaDia.textContent = `Sem dados diários em ${nomeMesLongo(mes)}.`;
      $("legenda-diario").replaceChildren();
      $("nota-diario").textContent = "";
      return;
    }
    const W = Math.max(320, caixaDia.clientWidth), H = 260;
    const m = { t: 26, r: 44, b: 28, l: 36 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const e = escolhida();
    const dados = ultimos.map((d) => ({ d, v: valorDia(d), lista: (porDia[d] || []).filter((x) => x.v != null) }));
    const maxV = Math.max(...dados.map((x) => x.v ?? 0));
    const { topo, ticks } = O.escalaBonita(Math.max(maxV * 1.15, 10), maxV > 60 ? 25 : maxV > 25 ? 10 : 5);
    // linhas de 30, 50 e 100 mm só aparecem quando a escala chega nelas
    const refsVisiveis = REFS.filter(([v]) => v <= topo);
    O.legenda("legenda-diario", [["", "var(--seq-3)", e ? "chuva do dia" : "chuva típica do dia"], ...refsVisiveis.map(([, cor, t]) => ["linha", cor, t])]);
    // (com o index.html antigo no cache do navegador, o espaço da nota pode não existir)
    if ($("nota-diario")) $("nota-diario").textContent = refsVisiveis.length
      ? "As linhas tracejadas marcam chuva forte em um dia — só referências, não são níveis de alerta."
      : `O dia mais chuvoso teve ${fmt(maxV, 1)} mm ${e ? "nesta estação" : "na cidade"} — as referências de chuva forte (30, 50 e 100 mm) ficam fora da escala.`;
    const y = (v) => m.t + ih - (Math.min(v, topo) / topo) * ih;
    const banda = iw / dados.length;
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": `Chuva por dia em ${nomeMesLongo(mes)}` });
    for (const t of ticks) {
      el("line", { x1: m.l, x2: m.l + iw, y1: y(t), y2: y(t), class: t ? "linha-grade" : "linha-base" }, svg);
      el("text", { x: m.l - 6, y: y(t) + 4, "text-anchor": "end", class: "eixo-texto" }, svg).textContent = fmt(t);
    }
    el("text", { x: m.l - 6, y: m.t - 14, "text-anchor": "end", class: "eixo-texto" }, svg).textContent = "mm";
    for (const [v, cor, t] of REFS) {
      if (v > topo) continue;
      el("line", { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v), class: "linha-ref", style: `stroke: ${cor}` }, svg);
      el("text", { x: m.l + iw + 4, y: y(v) + 4, class: "eixo-texto" }, svg).textContent = t;
    }
    const pico = dados.reduce((a, b) => ((b.v ?? -1) > (a.v ?? -1) ? b : a));
    const larg = Math.max(2, Math.min(18, banda - 3));
    const cadaQuantos = banda < 40 ? (banda < 14 ? 7 : 3) : 1;
    dados.forEach((x, i) => {
      const cx = m.l + banda * i + banda / 2;
      if (i % cadaQuantos === 0 || i === dados.length - 1)
        el("text", { x: cx, y: H - 8, "text-anchor": "middle", class: "eixo-texto" }, svg).textContent = dataCurta(x.d);
      if (x.v != null && x.v > 0) {
        const y1 = y(x.v), y0 = m.t + ih, r = Math.min(3, (y0 - y1) / 2, larg / 2);
        el("path", { d: `M${cx - larg / 2},${y0} V${y1 + r} Q${cx - larg / 2},${y1} ${cx - larg / 2 + r},${y1} H${cx + larg / 2 - r} Q${cx + larg / 2},${y1} ${cx + larg / 2},${y1 + r} V${y0} Z`,
          style: `fill: ${x === pico ? "var(--seq-4)" : "var(--seq-3)"}` }, svg);
        if (x === pico) el("text", { x: cx, y: y1 - 6, "text-anchor": "middle", class: "rotulo-dado" }, svg).textContent = `${fmt(x.v, 1)} mm`;
      }
      const alvo = el("rect", { x: m.l + banda * i, y: m.t, width: banda, height: ih, class: "alvo", tabindex: 0,
        "aria-label": `${dataLonga(x.d)}: ${x.v != null ? fmt(x.v, 1) + " mm" : "sem dado"}` }, svg);
      O.comDica(alvo, () => {
        if (e) return [dataLonga(x.d), [{ cor: "var(--seq-3)", valor: x.v != null ? `${fmt(x.v, 1)} mm` : "sem dado", nome: e.nome }]];
        if (!x.lista.length) return [dataLonga(x.d), [{ valor: "sem dado", nome: "nenhuma estação com o dia completo" }]];
        const ord = [...x.lista].sort((a, b) => b.v - a.v);
        return [dataLonga(x.d), [
          { cor: "var(--seq-3)", valor: `${fmt(x.v, 1)} mm`, nome: `típica (${x.lista.length} estações)` },
          { valor: `${fmt(ord[0].v, 1)} mm`, nome: `maior: ${ord[0].e.nome}` },
          { valor: `${fmt(ord.at(-1).v, 1)} mm`, nome: `menor: ${ord.at(-1).e.nome}` }]];
      });
    });
    caixaDia.replaceChildren(svg);
  }
  desenharDiario();
  O.aoRedimensionar(caixaDia, desenharDiario);

  // a escolha de estação (na lista ou clicando no mapa) muda o resumo, o dia a dia e o painel do mapa
  O.aoTrocarEstacao(() => {
    sintese(); mini(); textoDiario(); desenharDiario(); atualizarPainel();
    const e = escolhida();
    if (mapa && e?.lat != null) mapa.panTo([e.lat, e.lon]);
  });

  // a escolha de mês muda tudo o que está nesta página
  O.aoTrocarMes(() => {
    mes = O.mesAtual();
    nomeDoMes = nomeDe(mes);
    sintese(); mini(); pintarMapa(); atualizarPainel(); textoDiario(); desenharDiario();
  });

  // quem veio de "ver no mapa", na página Estações, cai direto no mapa
  if (location.hash === "#mapa-secao") $("mapa-secao").scrollIntoView({ block: "start" });
})();
