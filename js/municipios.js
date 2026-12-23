/* Municípios do Maranhão — fonte: IBGE (217 municípios) */
window.MUNICIPIOS_MA = ["Afonso Cunha","Alcântara","Aldeias Altas","Altamira do Maranhão","Alto Alegre do Maranhão","Alto Alegre do Pindaré","Alto Parnaíba","Amapá do Maranhão","Amarante do Maranhão","Anajatuba","Anapurus","Apicum-Açu","Araguanã","Araioses","Arame","Arari","Axixá","Açailândia","Bacabal","Bacabeira","Bacuri","Bacurituba","Balsas","Barra do Corda","Barreirinhas","Barão de Grajaú","Bela Vista do Maranhão","Belágua","Benedito Leite","Bequimão","Bernardo do Mearim","Boa Vista do Gurupi","Bom Jardim","Bom Jesus das Selvas","Bom Lugar","Brejo","Brejo de Areia","Buriti","Buriti Bravo","Buriticupu","Buritirana","Cachoeira Grande","Cajapió","Cajari","Campestre do Maranhão","Cantanhede","Capinzal do Norte","Carolina","Carutapera","Caxias","Cedral","Central do Maranhão","Centro Novo do Maranhão","Centro do Guilherme","Chapadinha","Cidelândia","Codó","Coelho Neto","Colinas","Conceição do Lago-Açu","Coroatá","Cururupu","Cândido Mendes","Davinópolis","Dom Pedro","Duque Bacelar","Esperantinópolis","Estreito","Feira Nova do Maranhão","Fernando Falcão","Formosa da Serra Negra","Fortaleza dos Nogueiras","Fortuna","Godofredo Viana","Gonçalves Dias","Governador Archer","Governador Eugênio Barros","Governador Luiz Rocha","Governador Newton Bello","Governador Nunes Freire","Grajaú","Graça Aranha","Guimarães","Humberto de Campos","Icatu","Igarapé Grande","Igarapé do Meio","Imperatriz","Itaipava do Grajaú","Itapecuru Mirim","Itinga do Maranhão","Jatobá","Jenipapo dos Vieiras","Joselândia","João Lisboa","Junco do Maranhão","Lago Verde","Lago da Pedra","Lago do Junco","Lago dos Rodrigues","Lagoa Grande do Maranhão","Lagoa do Mato","Lajeado Novo","Lima Campos","Loreto","Luís Domingues","Magalhães de Almeida","Maracaçumé","Marajá do Sena","Maranhãozinho","Mata Roma","Matinha","Matões","Matões do Norte","Milagres do Maranhão","Mirador","Miranda do Norte","Mirinzal","Montes Altos","Monção","Morros","Nina Rodrigues","Nova Colinas","Nova Iorque","Nova Olinda do Maranhão","Olho d'Água das Cunhãs","Olinda Nova do Maranhão","Palmeirândia","Paraibano","Parnarama","Passagem Franca","Pastos Bons","Paulino Neves","Paulo Ramos","Paço do Lumiar","Pedreiras","Pedro do Rosário","Penalva","Peri Mirim","Peritoró","Pindaré-Mirim","Pinheiro","Pio XII","Pirapemas","Porto Franco","Porto Rico do Maranhão","Poção de Pedras","Presidente Dutra","Presidente Juscelino","Presidente Médici","Presidente Sarney","Presidente Vargas","Primeira Cruz","Raposa","Riachão","Ribamar Fiquene","Ribeirãozinho do Maranhão","Rosário","Sambaíba","Santa Filomena do Maranhão","Santa Helena","Santa Inês","Santa Luzia","Santa Luzia do Paruá","Santa Quitéria do Maranhão","Santa Rita","Santana do Maranhão","Santo Amaro do Maranhão","Santo Antônio dos Lopes","Satubinha","Senador Alexandre Costa","Senador La Rocque","Serrano do Maranhão","Sucupira do Norte","Sucupira do Riachão","São Benedito do Rio Preto","São Bento","São Bernardo","São Domingos do Azeitão","São Domingos do Maranhão","São Francisco do Brejão","São Francisco do Maranhão","São Félix de Balsas","São José de Ribamar","São José dos Basílios","São João Batista","São João do Carú","São João do Paraíso","São João do Soter","São João dos Patos","São Luís","São Luís Gonzaga do Maranhão","São Mateus do Maranhão","São Pedro da Água Branca","São Pedro dos Crentes","São Raimundo das Mangabeiras","São Raimundo do Doca Bezerra","São Roberto","São Vicente Ferrer","Sítio Novo","Tasso Fragoso","Timbiras","Timon","Trizidela do Vale","Tufilândia","Tuntum","Turiaçu","Turilândia","Tutóia","Urbano Santos","Vargem Grande","Viana","Vila Nova dos Martírios","Vitorino Freire","Vitória do Mearim","Zé Doca","Água Doce do Maranhão"]
;
window.GRANDE_ILHA = ["São Luís","São José de Ribamar","Paço do Lumiar","Raposa"];

