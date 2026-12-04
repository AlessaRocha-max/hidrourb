/* Página "Estações": lista das estações e qualidade dos dados. */
(function () {
  "use strict";
  const O = window.OBS, D = O.D;
  if (!D) return;
  const { h, el, $, fmt, nomeMes } = O;

  function resumoEstacao(e) {
    const ps = Object.keys(D.mensal[e.id] || {}).sort();
    const ok = Object.values(D.mensal[e.id] || {}).filter((v) => v[3] === "ok").length;
    return { de: ps[0], ate: ps.at(-1), ok };
  }

  // ------------------------------------------------------------------ tabela das estações
  (function tabelaEstacoes() {
    const mes = O.mesPadrao;
    const lista = [...O.medicao].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const completas = lista.filter((e) => D.mensal[e.id]?.[mes]?.[3] === "ok").length;
    $("texto-rede").textContent = `Em ${O.nomeMesLongo(mes)}, ${completas} das ${lista.length} estações tiveram o mês completo.`;
    const situacao = (e) => {
      const b = D.mensal[e.id]?.[mes];
      const porque = O.semDadoPorque(e, mes);
      if (!b) return h("span", { class: `pilula ${porque.curto.startsWith("parou") ? "critico" : "sem-ponto"}`, text: porque.curto, title: porque.longo });
      if (b[3] === "ok") return h("span", { class: "pilula ok", text: `${fmt(b[0])} mm` });
      return b[3] === "incompleto" ? h("span", { class: "pilula parcial", text: "mês incompleto" }) : h("span", { class: "pilula critico", text: "mês suspeito" });
    };
    const cab = h("tr", {}, [h("th", { text: "Estação" }), h("th", { text: "Dados" }), h("th", { class: "num", text: "Meses completos" }),
      h("th", { text: `Situação em ${nomeMes(mes)}` }), h("th", { text: "", "aria-label": "Links" })]);
    const linhas = lista.map((e) => {
      const r = resumoEstacao(e);
      return h("tr", { "data-id": e.id }, [
        h("td", {}, [O.bolinha(e.rede), e.nome, h("div", { class: "sec", text: `${e.rede} ${e.id}` })]),
        h("td", { text: `${nomeMes(r.de)} a ${nomeMes(r.ate)}` }),
        h("td", { class: "num", text: `${r.ok}` }),
        h("td", {}, situacao(e)),
        h("td", { class: "links-estacao" }, [
          e.lat != null ? h("a", { href: `index.html?estacao=${encodeURIComponent(e.id)}#mapa-secao`, text: "ver no mapa" }) : null,
          h("a", { href: `historico.html?estacao=${encodeURIComponent(e.id)}`, text: "histórico →" })]),
      ]);
    });
    $("tabela-estacoes").replaceChildren(h("thead", {}, cab), h("tbody", {}, linhas));
    // a estação escolhida fica em destaque
    const destacar = () => {
      for (const l of linhas) l.classList.toggle("escolhida", l.dataset.id === O.estacaoAtual()?.id);
    };
    destacar();
    O.aoTrocarEstacao(destacar);
  })();

  // ------------------------------------------------------------------ qualidade
  function qualidade() {
    const meses = O.todosMeses;
    const caixa = $("grafico-qualidade");
    const esq = 150, topo = 22, gap = 2, ch = 18;
    // quadradinhos do tamanho que couber na largura (no celular, mínimo de 6 px e rolagem para o lado)
    const cw = Math.max(6, Math.min(14, Math.floor((caixa.clientWidth - esq - 24) / meses.length) - gap));
    const W = esq + meses.length * (cw + gap) + 8, H = topo + O.medicao.length * (ch + gap) + 4;
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": "Qualidade dos dados: um quadrado por mês e por estação" });
    meses.forEach((p, j) => {
      if (p.endsWith("-01")) el("text", { x: esq + j * (cw + gap), y: 14, class: "eixo-texto" }, svg).textContent = p.slice(0, 4);
    });
    O.medicao.forEach((e, i) => {
      const yy = topo + i * (ch + gap);
      el("text", { x: esq - 10, y: yy + ch - 5, "text-anchor": "end", class: "eixo-texto" }, svg).textContent = e.nome;
      meses.forEach((p, j) => {
        const v = D.mensal[e.id]?.[p];
        const r = el("rect", { x: esq + j * (cw + gap), y: yy, width: cw, height: ch, rx: 2, class: "celula", tabindex: 0,
          style: `fill: ${v ? O.STATUS[v[3]].cor : "var(--vazio)"}` }, svg);
        O.comDica(r, () => {
          if (!v) return [`${e.nome} · ${nomeMes(p)}`, [{ valor: "sem dado", nome: "" }]];
          const linhas = [{ cor: O.STATUS[v[3]].cor, valor: O.STATUS[v[3]].nome, nome: "" }];
          linhas.push({ valor: v[0] != null ? `${fmt(v[0], 1)} mm` : `${fmt(v[1], 1)} mm`, nome: v[0] != null ? "no mês" : "soma parcial (não é o total)" });
          if (v[2] != null) linhas.push({ valor: `${fmt(v[2])}%`, nome: "dos dias medidos" });
          return [`${e.nome} · ${nomeMes(p)}`, linhas];
        });
      });
    });
    $("grafico-qualidade").replaceChildren(svg);
    O.legenda("legenda-qualidade", [["", "var(--bom)", "completo e coerente"], ["", "var(--atencao)", "incompleto"],
      ["", "var(--critico)", "suspeito"], ["", "var(--vazio)", "sem dado"]]);
  }
  qualidade();
  O.aoRedimensionar($("grafico-qualidade"), qualidade);
})();
