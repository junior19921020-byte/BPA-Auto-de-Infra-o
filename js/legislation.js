/*
 * Catálogo de Legislação Embarcada — Batalhão de Polícia Ambiental (PMMA)
 *
 * Esfera federal/estadual: Decreto Federal nº 6.514/2008 combinado com a
 * Lei Estadual nº 5.405/1992 (Código de Proteção do Meio Ambiente do MA)
 * e rito processual da IN SEMA nº 01/2024.
 * Esfera municipal (Grande Ilha): Lei Municipal nº 7.031/2022 — São Luís.
 *
 * Tipos de cálculo (calc.tipo):
 *  - fixo_unidade   : valor fixo × quantidade (unidade/ha/indivíduo/m³)
 *  - faixa_unidade  : valor arbitrado dentro da faixa [min,max] × quantidade
 *  - base_acrescimo : multa base (fixa ou faixa) + acréscimo × quantidade (kg, indivíduo…)
 *  - faixa_total    : valor único arbitrado dentro da faixa [min,max]
 *
 * ATENÇÃO: os valores devem ser conferidos periodicamente com o texto
 * legal vigente publicado no Diário Oficial antes do uso operacional.
 */
(function () {
  const FED = "Decreto Federal nº 6.514/2008 c/c Lei Estadual nº 5.405/1992";
  const LEI_FED = "Lei Federal nº 9.605/1998";

  window.LEGISLACAO = [
    // ---------------- FAUNA ----------------
    {
      id: "D6514-A24-I", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 24, inciso I",
      titulo: "Caça/apanha de fauna silvestre (espécie não ameaçada)",
      resumo: "Matar, perseguir, caçar, apanhar, coletar, utilizar espécimes da fauna silvestre, nativos ou em rota migratória, sem a devida permissão, licença ou autorização da autoridade competente, ou em desacordo com a obtida — espécie não constante de listas oficiais de risco ou ameaça de extinção.",
      base: LEI_FED + ", art. 29",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "indivíduo" },
      palavras: "caça caçar matar apanhar ave passarinho gaiola animal silvestre fauna captura"
    },
    {
      id: "D6514-A24-II", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 24, inciso II",
      titulo: "Caça/apanha de fauna silvestre (espécie ameaçada / CITES)",
      resumo: "Mesma conduta do caput do art. 24, quando o espécime pertencer a espécie constante de listas oficiais de fauna brasileira ameaçada de extinção, inclusive da Convenção CITES.",
      base: LEI_FED + ", art. 29",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "indivíduo" },
      palavras: "caça ameaçada extinção cites peixe-boi arara papagaio onça fauna"
    },
    {
      id: "D6514-A28", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 28",
      titulo: "Introdução de espécime animal sem licença",
      resumo: "Introduzir espécime animal silvestre, nativo ou exótico, no País ou fora de sua área de distribuição natural, sem parecer técnico oficial favorável e licença expedida pela autoridade ambiental competente.",
      base: LEI_FED + ", art. 31",
      calc: { tipo: "base_acrescimo", base: 2000, acrescimo: 200, unidade: "indivíduo excedente",
              nota: "Acréscimo de R$ 5.000,00 por indivíduo quando espécie ameaçada (ajuste o acréscimo)." },
      palavras: "introduzir exótica espécie soltura invasora fauna"
    },
    {
      id: "D6514-A29", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 29 (red. Decreto nº 12.877/2026)",
      titulo: "Abuso, maus-tratos, ferir ou mutilar animais",
      resumo: "Praticar ato de abuso, maus-tratos, ferir ou mutilar animais silvestres, domésticos ou domesticados, nativos ou exóticos. Redação conforme Decreto nº 12.877/2026.",
      base: LEI_FED + ", art. 32",
      calc: { tipo: "faixa_unidade", min: 500, max: 3000, unidade: "indivíduo" },
      palavras: "maus-tratos maus tratos ferir mutilar cão gato cavalo abuso animal doméstico"
    },

    // ---------------- PESCA ----------------
    {
      id: "D6514-A35", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 35",
      titulo: "Pesca em período ou local proibido",
      resumo: "Pescar em período ou local no qual a pesca seja proibida (defeso, áreas interditadas). Inclui pesca com petrechos, técnicas e métodos não permitidos e de espécies com tamanho inferior ao permitido (parágrafo único).",
      base: LEI_FED + ", art. 34",
      calc: { tipo: "base_acrescimo", min: 700, max: 100000, acrescimo: 20, unidade: "kg ou fração do pescado" },
      palavras: "pesca defeso pescado peixe rede malha camarão caranguejo andada piracema kg"
    },

    // ---------------- FLORA ----------------
    {
      id: "D6514-A43", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 43",
      titulo: "Destruir/danificar vegetação em APP",
      resumo: "Destruir ou danificar florestas ou demais formas de vegetação natural ou utilizá-las com infringência das normas de proteção em área considerada de preservação permanente, sem autorização do órgão competente, quando exigível.",
      base: LEI_FED + ", art. 38",
      calc: { tipo: "faixa_unidade", min: 5000, max: 50000, unidade: "hectare ou fração" },
      palavras: "app preservação permanente mangue manguezal margem rio desmatamento vegetação"
    },
    {
      id: "D6514-A44-HA", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 44 (por hectare)",
      titulo: "Cortar árvores em APP — por hectare",
      resumo: "Cortar árvores em área considerada de preservação permanente ou cuja espécie seja especialmente protegida, sem permissão da autoridade competente — cálculo por hectare ou fração.",
      base: LEI_FED + ", art. 39",
      calc: { tipo: "faixa_unidade", min: 5000, max: 20000, unidade: "hectare ou fração" },
      palavras: "corte árvore app hectare"
    },
    {
      id: "D6514-A44-UN", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 44 (por árvore/m³)",
      titulo: "Cortar árvores em APP — por árvore ou m³",
      resumo: "Cortar árvores em área considerada de preservação permanente ou cuja espécie seja especialmente protegida, sem permissão — cálculo por árvore, metro cúbico ou fração.",
      base: LEI_FED + ", art. 39",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "árvore, m³ ou fração" },
      palavras: "corte árvore app m3 metro cúbico babaçu"
    },
    {
      id: "D6514-A45", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 45",
      titulo: "Extração mineral em floresta pública ou APP",
      resumo: "Extrair de florestas de domínio público ou áreas de preservação permanente, sem prévia autorização, pedra, areia, cal ou qualquer espécie de minerais.",
      base: LEI_FED + ", art. 44",
      calc: { tipo: "faixa_unidade", min: 5000, max: 50000, unidade: "hectare ou fração" },
      palavras: "areia pedra piçarra extração app duna mineral"
    },
    {
      id: "D6514-A46", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 46",
      titulo: "Produção de carvão vegetal sem licença",
      resumo: "Transformar madeira oriunda de floresta ou demais formas de vegetação nativa em carvão, para fins industriais, energéticos ou para qualquer outra exploração, sem licença ou em desacordo com as determinações legais.",
      base: LEI_FED + ", art. 45",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "m³ de carvão (mdc)" },
      palavras: "carvão carvoaria forno mdc lenha"
    },
    {
      id: "D6514-A47", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 47",
      titulo: "Madeira/produto florestal sem DOF",
      resumo: "Receber ou adquirir, para fins comerciais ou industriais, madeira serrada ou em tora, lenha, carvão ou outros produtos de origem vegetal, sem exigir a exibição de licença do vendedor (DOF/GF), outorgada pela autoridade competente, e sem munir-se da via que deverá acompanhar o produto até o final beneficiamento. Inclui vender, expor, ter em depósito, transportar ou guardar (§1º).",
      base: LEI_FED + ", art. 46",
      calc: { tipo: "fixo_unidade", valor: 300, unidade: "m³, estéreo, kg ou mdc" },
      palavras: "madeira dof guia florestal transporte serraria tora lenha caminhão"
    },
    {
      id: "D6514-A48", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 48",
      titulo: "Impedir regeneração natural",
      resumo: "Impedir ou dificultar a regeneração natural de florestas ou demais formas de vegetação nativa em unidades de conservação ou outras áreas especialmente protegidas, quando couber, área de preservação permanente, reserva legal ou demais locais cuja regeneração tenha sido indicada pela autoridade ambiental competente.",
      base: LEI_FED + ", art. 48",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "hectare ou fração" },
      palavras: "regeneração impedir pastagem gado app reserva legal"
    },
    {
      id: "D6514-A49", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 49",
      titulo: "Destruir vegetação objeto de especial preservação",
      resumo: "Destruir ou danificar florestas ou qualquer tipo de vegetação nativa, objeto de especial preservação, não passíveis de autorização para exploração ou supressão.",
      base: LEI_FED + ", art. 38-A",
      calc: { tipo: "fixo_unidade", valor: 6000, unidade: "hectare ou fração" },
      palavras: "especial preservação mata atlântica vegetação nativa destruir"
    },
    {
      id: "D6514-A50", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 50",
      titulo: "Desmatamento de vegetação nativa sem autorização",
      resumo: "Destruir ou danificar florestas ou qualquer tipo de vegetação nativa ou de espécies nativas plantadas, objeto de especial preservação, sem autorização ou licença da autoridade ambiental competente.",
      base: LEI_FED + ", arts. 38, 38-A e 50",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "hectare ou fração" },
      palavras: "desmatamento supressão vegetação nativa cerrado amazônia derrubada"
    },
    {
      id: "D6514-A57", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 57",
      titulo: "Motosserra sem licença",
      resumo: "Comercializar, portar ou utilizar em floresta ou demais formas de vegetação, motosserra sem licença ou registro da autoridade ambiental competente.",
      base: LEI_FED + ", art. 51",
      calc: { tipo: "fixo_unidade", valor: 1000, unidade: "motosserra" },
      palavras: "motosserra moto-serra serra elétrica registro"
    },
    {
      id: "D6514-A58", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 58",
      titulo: "Uso de fogo sem autorização",
      resumo: "Fazer uso de fogo em áreas agropastoris sem autorização do órgão competente ou em desconformidade com a obtida.",
      base: LEI_FED + ", art. 41",
      calc: { tipo: "fixo_unidade", valor: 1000, unidade: "hectare ou fração" },
      palavras: "fogo queimada incêndio roça coivara"
    },
    {
      id: "D6514-A59", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 59",
      titulo: "Balões",
      resumo: "Fabricar, vender, transportar ou soltar balões que possam provocar incêndios nas florestas e demais formas de vegetação, em áreas urbanas ou qualquer tipo de assentamento humano.",
      base: LEI_FED + ", art. 42",
      calc: { tipo: "faixa_unidade", min: 1000, max: 10000, unidade: "balão" },
      palavras: "balão balões são joão festa junina"
    },

    // ---------------- POLUIÇÃO / MINERAÇÃO ----------------
    {
      id: "D6514-A61", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 61",
      titulo: "Causar poluição",
      resumo: "Causar poluição de qualquer natureza em níveis tais que resultem ou possam resultar em danos à saúde humana, ou que provoquem a mortandade de animais ou a destruição significativa da biodiversidade.",
      base: LEI_FED + ", art. 54",
      calc: { tipo: "faixa_total", min: 5000, max: 50000000 },
      palavras: "poluição esgoto efluente lixo resíduo óleo mortandade contaminação"
    },
    {
      id: "D6514-A63", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 63",
      titulo: "Lavra/extração mineral sem autorização",
      resumo: "Executar pesquisa, lavra ou extração de minerais sem a competente autorização, permissão, concessão ou licença da autoridade ambiental competente ou em desacordo com a obtida.",
      base: LEI_FED + ", art. 55",
      calc: { tipo: "faixa_unidade", min: 1500, max: 3000, unidade: "hectare ou fração" },
      palavras: "mineração garimpo lavra areia extração piçarreira"
    },
    {
      id: "D6514-A68", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 68",
      titulo: "Veículo em desacordo com limites ambientais",
      resumo: "Conduzir, permitir ou autorizar a condução de veículo automotor em desacordo com os limites e exigências ambientais previstos na legislação (emissão de poluentes e ruído).",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 1000, max: 10000 },
      palavras: "veículo fumaça preta emissão escapamento ruído"
    },

    // ---------------- LICENCIAMENTO ----------------
    {
      id: "D6514-A66", esfera: "federal", categoria: "Licenciamento",
      norma: FED, artigo: "Art. 66",
      titulo: "Atividade potencialmente poluidora sem licença",
      resumo: "Construir, reformar, ampliar, instalar ou fazer funcionar estabelecimentos, atividades, obras ou serviços utilizadores de recursos ambientais, considerados efetiva ou potencialmente poluidores, sem licença ou autorização dos órgãos ambientais competentes, em desacordo com a licença obtida ou contrariando as normas legais e regulamentos pertinentes.",
      base: LEI_FED + ", art. 60",
      calc: { tipo: "faixa_total", min: 500, max: 10000000 },
      palavras: "licença licenciamento empreendimento obra posto lava-jato funcionamento sema"
    },

    // ---------------- ADMINISTRAÇÃO AMBIENTAL ----------------
    {
      id: "D6514-A79", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 79",
      titulo: "Descumprimento de embargo",
      resumo: "Descumprir embargo de obra ou atividade e suas respectivas áreas.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 10000, max: 1000000 },
      palavras: "embargo descumprir interdição desobediência"
    },

    // ---------------- MUNICIPAL — GRANDE ILHA ----------------
    {
      id: "LM7031-LEVE", esfera: "municipal", categoria: "Grande Ilha",
      norma: "Lei Municipal nº 7.031/2022 (São Luís)", artigo: "Poluição Sonora — Infração Leve",
      titulo: "Poluição sonora — infração leve",
      resumo: "Emissão de sons e ruídos acima dos limites estabelecidos para a zona e horário, classificada como infração de natureza leve (ex.: som automotivo, aparelhagem em via pública ou estabelecimento).",
      base: "Lei Municipal nº 7.031/2022",
      calc: { tipo: "faixa_total", min: 500, max: 2000,
              nota: "Valores de referência configuráveis — conferir tabela vigente da Lei nº 7.031/2022." },
      palavras: "som paredão ruído barulho sonora decibel automotivo bar"
    },
    {
      id: "LM7031-MEDIA", esfera: "municipal", categoria: "Grande Ilha",
      norma: "Lei Municipal nº 7.031/2022 (São Luís)", artigo: "Poluição Sonora — Infração Média",
      titulo: "Poluição sonora — infração média",
      resumo: "Emissão de sons e ruídos acima dos limites legais com reincidência, em período noturno, ou próximo a zonas sensíveis (hospitais, escolas), classificada como infração de natureza média.",
      base: "Lei Municipal nº 7.031/2022",
      calc: { tipo: "faixa_total", min: 2001, max: 10000,
              nota: "Valores de referência configuráveis — conferir tabela vigente da Lei nº 7.031/2022." },
      palavras: "som paredão ruído barulho sonora decibel reincidência noturno"
    }
  ];

  window.CATEGORIAS = ["Fauna", "Flora", "Pesca", "Poluição", "Licenciamento", "Administração", "Grande Ilha"];

  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  /** Texto descritivo da faixa de multa. */
  window.descreverFaixa = function (calc) {
    switch (calc.tipo) {
      case "fixo_unidade": return `${brl(calc.valor)} por ${calc.unidade}`;
      case "faixa_unidade": return `${brl(calc.min)} a ${brl(calc.max)} por ${calc.unidade}`;
      case "base_acrescimo":
        return (calc.base != null ? brl(calc.base) : `${brl(calc.min)} a ${brl(calc.max)}`) +
          ` + ${brl(calc.acrescimo)} por ${calc.unidade}`;
      case "faixa_total": return `${brl(calc.min)} a ${brl(calc.max)}`;
      default: return "—";
    }
  };

  /**
   * Calcula a multa.
   * @param calc regra do artigo
   * @param p { quantidade, valorBase, acrescimo }
   */
  window.calcularMulta = function (calc, p) {
    const q = Math.max(0, Number(p.quantidade) || 0);
    const clamp = (v) => Math.min(calc.max, Math.max(calc.min, Number(v) || calc.min));
    switch (calc.tipo) {
      case "fixo_unidade": return { total: calc.valor * q, memoria: `${brl(calc.valor)} × ${q} ${calc.unidade}` };
      case "faixa_unidade": {
        const b = clamp(p.valorBase);
        return { total: b * q, memoria: `${brl(b)} × ${q} ${calc.unidade}` };
      }
      case "base_acrescimo": {
        const b = calc.base != null ? calc.base : clamp(p.valorBase);
        const a = p.acrescimo != null && p.acrescimo !== "" ? Number(p.acrescimo) : calc.acrescimo;
        return { total: b + a * q, memoria: `${brl(b)} (base) + ${brl(a)} × ${q} ${calc.unidade}` };
      }
      case "faixa_total": {
        const b = clamp(p.valorBase);
        return { total: b, memoria: `Valor arbitrado: ${brl(b)} (faixa ${brl(calc.min)} a ${brl(calc.max)})` };
      }
      default: return { total: 0, memoria: "" };
    }
  };
})();
