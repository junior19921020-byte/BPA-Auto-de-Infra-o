/*
 * Catálogo Completo de Legislação Embarcada — Batalhão de Polícia Ambiental (PMMA)
 *
 * Esfera federal/estadual: Decreto Federal nº 6.514/2008 (arts. 24 a 92, c/ nota do art. 93),
 * atualizado pelos Decretos nº 12.189/2024 e nº 12.877/2026, combinado com a
 * Lei Federal nº 9.605/1998 (atualizada pela Lei nº 15.587/2026), Lei Estadual nº 5.405/1992
 * (Código de Proteção do Meio Ambiente do MA) e rito processual da IN SEMA nº 01/2024.
 * Esfera municipal (Grande Ilha): Lei Municipal nº 7.031/2022 — São Luís (Poluição Sonora).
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
  const LM7031 = "Lei Municipal nº 7.031/2022 (São Luís)";

  window.LEGISLACAO = [
    // ---------------- FAUNA (Arts. 24 a 34) ----------------
    {
      id: "D6514-A24-I", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 24, inciso I",
      titulo: "Caça/apanha de fauna silvestre (espécie não ameaçada)",
      resumo: "Matar, perseguir, caçar, apanhar, coletar, utilizar espécimes da fauna silvestre, nativos ou em rota migratória, sem a devida permissão, licença ou autorização da autoridade competente, ou em desacordo com a obtida — espécie não constante de listas oficiais de risco ou ameaça de extinção.",
      base: LEI_FED + ", art. 29",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "indivíduo",
              nota: "Aplica-se em dobro quando praticada com finalidade de vantagem pecuniária (§1º)." },
      palavras: "caça caçar matar apanhar ave passarinho gaiola animal silvestre fauna captura"
    },
    {
      id: "D6514-A24-II", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 24, inciso II",
      titulo: "Caça/apanha de fauna silvestre (espécie ameaçada / CITES)",
      resumo: "Matar, perseguir, caçar, apanhar, coletar ou utilizar espécime da fauna silvestre pertencente a espécie constante de listas oficiais de fauna brasileira ameaçada de extinção, inclusive da Convenção CITES.",
      base: LEI_FED + ", art. 29",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "indivíduo",
              nota: "Aplica-se em dobro quando praticada com finalidade de vantagem pecuniária (§1º)." },
      palavras: "caça ameaçada extinção cites peixe-boi arara papagaio onça fauna"
    },
    {
      id: "D6514-A24-P2", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 24, §2º",
      titulo: "Caça/apanha de fauna silvestre (por kg ou fração)",
      resumo: "Na impossibilidade de aplicação do critério de unidade por espécime para fixação da multa do art. 24 (ex.: carne de caça beneficiada ou fracionada), aplica-se o valor por quilograma ou fração.",
      base: LEI_FED + ", art. 29",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "kg ou fração" },
      palavras: "carne caça paca tatu veado quilograma kg fração fauna"
    },
    {
      id: "D6514-A24-P3", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 24, §3º, incisos I a III",
      titulo: "Impedir procriação, destruir ninho ou manter/comercializar fauna sem licença",
      resumo: "Impedir a procriação da fauna; modificar, danificar ou destruir ninho, abrigo ou criadouro natural; ou vender, expor à venda, exportar, adquirir, guardar, ter em cativeiro ou depósito, utilizar ou transportar ovos, larvas ou espécimes silvestres, bem como produtos e objetos deles oriundos, sem autorização ou em desacordo com a obtida.",
      base: LEI_FED + ", arts. 29, §1º, I e II, e 29-A (Lei nº 15.587/2026)",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "indivíduo ou objeto",
              nota: "R$ 5.000,00 por indivíduo quando espécie ameaçada/CITES; em dobro se vantagem pecuniária (§1º)." },
      palavras: "ninho abrigo criadouro ovo larva cativeiro venda transporte gaiola tráfico fauna"
    },
    {
      id: "D6514-A25", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 25",
      titulo: "Introdução ou reintrodução de espécime animal sem licença",
      resumo: "Introduzir espécime animal silvestre, nativo ou exótico, no País ou fora de sua área de distribuição natural, ou reintroduzir espécime da fauna silvestre na natureza, sem parecer técnico oficial favorável e licença expedida pela autoridade ambiental competente.",
      base: LEI_FED + ", art. 29-A (red. Lei nº 15.587/2026 — revogou o art. 31)",
      calc: { tipo: "base_acrescimo", base: 2000, acrescimo: 200, unidade: "indivíduo excedente",
              nota: "Acréscimo de R$ 5.000,00 por indivíduo excedente quando espécie ameaçada/CITES (ajuste o acréscimo)." },
      palavras: "introduzir reintroduzir exótica espécie soltura invasora fauna"
    },
    {
      id: "D6514-A26", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 26",
      titulo: "Exportar peles e couros de anfíbios e répteis sem autorização",
      resumo: "Exportar peles e couros de anfíbios e répteis em bruto, sem autorização da autoridade competente.",
      base: LEI_FED + ", art. 30",
      calc: { tipo: "base_acrescimo", base: 2000, acrescimo: 200, unidade: "unidade",
              nota: "Acréscimo de R$ 5.000,00 por unidade quando espécie ameaçada/CITES (ajuste o acréscimo)." },
      palavras: "pele couro anfíbio réptil jacaré cobra exportar fauna"
    },
    {
      id: "D6514-A27", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 27",
      titulo: "Caça profissional",
      resumo: "Praticar caça profissional no País.",
      base: LEI_FED + ", art. 29, §4º",
      calc: { tipo: "base_acrescimo", base: 5000, acrescimo: 500, unidade: "indivíduo capturado",
              nota: "Acréscimo de R$ 10.000,00 por indivíduo quando espécie ameaçada/CITES (ajuste o acréscimo)." },
      palavras: "caça profissional comércio caçador fauna"
    },
    {
      id: "D6514-A28", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 28",
      titulo: "Comercializar produtos ou instrumentos de caça/apanha",
      resumo: "Comercializar produtos, instrumentos e objetos que impliquem a caça, perseguição, destruição ou apanha de espécimes da fauna silvestre.",
      base: LEI_FED + ", art. 29",
      calc: { tipo: "base_acrescimo", base: 1000, acrescimo: 200, unidade: "unidade excedente" },
      palavras: "armadilha alçapão arapuca gaiola instrumento caça comércio venda fauna"
    },
    {
      id: "D6514-A29", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 29 (red. Decreto nº 12.877/2026)",
      titulo: "Abuso, maus-tratos, ferir ou mutilar animais",
      resumo: "Praticar ato de abuso, maus-tratos, ferir ou mutilar animais silvestres, domésticos ou domesticados, nativos ou exóticos. Considera circunstâncias agravantes do §1º (morte, sequela permanente, vulnerabilidade, abandono, reiteração, etc.).",
      base: LEI_FED + ", art. 32 (red. Lei nº 15.587/2026)",
      calc: { tipo: "faixa_unidade", min: 1500, max: 50000, unidade: "indivíduo",
              nota: "Redação do Decreto nº 12.877/2026. Em circunstâncias excepcionais (§2º e §3º: meio cruel, espécie ameaçada, uso de meios digitais, criança/adolescente), a multa pode ser majorada até 20× mediante decisão fundamentada." },
      palavras: "maus-tratos maus tratos ferir mutilar cão gato cavalo abuso abandono animal doméstico crueldade"
    },
    {
      id: "D6514-A30", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 30",
      titulo: "Molestar cetáceo, pinípede ou sirênio",
      resumo: "Molestar de forma intencional qualquer espécie de cetáceo (baleias, golfinhos, botos), pinípede (focas, leões-marinhos) ou sirênio (peixes-boi) em águas jurisdicionais brasileiras.",
      base: "Lei Federal nº 7.643/1987 e " + LEI_FED,
      calc: { tipo: "fixo_unidade", valor: 2500, unidade: "ocorrência" },
      palavras: "cetáceo baleia golfinho boto peixe-boi sirênio pinípede molestar fauna marinha"
    },
    {
      id: "D6514-A31", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 31",
      titulo: "Registro irregular de acervo faunístico (zoológico/criadouro)",
      resumo: "Deixar, o jardim zoológico e os criadouros autorizados, de ter o livro de registro do acervo faunístico, mantê-lo de forma irregular, deixar de registrar movimentação de plantel em sistemas oficiais ou fornecer dados inconsistentes/fraudados.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 500, max: 5000 },
      palavras: "zoológico criadouro livro registro plantel sisfauna fauna"
    },
    {
      id: "D6514-A32", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 32",
      titulo: "Falta de declaração de estoque de animais silvestres",
      resumo: "Deixar, o comerciante, de apresentar declaração de estoque e valores oriundos de comércio de animais silvestres.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 200, max: 10000 },
      palavras: "declaração estoque comerciante loja animal silvestre fauna"
    },
    {
      id: "D6514-A33", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 33",
      titulo: "Uso comercial de imagem de animal silvestre irregular",
      resumo: "Explorar ou fazer uso comercial de imagem de animal silvestre mantido irregularmente em cativeiro ou em situação de abuso ou maus-tratos (exceto fins jornalísticos, informativos, acadêmicos, científicos ou educacionais).",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 5000, max: 500000 },
      palavras: "imagem foto vídeo comercial rede social animal silvestre cativeiro maus-tratos fauna"
    },
    {
      id: "D6514-A34", esfera: "federal", categoria: "Fauna",
      norma: FED, artigo: "Art. 34",
      titulo: "Degradação em viveiros, açudes ou aquicultura pública",
      resumo: "Causar degradação em viveiros, açudes ou estação de aquicultura de domínio público.",
      base: LEI_FED + ", art. 33, parágrafo único, inciso I",
      calc: { tipo: "faixa_total", min: 5000, max: 500000 },
      palavras: "viveiro açude aquicultura degradação peixe estação pública fauna"
    },

    // ---------------- PESCA (Arts. 35 a 41) ----------------
    {
      id: "D6514-A35", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 35",
      titulo: "Pesca em período ou local proibido / petrecho proibido",
      resumo: "Pescar em período ou local no qual a pesca seja proibida (defeso, áreas interditadas). Inclui espécies preservadas ou com tamanho inferior, quantidades acima do permitido, petrechos/métodos proibidos, transporte/comércio sem comprovante de origem e espécies ornamentais sem autorização (parágrafo único).",
      base: LEI_FED + ", art. 34",
      calc: { tipo: "base_acrescimo", min: 700, max: 100000, acrescimo: 20, unidade: "kg ou fração do pescado",
              nota: "Art. 40: acréscimo de R$ 40,00/kg quando envolver espécies sobreexplotadas ou ameaçadas de sobreexplotação." },
      palavras: "pesca defeso pescado peixe rede malha camarão caranguejo andada piracema kg"
    },
    {
      id: "D6514-A36", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 36",
      titulo: "Pesca com explosivos ou substâncias tóxicas",
      resumo: "Pescar mediante a utilização de explosivos ou substâncias que, em contato com a água, produzam efeitos semelhantes, ou substâncias tóxicas, ou ainda por outro meio proibido pela autoridade competente.",
      base: LEI_FED + ", art. 35",
      calc: { tipo: "base_acrescimo", min: 700, max: 100000, acrescimo: 20, unidade: "kg ou fração do pescado" },
      palavras: "pesca explosivo bomba dinamite veneno timbó tóxica pesca"
    },
    {
      id: "D6514-A37", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 37",
      titulo: "Pesca sem cadastro, autorização, licença ou registro",
      resumo: "Exercer a pesca sem prévio cadastro, inscrição, autorização, licença, permissão ou registro do órgão competente, ou em desacordo com o obtido.",
      base: LEI_FED + ", art. 34",
      calc: { tipo: "base_acrescimo", min: 300, max: 10000, acrescimo: 20, unidade: "kg ou fração (ou espécime ornamental)" },
      palavras: "pesca licença registro rgp autorização sem cadastro amadora pesca"
    },
    {
      id: "D6514-A38", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 38",
      titulo: "Importar, exportar ou introduzir espécies aquáticas sem licença",
      resumo: "Importar ou exportar quaisquer espécies aquáticas, em qualquer estágio de desenvolvimento, bem como introduzir espécies nativas, exóticas ou não autóctones em águas jurisdicionais brasileiras, sem autorização ou licença do órgão competente.",
      base: LEI_FED + ", art. 29-A (red. Lei nº 15.587/2026 — revogou o art. 31)",
      calc: { tipo: "base_acrescimo", min: 3000, max: 50000, acrescimo: 20, unidade: "kg ou fração (ou espécime ornamental)",
              nota: "Aplica-se em dobro se houver dano ou destruição de recife de coral (§2º)." },
      palavras: "espécie aquática exótica importar exportar introduzir coral peixe pesca"
    },
    {
      id: "D6514-A39", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 39",
      titulo: "Explorar invertebrados aquáticos, algas ou corais sem autorização",
      resumo: "Explorar campos naturais de invertebrados aquáticos e algas, bem como recifes de coral, sem autorização do órgão ambiental competente, ou utilizar/armazenar/comercializar subprodutos ou fundear embarcação sobre bancos de moluscos ou corais.",
      base: LEI_FED + ", art. 34",
      calc: { tipo: "base_acrescimo", min: 500, max: 50000, acrescimo: 20, unidade: "kg ou espécime" },
      palavras: "coral alga ostra sururu marisco molusco invertebrado recife âncora pesca"
    },
    {
      id: "D6514-A41", esfera: "federal", categoria: "Pesca",
      norma: FED, artigo: "Art. 41",
      titulo: "Omissão de mapas de bordo pesqueiros",
      resumo: "Deixar, os comandantes de embarcações destinadas à pesca, de preencher e entregar, ao fim de cada viagem ou semanalmente, os mapas fornecidos pelo órgão competente.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "fixo_unidade", valor: 1000, unidade: "ocorrência" },
      palavras: "mapa bordo barco embarcação pesqueiro comandante pesca"
    },

    // ---------------- FLORA (Arts. 43 a 59) ----------------
    {
      id: "D6514-A43", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 43",
      titulo: "Destruir/danificar vegetação em APP",
      resumo: "Destruir ou danificar florestas ou demais formas de vegetação natural ou utilizá-las com infringência das normas de proteção em área considerada de preservação permanente (APP), sem autorização do órgão competente, quando exigível.",
      base: LEI_FED + ", art. 38",
      calc: { tipo: "faixa_unidade", min: 5000, max: 50000, unidade: "hectare ou fração",
              nota: "Art. 60: aplica-se em dobro se consumada com uso de fogo ou incêndio, ou se afetar terra indígena." },
      palavras: "app preservação permanente mangue manguezal margem rio desmatamento vegetação"
    },
    {
      id: "D6514-A44-HA", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 44 (por hectare)",
      titulo: "Cortar árvores em APP — por hectare",
      resumo: "Cortar árvores em área considerada de preservação permanente ou cuja espécie seja especialmente protegida, sem permissão da autoridade competente — cálculo por hectare ou fração.",
      base: LEI_FED + ", art. 39",
      calc: { tipo: "faixa_unidade", min: 5000, max: 20000, unidade: "hectare ou fração" },
      palavras: "corte árvore app hectare flora"
    },
    {
      id: "D6514-A44-UN", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 44 (por árvore/m³)",
      titulo: "Cortar árvores em APP — por árvore ou m³",
      resumo: "Cortar árvores em área considerada de preservação permanente ou cuja espécie seja especialmente protegida, sem permissão — cálculo por árvore, metro cúbico ou fração.",
      base: LEI_FED + ", art. 39",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "árvore, m³ ou fração" },
      palavras: "corte árvore app m3 metro cúbico babaçu flora"
    },
    {
      id: "D6514-A45", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 45",
      titulo: "Extração mineral em floresta pública ou APP",
      resumo: "Extrair de florestas de domínio público ou áreas de preservação permanente, sem prévia autorização, pedra, areia, cal ou qualquer espécie de minerais.",
      base: LEI_FED + ", art. 44",
      calc: { tipo: "faixa_unidade", min: 5000, max: 50000, unidade: "hectare ou fração" },
      palavras: "areia pedra piçarra extração app duna mineral flora"
    },
    {
      id: "D6514-A46", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 46",
      titulo: "Produção de carvão vegetal sem licença",
      resumo: "Transformar madeira oriunda de floresta ou demais formas de vegetação nativa em carvão, para fins industriais, energéticos ou para qualquer outra exploração, sem licença ou em desacordo com as determinações legais.",
      base: LEI_FED + ", art. 45",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "m³ de carvão (mdc)" },
      palavras: "carvão carvoaria forno mdc lenha flora"
    },
    {
      id: "D6514-A47", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 47",
      titulo: "Madeira/produto florestal sem DOF",
      resumo: "Receber ou adquirir, para fins comerciais ou industriais, madeira serrada ou em tora, lenha, carvão ou outros produtos de origem vegetal, sem exigir a exibição de licença do vendedor (DOF/GF) e sem munir-se da via que deve acompanhar o produto. Inclui vender, expor, ter em depósito, transportar ou guardar (§1º).",
      base: LEI_FED + ", art. 46",
      calc: { tipo: "fixo_unidade", valor: 300, unidade: "m³, estéreo, kg ou mdc" },
      palavras: "madeira dof guia florestal transporte serraria tora lenha caminhão flora"
    },
    {
      id: "D6514-A48", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 48",
      titulo: "Impedir regeneração natural",
      resumo: "Impedir ou dificultar a regeneração natural de florestas ou demais formas de vegetação nativa em unidades de conservação ou outras áreas especialmente protegidas, APP, reserva legal ou demais locais cuja regeneração tenha sido indicada pela autoridade ambiental competente.",
      base: LEI_FED + ", art. 48",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "hectare ou fração" },
      palavras: "regeneração impedir pastagem gado app reserva legal flora"
    },
    {
      id: "D6514-A49", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 49",
      titulo: "Destruir vegetação objeto de especial preservação",
      resumo: "Destruir ou danificar florestas ou qualquer tipo de vegetação nativa, objeto de especial preservação, não passíveis de autorização para exploração ou supressão.",
      base: LEI_FED + ", art. 38-A",
      calc: { tipo: "fixo_unidade", valor: 6000, unidade: "hectare ou fração",
              nota: "Art. 60: aplica-se em dobro se consumada com uso de fogo ou incêndio, ou se afetar terra indígena." },
      palavras: "especial preservação mata atlântica vegetação nativa destruir flora"
    },
    {
      id: "D6514-A50", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 50",
      titulo: "Desmatamento de vegetação nativa sem autorização",
      resumo: "Destruir ou danificar florestas ou qualquer tipo de vegetação nativa ou de espécies nativas plantadas, objeto de especial preservação, sem autorização ou licença da autoridade ambiental competente.",
      base: LEI_FED + ", arts. 38, 38-A e 50",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "hectare ou fração",
              nota: "Art. 60: aplica-se em dobro se consumada com uso de fogo ou incêndio, ou se afetar terra indígena." },
      palavras: "desmatamento supressão vegetação nativa cerrado amazônia derrubada flora"
    },
    {
      id: "D6514-A51", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 51",
      titulo: "Destruir/desmatar em Reserva Legal ou servidão florestal",
      resumo: "Destruir, desmatar, danificar ou explorar floresta ou qualquer tipo de vegetação nativa ou de espécies nativas plantadas, em área de reserva legal ou servidão florestal, de domínio público ou privado, sem autorização prévia ou em desacordo com a concedida.",
      base: LEI_FED + ", art. 38",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "hectare ou fração",
              nota: "Art. 60: aplica-se em dobro se consumada com uso de fogo ou incêndio, ou se afetar terra indígena." },
      palavras: "reserva legal servidão florestal desmatamento corte flora"
    },
    {
      id: "D6514-A51A", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 51-A",
      titulo: "Manejo florestal (PMFS) sem autorização ou em desacordo",
      resumo: "Executar manejo florestal sem autorização prévia do órgão ambiental competente, sem observar os requisitos técnicos estabelecidos em Plano de Manejo Florestal Sustentável (PMFS) ou em desacordo com a autorização concedida.",
      base: LEI_FED + ", art. 50-A",
      calc: { tipo: "fixo_unidade", valor: 1000, unidade: "hectare ou fração" },
      palavras: "manejo florestal pmfs exploração madeira autorização flora"
    },
    {
      id: "D6514-A52", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 52",
      titulo: "Desmatamento a corte raso fora de Reserva Legal",
      resumo: "Desmatar, a corte raso, florestas ou demais formações nativas, fora da reserva legal, sem autorização da autoridade competente.",
      base: LEI_FED + ", art. 50-A",
      calc: { tipo: "fixo_unidade", valor: 1000, unidade: "hectare ou fração" },
      palavras: "corte raso desmatamento fora reserva legal autorização flora"
    },
    {
      id: "D6514-A53", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 53",
      titulo: "Explorar/danificar vegetação nativa fora de Reserva Legal",
      resumo: "Explorar ou danificar floresta ou qualquer tipo de vegetação nativa ou de espécies nativas plantadas, localizada fora de área de reserva legal averbada, de domínio público ou privado, sem aprovação prévia ou em desacordo com a concedida.",
      base: LEI_FED + ", art. 50",
      calc: { tipo: "fixo_unidade", valor: 300, unidade: "hectare, unid., st, kg, mdc ou m³" },
      palavras: "explorar danificar vegetação fora reserva legal estéreo flora"
    },
    {
      id: "D6514-A54", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 54",
      titulo: "Produto/subproduto oriundo de área embargada",
      resumo: "Adquirir, intermediar, transportar ou comercializar produto ou subproduto de origem animal ou vegetal produzido sobre área objeto de embargo (condicionado à prévia divulgação oficial do embargo).",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "kg ou unidade" },
      palavras: "área embargada gado soja madeira compra transporte comércio flora"
    },
    {
      id: "D6514-A54A", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 54-A",
      titulo: "Produto oriundo de desmatamento irregular em UC",
      resumo: "Adquirir, intermediar, transportar ou comercializar produto ou subproduto de origem animal ou vegetal produzido sobre área objeto de desmatamento irregular, localizada no interior de unidade de conservação, após a sua criação.",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "fixo_unidade", valor: 500, unidade: "kg ou unidade" },
      palavras: "unidade conservação uc desmatamento gado madeira comércio transporte flora"
    },
    {
      id: "D6514-A55", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 55",
      titulo: "Deixar de averbar/inscrever a Reserva Legal",
      resumo: "Deixar de averbar a reserva legal (penalidade de advertência e multa diária por hectare ou fração da área de reserva legal).",
      base: "Lei Federal nº 12.651/2012",
      calc: { tipo: "faixa_unidade", min: 50, max: 500, unidade: "hectare ou fração (multa diária)" },
      palavras: "reserva legal averbar car registro imóvel rural flora"
    },
    {
      id: "D6514-A56", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 56",
      titulo: "Danificar plantas ornamentais públicas ou alheias",
      resumo: "Destruir, danificar, lesar ou maltratar, por qualquer modo ou meio, plantas de ornamentação de logradouros públicos ou em propriedade privada alheia.",
      base: LEI_FED + ", art. 49",
      calc: { tipo: "faixa_unidade", min: 100, max: 1000, unidade: "unidade ou m²" },
      palavras: "planta ornamental árvore urbana praça poda drástica calçada flora"
    },
    {
      id: "D6514-A57", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 57",
      titulo: "Motosserra sem licença",
      resumo: "Comercializar, portar ou utilizar em floresta ou demais formas de vegetação, motosserra sem licença ou registro da autoridade ambiental competente.",
      base: LEI_FED + ", art. 51",
      calc: { tipo: "fixo_unidade", valor: 1000, unidade: "motosserra" },
      palavras: "motosserra moto-serra serra elétrica registro flora"
    },
    {
      id: "D6514-A58", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 58 (red. Decreto nº 12.189/2024)",
      titulo: "Uso de fogo em áreas agropastoris sem autorização",
      resumo: "Fazer uso de fogo em áreas agropastoris sem autorização do órgão competente ou em desconformidade com a obtida.",
      base: LEI_FED + ", art. 41",
      calc: { tipo: "fixo_unidade", valor: 3000, unidade: "hectare ou fração",
              nota: "Valor atualizado pelo Decreto nº 12.189/2024 (anteriormente R$ 1.000,00/ha)." },
      palavras: "fogo queimada incêndio roça coivara pasto flora"
    },
    {
      id: "D6514-A58A", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 58-A (Decreto nº 12.189/2024)",
      titulo: "Provocar incêndio em floresta ou vegetação nativa",
      resumo: "Provocar incêndio em floresta ou qualquer forma de vegetação nativa.",
      base: LEI_FED + ", art. 41",
      calc: { tipo: "fixo_unidade", valor: 10000, unidade: "hectare ou fração" },
      palavras: "incêndio florestal fogo floresta vegetação nativa queimada flora"
    },
    {
      id: "D6514-A58B", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 58-B (Decreto nº 12.189/2024)",
      titulo: "Provocar incêndio em floresta cultivada",
      resumo: "Provocar incêndio em floresta cultivada (eucalipto, reflorestamento, silvicultura).",
      base: LEI_FED + ", art. 41",
      calc: { tipo: "fixo_unidade", valor: 5000, unidade: "hectare ou fração" },
      palavras: "incêndio floresta cultivada eucalipto reflorestamento fogo flora"
    },
    {
      id: "D6514-A58C", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 58-C (Decreto nº 12.189/2024)",
      titulo: "Omitir prevenção e combate a incêndios florestais",
      resumo: "Deixar de implementar, o responsável pelo imóvel rural, as ações de prevenção e de combate aos incêndios florestais em sua propriedade de acordo com as normas estabelecidas pelo Comitê Nacional de Manejo Integrado do Fogo e pelos órgãos competentes do Sisnama.",
      base: "Lei Federal nº 14.944/2024",
      calc: { tipo: "faixa_total", min: 5000, max: 10000000 },
      palavras: "prevenção combate incêndio aceiro brigada imóvel rural manejo integrado fogo flora"
    },
    {
      id: "D6514-A59", esfera: "federal", categoria: "Flora",
      norma: FED, artigo: "Art. 59",
      titulo: "Balões",
      resumo: "Fabricar, vender, transportar ou soltar balões que possam provocar incêndios nas florestas e demais formas de vegetação, em áreas urbanas ou qualquer tipo de assentamento humano.",
      base: LEI_FED + ", art. 42",
      calc: { tipo: "faixa_unidade", min: 1000, max: 10000, unidade: "balão" },
      palavras: "balão balões são joão festa junina incêndio flora"
    },

    // ---------------- POLUIÇÃO / MINERAÇÃO (Arts. 61–65, 67–71-A) ----------------
    {
      id: "D6514-A61", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 61",
      titulo: "Causar poluição",
      resumo: "Causar poluição de qualquer natureza em níveis tais que resultem ou possam resultar em danos à saúde humana, ou que provoquem a mortandade de animais ou a destruição significativa da biodiversidade.",
      base: LEI_FED + ", art. 54",
      calc: { tipo: "faixa_total", min: 5000, max: 50000000 },
      palavras: "poluição esgoto efluente lixo resíduo óleo mortandade contaminação água rio"
    },
    {
      id: "D6514-A62", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 62",
      titulo: "Poluição por resíduos, efluentes, óleo ou atmosférica",
      resumo: "Tornar área imprópria para ocupação humana; causar poluição atmosférica ou hídrica; dificultar uso de praias; lançar resíduos sólidos, líquidos ou gasosos, detritos, óleos ou substâncias oleosas em desacordo com a lei; deixar de adotar medidas de precaução; ou não dar destinação adequada a resíduos/embalagens/agrotóxicos.",
      base: LEI_FED + ", art. 54, §2º",
      calc: { tipo: "faixa_total", min: 5000, max: 50000000 },
      palavras: "lixo lixão entulho resíduo óleo esgoto fumaça atmosférica agrotóxico praia poluição"
    },
    {
      id: "D6514-A63", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 63",
      titulo: "Lavra/extração mineral sem autorização",
      resumo: "Executar pesquisa, lavra ou extração de minerais sem a competente autorização, permissão, concessão ou licença da autoridade ambiental competente ou em desacordo com a obtida (inclui deixar de recuperar a área explorada).",
      base: LEI_FED + ", art. 55",
      calc: { tipo: "faixa_unidade", min: 1500, max: 3000, unidade: "hectare ou fração" },
      palavras: "mineração garimpo lavra areia extração piçarreira pedra barro"
    },
    {
      id: "D6514-A64", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 64",
      titulo: "Substância tóxica, perigosa ou nociva em desacordo",
      resumo: "Produzir, processar, embalar, importar, exportar, comercializar, fornecer, transportar, armazenar, guardar, ter em depósito ou usar produto ou substância tóxica, perigosa ou nociva à saúde humana ou ao meio ambiente, em desacordo com as exigências legais ou regulamentares.",
      base: LEI_FED + ", art. 56",
      calc: { tipo: "faixa_total", min: 500, max: 2000000 },
      palavras: "tóxico perigoso nocivo agrotóxico veneno químico combustível vazamento transporte poluição"
    },
    {
      id: "D6514-A65", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 65",
      titulo: "Fabricante descumprir garantia de emissões/ruído",
      resumo: "Deixar, o fabricante de veículos ou motores, de cumprir os requisitos de garantia ao atendimento dos limites vigentes de emissão de poluentes atmosféricos e de ruído.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 100000, max: 1000000 },
      palavras: "fabricante veículo motor emissão poluentes ruído garantia poluição"
    },
    {
      id: "D6514-A67", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 67",
      titulo: "Disseminar doença, praga ou espécie danosa",
      resumo: "Disseminar doença ou praga ou espécies que possam causar dano à fauna, à flora ou aos ecossistemas.",
      base: LEI_FED + ", art. 61",
      calc: { tipo: "faixa_total", min: 5000, max: 5000000 },
      palavras: "doença praga espécie invasora ecossistema contaminação poluição"
    },
    {
      id: "D6514-A68", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 68",
      titulo: "Veículo em desacordo com limites ambientais",
      resumo: "Conduzir, permitir ou autorizar a condução de veículo automotor em desacordo com os limites e exigências ambientais previstos na legislação (emissão de poluentes e ruído).",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 1000, max: 10000 },
      palavras: "veículo fumaça preta emissão escapamento ruído poluição"
    },
    {
      id: "D6514-A69", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 69",
      titulo: "Veículo automotor sem licença LCVM",
      resumo: "Importar ou comercializar veículo automotor sem Licença para Uso da Configuração de Veículos ou Motor (LCVM) expedida pela autoridade competente.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 1000, max: 10000000 },
      palavras: "lcvm veículo motor importar comercializar proconve poluição"
    },
    {
      id: "D6514-A70", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 70",
      titulo: "Importar/comercializar pneu usado ou reformado irregular",
      resumo: "Importar pneu usado ou reformado em desacordo com a legislação, ou comercializar, transportar, armazenar, guardar ou manter em depósito pneu importado nessas condições.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "fixo_unidade", valor: 400, unidade: "unidade" },
      palavras: "pneu usado reformado importar borracharia depósito resíduo poluição"
    },
    {
      id: "D6514-A71", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 71",
      titulo: "Alterar veículo/motor violando limites ambientais",
      resumo: "Alterar ou promover a conversão de qualquer item em veículos ou motores novos ou usados que provoque alterações nos limites e exigências ambientais previstos na legislação.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_unidade", min: 500, max: 10000, unidade: "veículo" },
      palavras: "escapamento catalisador motor arla veículo alteração ruído fumaça poluição"
    },
    {
      id: "D6514-A71A", esfera: "federal", categoria: "Poluição",
      norma: FED, artigo: "Art. 71-A",
      titulo: "Importar resíduos sólidos perigosos ou rejeitos",
      resumo: "Importar resíduos sólidos perigosos e rejeitos, bem como resíduos sólidos cujas características causem dano ao meio ambiente, à saúde pública e animal e à sanidade vegetal, ainda que para tratamento, reforma, reúso, reutilização ou recuperação.",
      base: "Lei Federal nº 12.305/2010 e " + LEI_FED,
      calc: { tipo: "faixa_total", min: 500, max: 10000000 },
      palavras: "resíduo perigoso rejeito importar lixo tóxico poluição"
    },

    // ---------------- LICENCIAMENTO (Art. 66) ----------------
    {
      id: "D6514-A66", esfera: "federal", categoria: "Licenciamento",
      norma: FED, artigo: "Art. 66",
      titulo: "Atividade potencialmente poluidora sem licença",
      resumo: "Construir, reformar, ampliar, instalar ou fazer funcionar estabelecimentos, atividades, obras ou serviços utilizadores de recursos ambientais, considerados efetiva ou potencialmente poluidores, sem licença ou autorização dos órgãos ambientais competentes, ou em desacordo com a licença obtida.",
      base: LEI_FED + ", art. 60",
      calc: { tipo: "faixa_total", min: 500, max: 10000000 },
      palavras: "licença licenciamento empreendimento obra posto lava-jato oficina funcionamento sema"
    },

    // ---------------- ORDENAMENTO URBANO E PATRIMÔNIO CULTURAL (Arts. 72 a 75) ----------------
    {
      id: "D6514-A72", esfera: "federal", categoria: "Ordenamento Urbano",
      norma: FED, artigo: "Art. 72",
      titulo: "Destruir, inutilizar ou deteriorar bem especialmente protegido",
      resumo: "Destruir, inutilizar ou deteriorar bem especialmente protegido por lei, ato administrativo ou decisão judicial, ou arquivo, registro, museu, biblioteca, pinacoteca, instalação científica ou similar protegido.",
      base: LEI_FED + ", art. 62",
      calc: { tipo: "faixa_total", min: 10000, max: 500000 },
      palavras: "patrimônio tombado museu arquivo monumento destruir deteriorar ordenamento urbano"
    },
    {
      id: "D6514-A73", esfera: "federal", categoria: "Ordenamento Urbano",
      norma: FED, artigo: "Art. 73",
      titulo: "Alterar aspecto/estrutura de edificação ou local protegido",
      resumo: "Alterar o aspecto ou estrutura de edificação ou local especialmente protegido por lei, ato administrativo ou decisão judicial (valor paisagístico, ecológico, turístico, histórico, cultural, arqueológico ou monumental), sem autorização ou em desacordo.",
      base: LEI_FED + ", art. 63",
      calc: { tipo: "faixa_total", min: 10000, max: 200000 },
      palavras: "centro histórico patrimônio tombado fachada reforma alterar ordenamento urbano"
    },
    {
      id: "D6514-A74", esfera: "federal", categoria: "Ordenamento Urbano",
      norma: FED, artigo: "Art. 74",
      titulo: "Construção em solo não edificável",
      resumo: "Promover construção em solo não edificável, ou no seu entorno, assim considerado em razão de seu valor paisagístico, ecológico, artístico, turístico, histórico, cultural, religioso, arqueológico, etnográfico ou monumental, sem autorização ou em desacordo.",
      base: LEI_FED + ", art. 64",
      calc: { tipo: "faixa_total", min: 10000, max: 100000 },
      palavras: "solo não edificável construção obra invasão duna falésia patrimônio ordenamento urbano"
    },
    {
      id: "D6514-A75", esfera: "federal", categoria: "Ordenamento Urbano",
      norma: FED, artigo: "Art. 75",
      titulo: "Pichar, grafitar ou conspurcar edificação ou monumento",
      resumo: "Pichar, grafitar ou por outro meio conspurcar edificação alheia ou monumento urbano.",
      base: LEI_FED + ", art. 65",
      calc: { tipo: "faixa_total", min: 1000, max: 50000,
              nota: "Se o ato for realizado em monumento ou coisa tombada, a multa é aplicada em dobro (parágrafo único)." },
      palavras: "pichação pichar grafite monumento muro edificação tombada ordenamento urbano"
    },

    // ---------------- ADMINISTRAÇÃO AMBIENTAL (Arts. 76 a 83-B) ----------------
    {
      id: "D6514-A76", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 76",
      titulo: "Deixar de inscrever-se no Cadastro Técnico Federal (CTF)",
      resumo: "Deixar de inscrever-se no Cadastro Técnico Federal de que trata o art. 17 da Lei nº 6.938/1981.",
      base: "Lei Federal nº 6.938/1981, art. 17",
      calc: { tipo: "faixa_total", min: 50, max: 9000,
              nota: "Valores fixos por porte: PF R$ 50 | ME R$ 150 | EPP R$ 900 | Média R$ 1.800 | Grande R$ 9.000." },
      palavras: "ctf cadastro técnico federal registro administração"
    },
    {
      id: "D6514-A77", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 77",
      titulo: "Obstar ou dificultar ação de fiscalização ambiental",
      resumo: "Obstar ou dificultar a ação do Poder Público no exercício de atividades de fiscalização ambiental.",
      base: LEI_FED + ", art. 69",
      calc: { tipo: "faixa_total", min: 500, max: 100000 },
      palavras: "obstar dificultar impedir fiscalização vistoria entrada porteira administração"
    },
    {
      id: "D6514-A78", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 78",
      titulo: "Obstar georreferenciamento de imóvel rural",
      resumo: "Obstar ou dificultar a ação do órgão ambiental, ou de terceiro por ele encarregado, na coleta de dados para a execução de georreferenciamento de imóveis rurais para fins de fiscalização.",
      base: LEI_FED + ", art. 69",
      calc: { tipo: "faixa_unidade", min: 100, max: 300, unidade: "hectare do imóvel" },
      palavras: "obstar georreferenciamento imóvel rural fiscalização administração"
    },
    {
      id: "D6514-A79", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 79 (red. Decreto nº 12.189/2024)",
      titulo: "Descumprimento de embargo, suspensão ou restritiva de direitos",
      resumo: "Descumprir embargo de obra ou atividade e suas respectivas áreas. Incorre nas mesmas multas quem descumprir suspensão ou sanção restritiva de direitos (parágrafo único).",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 10000, max: 10000000,
              nota: "Valor máximo atualizado pelo Decreto nº 12.189/2024 (anteriormente R$ 1.000.000,00)." },
      palavras: "embargo descumprir interdição suspensão restritiva desobediência administração"
    },
    {
      id: "D6514-A80", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 80",
      titulo: "Deixar de atender notificação ou exigência ambiental",
      resumo: "Deixar de atender a exigências legais ou regulamentares quando devidamente notificado pela autoridade ambiental competente no prazo concedido, visando à regularização, correção ou adoção de medidas de controle para cessar a degradação ambiental.",
      base: LEI_FED + ", art. 68",
      calc: { tipo: "faixa_total", min: 1000, max: 1000000 },
      palavras: "notificação exigência prazo condicionante regularização descumprir administração"
    },
    {
      id: "D6514-A81", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 81",
      titulo: "Deixar de apresentar relatórios ou informações no prazo",
      resumo: "Deixar de apresentar relatórios ou informações ambientais nos prazos exigidos pela legislação ou, quando aplicável, naquele determinado pela autoridade ambiental.",
      base: LEI_FED + ", art. 68",
      calc: { tipo: "faixa_total", min: 1000, max: 100000 },
      palavras: "relatório informação prazo monitoramento rapp omissão administração"
    },
    {
      id: "D6514-A82", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 82",
      titulo: "Informação, estudo ou laudo falso, enganoso ou omisso",
      resumo: "Elaborar ou apresentar informação, estudo, laudo ou relatório ambiental total ou parcialmente falso, enganoso ou omisso, seja nos sistemas oficiais de controle, no licenciamento, na concessão florestal ou em qualquer outro procedimento administrativo ambiental.",
      base: LEI_FED + ", art. 69-A",
      calc: { tipo: "faixa_total", min: 1500, max: 1000000 },
      palavras: "falso fraude enganoso omisso laudo eia rima car dof relatório administração"
    },
    {
      id: "D6514-A83", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 83",
      titulo: "Deixar de cumprir compensação ambiental",
      resumo: "Deixar de cumprir compensação ambiental determinada por lei, na forma e no prazo exigidos pela autoridade ambiental.",
      base: "Lei Federal nº 9.985/2000, art. 36",
      calc: { tipo: "faixa_total", min: 10000, max: 1000000 },
      palavras: "compensação ambiental snuc obrigação prazo administração"
    },
    {
      id: "D6514-A83A", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 83-A (Decreto nº 12.189/2024)",
      titulo: "Transacionar/financiar produto ou espécie sem licença válida",
      resumo: "Comprar, vender, intermediar, utilizar, produzir, armazenar, transportar, importar, exportar, financiar e fomentar produto, substância ou espécie animal ou vegetal sem autorização, licença ou permissão ambiental válida ou em desacordo com a concedida.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_unidade", min: 100, max: 1000, unidade: "kg, hectare ou unidade" },
      palavras: "comprar vender financiar fomentar transportar armazenar licença inválida administração"
    },
    {
      id: "D6514-A83B", esfera: "federal", categoria: "Administração",
      norma: FED, artigo: "Art. 83-B (Decreto nº 12.189/2024)",
      titulo: "Deixar de reparar, compensar ou indenizar dano ambiental",
      resumo: "Deixar de reparar, compensar ou indenizar dano ambiental, na forma e no prazo exigidos pela autoridade competente, ou implementar prestação em desacordo com a definida.",
      base: LEI_FED + ", art. 70",
      calc: { tipo: "faixa_total", min: 10000, max: 50000000 },
      palavras: "reparar compensar indenizar dano recuperação prad administração"
    },

    // ---------------- UNIDADES DE CONSERVAÇÃO (Arts. 84 a 92; nota Art. 93) ----------------
    {
      id: "D6514-A84", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 84",
      titulo: "Introduzir espécies alóctones em unidade de conservação",
      resumo: "Introduzir em unidade de conservação espécies alóctones (exceto APA, FLONA, RESEX, RDS e espécies necessárias à administração/atividades permitidas).",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 2000, max: 100000,
              nota: "Art. 93: infrações cometidas em UC ou zona de amortecimento podem ter multa em dobro quando a UC não for elementar do tipo." },
      palavras: "unidade conservação uc alóctone exótica introduzir parque reserva"
    },
    {
      id: "D6514-A85", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 85",
      titulo: "Violar limitações provisórias em área de estudo de UC",
      resumo: "Violar as limitações administrativas provisórias impostas às atividades efetiva ou potencialmente causadoras de degradação ambiental nas áreas delimitadas para realização de estudos com vistas à criação de unidade de conservação.",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 1500, max: 1000000 },
      palavras: "limitação provisória criação unidade conservação uc estudo"
    },
    {
      id: "D6514-A86", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 86",
      titulo: "Pesquisa científica em UC sem autorização",
      resumo: "Realizar pesquisa científica, envolvendo ou não coleta de material biológico, em unidade de conservação sem a devida autorização, quando esta for exigível.",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 500, max: 10000,
              nota: "Aplica-se em dobro se colocar em risco demográfico as espécies (§1º)." },
      palavras: "pesquisa científica coleta biológica unidade conservação uc sisbio"
    },
    {
      id: "D6514-A87", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 87",
      titulo: "Exploração comercial não madeireira/serviços em UC sem autorização",
      resumo: "Explorar comercialmente produtos ou subprodutos não madeireiros, ou ainda serviços obtidos ou desenvolvidos a partir de recursos naturais, biológicos, cênicos ou culturais em unidade de conservação sem autorização ou permissão do órgão gestor.",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 1500, max: 100000 },
      palavras: "turismo comercial não madeireiro serviço unidade conservação uc parque"
    },
    {
      id: "D6514-A88", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 88",
      titulo: "Uso comercial de imagem de unidade de conservação sem autorização",
      resumo: "Explorar ou fazer uso comercial de imagem de unidade de conservação sem autorização do órgão gestor ou em desacordo com a recebida (exceto APA e RPPN).",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 5000, max: 2000000 },
      palavras: "imagem foto filmagem drone comercial unidade conservação uc"
    },
    {
      id: "D6514-A89", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 89",
      titulo: "Liberação/cultivo de OGM em APA ou zona de amortecimento",
      resumo: "Realizar liberação planejada ou cultivo de organismos geneticamente modificados (OGM/transgênicos) em áreas de proteção ambiental (APA) ou zonas de amortecimento das demais UC em desacordo com o plano de manejo, regulamentos ou recomendações da CTNBio.",
      base: "Lei Federal nº 11.105/2005 e " + LEI_FED,
      calc: { tipo: "faixa_total", min: 1500, max: 1000000,
              nota: "Aumentada ao triplo se comprovado dano ambiental ou saúde (§1º)." },
      palavras: "ogm transgênico cultivo apa zona amortecimento ctnbio unidade conservação uc"
    },
    {
      id: "D6514-A90", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 90",
      titulo: "Atividade em desacordo com plano de manejo/regulamento de UC",
      resumo: "Realizar quaisquer atividades ou adotar conduta em desacordo com os objetivos da unidade de conservação, o seu plano de manejo e regulamentos.",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 500, max: 10000 },
      palavras: "plano manejo regulamento unidade conservação uc parque apa reserva lençóis"
    },
    {
      id: "D6514-A91", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 91",
      titulo: "Causar dano direto ou indireto à unidade de conservação",
      resumo: "Causar dano à unidade de conservação (dano direto ou indireto).",
      base: LEI_FED + ", art. 40",
      calc: { tipo: "faixa_total", min: 200, max: 100000,
              nota: "Art. 93: para demais infrações fora desta subseção cometidas em UC ou zona de amortecimento, aplica-se a multa em dobro." },
      palavras: "dano unidade conservação uc parque reserva apa lençóis"
    },
    {
      id: "D6514-A92", esfera: "federal", categoria: "Unidades de Conservação",
      norma: FED, artigo: "Art. 92",
      titulo: "Penetrar em UC com instrumentos de caça/pesca/exploração",
      resumo: "Penetrar em unidade de conservação conduzindo substâncias ou instrumentos próprios para caça, pesca ou para exploração de produtos ou subprodutos florestais e minerais, sem licença da autoridade competente, quando exigível.",
      base: LEI_FED + ", art. 52",
      calc: { tipo: "faixa_total", min: 1000, max: 10000 },
      palavras: "entrar penetrar espingarda arma rede motosserra unidade conservação uc caça pesca"
    },

    // ---------------- MUNICIPAL — GRANDE ILHA (Lei nº 7.031/2022) ----------------
    {
      id: "LM7031-LEVE", esfera: "municipal", categoria: "Grande Ilha",
      norma: LM7031, artigo: "Poluição Sonora — Infração Leve",
      titulo: "Poluição sonora — infração leve",
      resumo: "Infração à Lei que não implique poluição sonora ou a imissão de ruído até 3,0 dB acima do limite de nível de pressão sonora admissível para a zona e horário.",
      base: LM7031,
      calc: { tipo: "faixa_total", min: 500, max: 2500 },
      palavras: "som paredão ruído barulho sonora decibel leve automotivo bar"
    },
    {
      id: "LM7031-MEDIA", esfera: "municipal", categoria: "Grande Ilha",
      norma: LM7031, artigo: "Poluição Sonora — Infração Média",
      titulo: "Poluição sonora — infração média",
      resumo: "Imissão de ruído entre 3,1 dB e 6,0 dB acima do limite de nível de pressão sonora admissível para a zona e horário.",
      base: LM7031,
      calc: { tipo: "faixa_total", min: 2500, max: 12500 },
      palavras: "som paredão ruído barulho sonora decibel média noturno bar"
    },
    {
      id: "LM7031-GRAVE", esfera: "municipal", categoria: "Grande Ilha",
      norma: LM7031, artigo: "Poluição Sonora — Infração Grave",
      titulo: "Poluição sonora — infração grave",
      resumo: "Imissão de ruído entre 6,1 dB e 9,0 dB acima do limite de nível de pressão sonora admissível para a zona e horário.",
      base: LM7031,
      calc: { tipo: "faixa_total", min: 5000, max: 25000 },
      palavras: "som paredão ruído barulho sonora decibel grave reincidência show"
    },
    {
      id: "LM7031-GRAVISSIMA", esfera: "municipal", categoria: "Grande Ilha",
      norma: LM7031, artigo: "Poluição Sonora — Infração Gravíssima",
      titulo: "Poluição sonora — infração gravíssima",
      resumo: "Imissão de ruído acima de 9,1 dB do limite de nível de pressão sonora admissível para a zona e horário (pode anteceder cassação de alvará ou licença).",
      base: LM7031,
      calc: { tipo: "faixa_total", min: 10000, max: 50000 },
      palavras: "som paredão ruído barulho sonora decibel gravíssima cassação alvará"
    }
  ];

  window.CATEGORIAS = [
    "Fauna",
    "Pesca",
    "Flora",
    "Poluição",
    "Licenciamento",
    "Ordenamento Urbano",
    "Administração",
    "Unidades de Conservação",
    "Grande Ilha"
  ];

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

  /* Referência embarcada — Código Florestal Brasileiro (Lei Federal nº 12.651/2012).
   * Mantida separada de window.LEGISLACAO para não poluir o seletor de multas da Etapa 3. */
  const CF_NORMA = "Lei Federal nº 12.651/2012 (Código Florestal)";
  window.CF_CAT = "Código Florestal (APP/RL)";
  window.CODIGO_FLORESTAL = [
    {
      id: "CF-A1A",
      norma: CF_NORMA,
      artigo: "Art. 1º-A",
      titulo: "Normas gerais de proteção da vegetação nativa",
      resumo: "Estabelece normas gerais sobre a proteção da vegetação, Áreas de Preservação Permanente (APP), Reserva Legal, exploração florestal, suprimento de matéria-prima florestal, controle de origem e prevenção e controle de incêndios florestais.",
      detalhes: [
        "Princípio da função ecológica e socioeconômica das florestas e demais formas de vegetação nativa.",
        "Base legal federal aplicada em conjunto com o Decreto nº 6.514/2008 e a Lei Estadual nº 5.405/1992 (MA)."
      ],
      palavras: "codigo florestal vegetacao nativa protecao principios normas gerais 12651"
    },
    {
      id: "CF-A3",
      norma: CF_NORMA,
      artigo: "Art. 3º",
      titulo: "Definições legais: Amazônia Legal (44° W), APP e Reserva Legal",
      resumo: "Define os conceitos-chave usados na lavratura do auto ambiental em campo, incluindo o critério legal do Meridiano 44° W para a Amazônia Legal no Maranhão.",
      detalhes: [
        "Amazônia Legal (inc. I c/c LC nº 124/2007, art. 2º): no Maranhão, todo o território a oeste do meridiano de 44° W (ex.: São Luís, Imperatriz, Balsas, Grajaú).",
        "APP (inc. II): área protegida, coberta ou não por vegetação nativa, com função ambiental de preservar recursos hídricos, paisagem, estabilidade geológica e biodiversidade.",
        "Reserva Legal (inc. III): área localizada no interior de propriedade ou posse rural delimitada conforme art. 12.",
        "Área Rural Consolidada (inc. IV): ocupação antrópica preexistente a 22 de julho de 2008.",
        "Nascente (inc. XVII) / Olho d'água (inc. XVIII): afloramento natural do lençol freático (perene ou intermitente).",
        "Manguezal (inc. XIII): ecossistema litorâneo de solos alagadiços, sujeito à ação das marés.",
        "Restinga (inc. XVI): depósito arenoso paralelo à linha da costa, com vegetação adaptada.",
        "Utilidade Pública (inc. VIII), Interesse Social (inc. IX) e Baixo Impacto (inc. X): hipóteses taxativas para intervenção excepcional em APP."
      ],
      palavras: "definicoes amazonia legal 44 meridiano app reserva legal nascente olho dagua manguezal restinga consolidada utilidade publica interesse social baixo impacto"
    },
    {
      id: "CF-A4",
      norma: CF_NORMA,
      artigo: "Art. 4º",
      titulo: "Áreas de Preservação Permanente (APP) — faixas e limites",
      resumo: "Define as faixas mínimas obrigatórias de proteção em zonas rurais ou urbanas, medidas desde a borda da calha do leito regular.",
      detalhes: [
        "Cursos d'água até 10 m de largura → faixa marginal mínima de 30 m.",
        "Cursos d'água de 10 m a 50 m de largura → faixa marginal mínima de 50 m.",
        "Cursos d'água de 50 m a 200 m de largura → faixa marginal mínima de 100 m.",
        "Cursos d'água de 200 m a 600 m de largura → faixa marginal mínima de 200 m.",
        "Cursos d'água acima de 600 m de largura → faixa marginal mínima de 500 m.",
        "Lagos e lagoas naturais: 100 m (rural > 20 ha), 50 m (rural ≤ 20 ha) e 30 m (zona urbana).",
        "Nascentes e olhos d'água perenes: raio mínimo de 50 m.",
        "Encostas com declividade superior a 45° (100% na linha de maior declive).",
        "Restingas, como fixadoras de dunas ou estabilizadoras de mangues.",
        "Manguezais, em toda a sua extensão.",
        "Bordas de tabuleiros ou chapadas: faixa mínima de 100 m em projeção horizontal.",
        "Topo de morros, montes, montanhas e serras (altura ≥ 100 m e inclinação média > 25°), no terço superior.",
        "Áreas em altitude superior a 1.800 m.",
        "Veredas: faixa marginal mínima de 50 m a partir do espaço brejoso/encharcado."
      ],
      nota: "A largura real do leito regular deve ser conferida em campo para enquadrar a faixa exata.",
      enquadramentoId: "D6514-A43",
      enquadramentoLabel: "Autuar dano em APP (Dec. 6.514, Art. 43) →",
      palavras: "app area preservacao permanente rio curso dagua 30m 50m 100m 200m 500m nascente lago lagoa manguezal restinga duna encosta 45 chapada topo morro vereda altitude"
    },
    {
      id: "CF-A6",
      norma: CF_NORMA,
      artigo: "Art. 6º",
      titulo: "APP declarada de interesse social pelo Poder Executivo",
      resumo: "Permite que áreas cobertas por florestas ou outras formas de vegetação destinadas a conter erosão, proteger restingas/várzeas, abrigar fauna ameaçada ou assegurar bem-estar público sejam declaradas APP por ato do Chefe do Poder Executivo.",
      detalhes: [
        "Complementa as APPs instituídas diretamente pelo art. 4º.",
        "No Maranhão, verificar decretos estaduais ou municipais de proteção ambiental vigentes na área."
      ],
      enquadramentoId: "D6514-A43",
      enquadramentoLabel: "Autuar dano em APP (Dec. 6.514, Art. 43) →",
      palavras: "app interesse social decreto poder executivo erosao varzea"
    },
    {
      id: "CF-A7-8",
      norma: CF_NORMA,
      artigo: "Arts. 7º e 8º",
      titulo: "Regime de proteção da APP e obrigação propter rem",
      resumo: "A vegetação em APP deve ser mantida pelo proprietário, possuidor ou ocupante. Suprimida irregularmente, surge obrigação de recomposição que acompanha o imóvel (propter rem).",
      detalhes: [
        "A intervenção ou supressão em APP somente ocorre em casos excepcionais de utilidade pública, interesse social ou baixo impacto ambiental (art. 8º).",
        "A supressão de vegetação em APP de nascentes, dunas e restingas só é admitida por utilidade pública (exceto interesse social em dunas/restingas fixadoras quando inexistente alternativa).",
        "A obrigação de recompor transmite-se ao sucessor em caso de transferência de domínio ou posse."
      ],
      enquadramentoId: "D6514-A43",
      enquadramentoLabel: "Autuar dano em APP (Dec. 6.514, Art. 43) →",
      palavras: "intervencao app supressao recomposicao propter rem excecoes art 7 art 8"
    },
    {
      id: "CF-A12",
      norma: CF_NORMA,
      artigo: "Art. 12",
      titulo: "Reserva Legal — percentuais no Maranhão (regra dos 44° W)",
      resumo: "Fixa o percentual mínimo de vegetação nativa a título de Reserva Legal em todo imóvel rural, combinando o critério da Amazônia Legal (Oeste de 44° W no MA) com o bioma/fitofisionomia.",
      detalhes: [
        "Amazônia Legal (Oeste de 44° W) — Floresta / Bioma Amazônia (inc. I, a): 80%.",
        "Amazônia Legal (Oeste de 44° W) — Cerrado (inc. I, b — ex.: Balsas, Imperatriz, Grajaú, Carolina): 35%.",
        "Amazônia Legal (Oeste de 44° W) — Campos Gerais (inc. I, c): 20%.",
        "Fora da Amazônia Legal (Leste de 44° W — inc. II — ex.: Caxias, Timon, Chapadinha, Araioses): 20%."
      ],
      nota: "Atenção: não confundir Amazônia Legal (44° W) com Bioma Amazônia (IBGE 1:250.000). Use o GPS na Etapa 1 para cruzar ambos automaticamente.",
      enquadramentoId: "D6514-A51",
      enquadramentoLabel: "Autuar dano em Reserva Legal (Dec. 6.514, Art. 51) →",
      palavras: "reserva legal 80% 35% 20% 44° 44 meridiano amazonia legal cerrado floresta maranhao art 12"
    },
    {
      id: "CF-A15-17",
      norma: CF_NORMA,
      artigo: "Arts. 15 e 17",
      titulo: "Cômputo de APP na Reserva Legal e conservação nativa",
      resumo: "Regula as condições em que a APP pode ser computada na Reserva Legal e determina a conservação da cobertura nativa da RL.",
      detalhes: [
        "O cômputo da APP na RL (art. 15) só é admitido quando não houver nova conversão de vegetação, a área estiver conservada ou em recuperação e o imóvel estiver inscrito no CAR.",
        "A Reserva Legal deve ser conservada com cobertura de vegetação nativa (art. 17), admitido manejo sustentável sem descaracterização."
      ],
      enquadramentoId: "D6514-A51",
      enquadramentoLabel: "Autuar dano em Reserva Legal (Dec. 6.514, Art. 51) →",
      palavras: "computo app reserva legal manejo sustentavel cobertura nativa art 15 art 17"
    },
    {
      id: "CF-A26",
      norma: CF_NORMA,
      artigo: "Art. 26",
      titulo: "Autorização prévia para supressão de vegetação nativa",
      resumo: "A supressão de vegetação nativa para uso alternativo do solo depende de cadastramento prévio no CAR e de autorização do órgão ambiental estadual competente.",
      detalhes: [
        "O pedido de autorização deve indicar a localização das áreas de APP, Reserva Legal e vegetação remanescente.",
        "Sem autorização válida (ASV/LAU) emitida pela SEMA-MA/IBAMA, a supressão configura infração ambiental."
      ],
      enquadramentoId: "D6514-A50",
      enquadramentoLabel: "Autuar desmatamento sem licença (Dec. 6.514, Art. 50) →",
      palavras: "autorizacao supressao desmatamento uso alternativo solo asv sema art 26"
    },
    {
      id: "CF-A29-30",
      norma: CF_NORMA,
      artigo: "Arts. 29 e 30",
      titulo: "Cadastro Ambiental Rural (CAR)",
      resumo: "Institui o CAR, registro público eletrônico nacional obrigatório para todos os imóveis rurais, com informações georreferenciadas de APP, Reserva Legal e remanescentes.",
      detalhes: [
        "A inscrição no CAR é obrigatória e integra os dados ambientais das propriedades e posses rurais (SICAR).",
        "O registro não constitui título de propriedade ou posse; serve para controle, monitoramento e combate ao desmatamento."
      ],
      enquadramentoId: "D6514-A55",
      enquadramentoLabel: "Autuar falta/irregularidade de RL/CAR (Dec. 6.514, Art. 55) →",
      palavras: "car cadastro ambiental rural sicar imovel rural art 29 art 30"
    },
    {
      id: "CF-A35-37",
      norma: CF_NORMA,
      artigo: "Arts. 35, 36 e 37",
      titulo: "Controle de origem de produtos florestais (DOF / Sinaflor)",
      resumo: "Estabelece o controle eletrônico da origem, transporte, armazenamento e comercialização de madeira, carvão e outros produtos florestais nativos.",
      detalhes: [
        "O transporte de produtos e subprodutos florestais nativos exige licença obrigatória (DOF/Sinaflor) acompanhando a carga até o beneficiamento final (art. 36).",
        "O comércio de motosserras e a exploração de madeira também se sujeitam a registro obrigatório no IBAMA."
      ],
      enquadramentoId: "D6514-A47",
      enquadramentoLabel: "Autuar madeira/carvão sem DOF (Dec. 6.514, Art. 47) →",
      palavras: "dof sinaflor madeira carvao transporte origem guia florestal art 35 art 36 art 37"
    },
    {
      id: "CF-A38",
      norma: CF_NORMA,
      artigo: "Art. 38",
      titulo: "Proibição do uso de fogo na vegetação",
      resumo: "Proíbe o uso de fogo na vegetação, salvo em hipóteses excepcionais com prévia aprovação do órgão estadual competente (ex.: práticas agrossilvipastoris controladas e manejo em UCs).",
      detalhes: [
        "Queimada controlada sem autorização prévia e fora dos critérios de segurança enseja autuação imediata.",
        "Utilize o atalho Prevfogo / BDQueimadas na Etapa 1 para verificar focos históricos de calor nas coordenadas."
      ],
      enquadramentoId: "D6514-A58",
      enquadramentoLabel: "Autuar uso de fogo sem licença (Dec. 6.514, Art. 58) →",
      palavras: "fogo queimada incendio florestal prevfogo autorizacao art 38"
    },
    {
      id: "CF-A51",
      norma: CF_NORMA,
      artigo: "Art. 51",
      titulo: "Embargo administrativo de obra ou atividade",
      resumo: "O órgão ambiental competente, ao tomar conhecimento de desmatamento irregular em APP, Reserva Legal ou uso alternativo sem autorização, deverá embargar a obra ou atividade causadora.",
      detalhes: [
        "O embargo busca impedir a continuidade do dano ambiental, propiciar a regeneração e garantir a recuperação da área.",
        "O descumprimento de embargo constitui infração gravíssima autônoma (Dec. nº 6.514/2008, art. 79)."
      ],
      enquadramentoId: "D6514-A79",
      enquadramentoLabel: "Autuar descumprimento de embargo (Dec. 6.514, Art. 79) →",
      palavras: "embargo interdicao desmatamento irregular regeneracao descumprimento art 51"
    },
    {
      id: "CF-A61A",
      norma: CF_NORMA,
      artigo: "Arts. 61-A e 61-B",
      titulo: "Áreas rurais consolidadas em APP (marco 22/07/2008)",
      resumo: "Disciplina a continuidade das atividades agrossilvipastoris, ecoturismo e turismo rural em áreas rurais consolidadas em APP antes de 22 de julho de 2008, mediante recomposição proporcional em módulos fiscais.",
      detalhes: [
        "Para rios com ocupação consolidada: recomposição mínima de 5 m (até 1 módulo fiscal), 8 m (1 a 2 MF), 15 m (2 a 4 MF) e 20 a 100 m (> 4 MF).",
        "Nascentes consolidadas: recomposição em raio mínimo de 15 m.",
        "A regra não autoriza novo desmatamento após 22/07/2008."
      ],
      enquadramentoId: "D6514-A48",
      enquadramentoLabel: "Autuar impedimento de regeneração (Dec. 6.514, Art. 48) →",
      palavras: "area rural consolidada 2008 modulo fiscal recomposicao app nascente 15m art 61-a art 61-b"
    }
  ];
})();