/* Classificador offline de Bioma (IBGE / Sistema Costeiro-Marinho) para o Maranhão e entorno. */
(function () {
  function normNome(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  function pointInPolygon(lat, lng, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const yi = poly[i][0], xi = poly[i][1];
      const yj = poly[j][0], xj = poly[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  const BIOMA_COSTEIRO = "Zona Costeira e Marinha (Manguezal/Restinga)";
  const BIOMA_CAATINGA = "Caatinga";
  const BIOMA_AMAZONIA = "Amazônia";
  const BIOMA_CERRADO = "Cerrado";

  function legalFallback(lat, lng, bioma) {
    if (window.BiomasMA?.classificarRecorteLegal) {
      return window.BiomasMA.classificarRecorteLegal(lat, lng, bioma);
    }
    const amazoniaLegal = lng < -44.0;
    const recorteLabel = amazoniaLegal
      ? "Amazônia Legal (Oeste de 44° W)"
      : "Fora da Amazônia Legal (Leste de 44° W)";
    const reservaLegalRef = amazoniaLegal && bioma === BIOMA_AMAZONIA
      ? "RL 80% (floresta na Amazônia Legal — art. 12, I, a)"
      : amazoniaLegal && bioma === BIOMA_CERRADO
        ? "RL 35% (cerrado na Amazônia Legal — art. 12, I, b)"
        : amazoniaLegal
          ? "RL 80% floresta / 35% cerrado / 20% campos (art. 12, I)"
          : "RL 20% (fora da Amazônia Legal — art. 12, II)";
    return { amazoniaLegal, recorteLabel, reservaLegalRef };
  }

  // Litoral Ocidental (Reentrâncias Maranhenses + Golfão Maranhense / Ilha de São Luís / Alcântara)
  const POLY_COSTA_OCIDENTAL = [
    [-0.80, -46.20], [-0.50, -44.00], [-1.80, -43.50], [-2.30, -43.80],
    [-2.55, -44.00], [-2.82, -44.10], [-2.82, -44.45], [-2.50, -44.58],
    [-2.15, -44.70], [-1.95, -44.98], [-1.72, -45.40], [-1.52, -45.80],
    [-1.28, -46.08]
  ];

  // Litoral Oriental (Lençóis Maranhenses + Delta do Parnaíba)
  const POLY_COSTA_ORIENTAL = [
    [-1.80, -43.50], [-1.80, -41.50], [-2.90, -41.60], [-2.95, -41.95],
    [-2.85, -42.35], [-2.78, -42.65], [-2.70, -43.05], [-2.62, -43.45],
    [-2.70, -43.95], [-2.30, -43.80]
  ];

  // Transição/Domínio Caatinga (extremo leste/nordeste do MA + Nordeste semiárido a leste do Rio Parnaíba)
  const POLY_CAATINGA = [
    [-2.84, -41.88], [-2.95, -41.88], [-3.10, -42.05], [-3.80, -42.15],
    [-5.50, -42.20], [-7.00, -42.10], [-9.50, -43.00], [-15.50, -43.00],
    [-15.50, -37.00], [-2.50, -34.50], [-2.84, -41.60]
  ];

  // Domínio Amazônico (noroeste, oeste, Baixada, São Luís e centro-norte do MA)
  const POLY_AMAZONIA = [
    [-1.00, -43.95], [-2.65, -43.95], [-3.05, -44.10], [-3.45, -44.15],
    [-3.80, -44.30], [-4.15, -44.45], [-4.65, -44.85], [-5.05, -45.45],
    [-5.15, -46.20], [-5.40, -46.95], [-5.25, -47.55], [-5.45, -48.60],
    [-12.00, -49.50], [-12.00, -74.00], [5.50, -74.00], [5.50, -43.95]
  ];

  const MUN_COSTEIROS = new Set([
    ...window.GRANDE_ILHA,
    "Alcântara", "Apicum-Açu", "Bacuri", "Cândido Mendes", "Carutapera", "Cedral",
    "Cururupu", "Godofredo Viana", "Guimarães", "Humberto de Campos", "Icatu",
    "Luís Domingues", "Paulino Neves", "Porto Rico do Maranhão", "Primeira Cruz",
    "Santo Amaro do Maranhão", "Serrano do Maranhão", "Turiaçu", "Tutóia",
    "Água Doce do Maranhão", "Araioses"
  ].map(normNome));

  // Alinhado ao IBGE 1:250.000: Grande Ilha e litoral ocidental pertencem ao bioma Amazônia;
  // Imperatriz pertence ao Cerrado (dentro da Amazônia Legal, oeste de 44° W).
  const MUN_AMAZONIA = new Set([
    ...window.GRANDE_ILHA,
    "Açailândia", "Alcântara", "Altamira do Maranhão", "Alto Alegre do Maranhão", "Alto Alegre do Pindaré",
    "Amapá do Maranhão", "Anajatuba", "Apicum-Açu", "Araguanã", "Arame", "Arari", "Axixá",
    "Bacabal", "Bacabeira", "Bacuri", "Bacurituba", "Bela Vista do Maranhão", "Bequimão",
    "Boa Vista do Gurupi", "Bom Jardim", "Bom Jesus das Selvas", "Bom Lugar",
    "Brejo de Areia", "Buriticupu", "Buritirana", "Cajapió", "Cajari", "Cândido Mendes", "Cantanhede",
    "Carutapera", "Cedral", "Centro Novo do Maranhão", "Centro do Guilherme", "Cidelândia", "Conceição do Lago-Açu",
    "Cururupu", "Davinópolis", "Godofredo Viana", "Governador Newton Bello", "Governador Nunes Freire", "Guimarães",
    "Igarapé do Meio", "Itapecuru Mirim", "Itinga do Maranhão", "João Lisboa", "Junco do Maranhão",
    "Lago Verde", "Lago da Pedra", "Lago do Junco", "Lago dos Rodrigues", "Luís Domingues", "Maracaçumé",
    "Marajá do Sena", "Maranhãozinho", "Matinha", "Matões do Norte", "Miranda do Norte",
    "Mirinzal", "Monção", "Nova Olinda do Maranhão", "Olho d'Água das Cunhãs",
    "Olinda Nova do Maranhão", "Palmeirândia", "Paulo Ramos", "Pedro do Rosário",
    "Penalva", "Peri Mirim", "Pindaré-Mirim", "Pinheiro", "Pio XII", "Porto Rico do Maranhão", "Presidente Médici",
    "Presidente Sarney", "Rosário", "Santa Helena", "Santa Inês", "Santa Luzia",
    "Santa Luzia do Paruá", "Santa Rita", "São Bento", "São Francisco do Brejão",
    "São João Batista", "São João do Carú", "São Luís Gonzaga do Maranhão",
    "São Mateus do Maranhão", "São Pedro da Água Branca", "São Vicente Ferrer",
    "Satubinha", "Senador La Rocque", "Serrano do Maranhão", "Tufilândia", "Turiaçu", "Turilândia",
    "Viana", "Vila Nova dos Martírios", "Vitorino Freire", "Vitória do Mearim", "Zé Doca"
  ].map(normNome));

  // Alinhado ao IBGE 1:250.000: Araioses possui faixa leste no bioma Caatinga (sede em Cerrado).
  const MUN_CAATINGA_TRANSICAO = new Set(["Araioses"].map(normNome));
  const MUN_MA_SET = new Set((window.MUNICIPIOS_MA || []).map(normNome));

  window.detectarBioma = function detectarBioma(lat, lng, municipio) {
    const la = Number(lat);
    const lo = Number(lng);
    if (Number.isFinite(la) && Number.isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180) {
      // 1) Prioriza os polígonos oficiais exatos do IBGE (1:250.000) carregados offline
      const exato = window.BiomasMA?.detectarSincrono?.(la, lo);
      if (exato) return exato;

      // 2) Fallback geométrico enquanto data/biomas-ma.json carrega ou fora do recorte do MA
      const sistemaCosteiro = pointInPolygon(la, lo, POLY_COSTA_OCIDENTAL) || pointInPolygon(la, lo, POLY_COSTA_ORIENTAL);
      const bioma = pointInPolygon(la, lo, POLY_CAATINGA)
        ? BIOMA_CAATINGA
        : pointInPolygon(la, lo, POLY_AMAZONIA)
          ? BIOMA_AMAZONIA
          : BIOMA_CERRADO;
      const legal = legalFallback(la, lo, bioma);
      const partes = ["Estimativa local (aguardando IBGE 1:250k)"];
      if (sistemaCosteiro) partes.push("Sistema Costeiro-Marinho");
      partes.push(legal.recorteLabel);
      return {
        bioma,
        sistemaCosteiro,
        amazoniaLegal: legal.amazoniaLegal,
        recorteLabel: legal.recorteLabel,
        reservaLegalRef: legal.reservaLegalRef,
        origem: "gps",
        precisao: "fallback",
        detalhe: partes.join(" · ")
      };
    }

    const key = normNome(municipio);
    if (!key) return null;
    const sistemaCosteiro = MUN_COSTEIROS.has(key);
    if (MUN_AMAZONIA.has(key)) {
      return {
        bioma: BIOMA_AMAZONIA,
        sistemaCosteiro,
        amazoniaLegal: null,
        recorteLabel: "",
        reservaLegalRef: "",
        origem: "municipio",
        precisao: "municipio",
        detalhe: sistemaCosteiro
          ? "Município em bioma Amazônia · Também em Sistema Costeiro-Marinho (IBGE 1:250.000) — informe GPS para ponto exato"
          : "Município em bioma Amazônia (IBGE 1:250.000) — informe GPS para confirmar recorte legal (44° W)"
      };
    }
    if (MUN_MA_SET.has(key)) {
      const notaCaat = MUN_CAATINGA_TRANSICAO.has(key) ? " · Faixa leste do município em Caatinga" : "";
      return {
        bioma: BIOMA_CERRADO,
        sistemaCosteiro,
        amazoniaLegal: null,
        recorteLabel: "",
        reservaLegalRef: "",
        origem: "municipio",
        precisao: "municipio",
        detalhe: sistemaCosteiro
          ? `Município em bioma Cerrado · Também em Sistema Costeiro-Marinho (IBGE 1:250.000)${notaCaat} — informe GPS para ponto exato`
          : `Município em bioma Cerrado (IBGE 1:250.000)${notaCaat} — informe GPS para confirmar recorte legal (44° W)`
      };
    }
    return null;
  };
})();
