-- Australian Gold (Grupo Boticario), cliente da cccaramelo desde o kick-off de
-- 19/11/2026 (reuniao de 10/12/2026 definiu os 3 caminhos estrategicos).
-- Dado de tenant, nao migration: roda uma vez, na mao.
--
-- DNA a partir do "Briefing 27 AG" (Drive cccaramelo_clientes > Australian Gold >
-- Assets) e das notas de kick-off. E briefing real do cliente, nao hipotese de pitch.
-- Dominios culturais escolhidos na mao (perfil_cultural_manual = true).
insert into public.marcas (nome, tenant_id, status_varredura, intervalo_horas, yaml_conhecimento) values
  ('Australian Gold', '61863470-3633-4de9-804e-1fb4a2ae6311', true, 84, $json${
  "marca": "Australian Gold",
  "pais": "BR",
  "idioma": "pt",
  "produto": "Marca de bronzeado protegido do Grupo Boticário, número 1 em bronzeado nas farmácias (líder, com mais de 35% de share, apesar de ter perdido share). Fragrância icônica de baunilha, ativos exclusivos de origem australiana e fórmula segura para os corais (claim secundário). Portfólio da season 26/27: Passo 1, Bronzing Accelerator (autobronzeador clear spray gel, tampa amarela, acelera e intensifica o bronzeado, sem proteção); Passo 2, Instant Bronzer (protetor spray gel FPS 8, 15 e 30 com cor dourada, resistente à água e ao suor, vegano), usado em cima do passo 1; lançamento Protetor Solar Facial FPS 70 Toque Seco (embalagem branca, controle de oleosidade prolongado, efeito matte, não derrete nem escorre). Diferenciais de textura: toque seco, não pegajoso, areia quase não gruda, não mancha roupa nem biquíni. Canais: farmácia 76%, e-commerce 17%, alimentar 5%. Praças: SP, RJ, SC, AL, PB, CE, PE. Temporada 26/27: 01/09/2026 a 31/03/2027. Investimento de comunicação R$ 2,5 MM (+34%).",
  "tom": "Beauty com sol na pele: aspiracional, trendsetter, descontraído e espontâneo. Fala de bronzeado como ritual de autocuidado e de desejo, com proteção sempre implícita. Estética de praia com luxo, feminina, com sexy appeal sem vulgaridade. Autoridade de quem mais entende de beleza ao sol, sem didatismo de bula.",
  "perfil_comportamental": "Mulheres de 28 a 40 anos, classes A e B, geração Y/Millennials (antes o alvo era 25 a 45). Cluster prioritário: Vaidosas Premium, que transformam o bronzeado natural ou artificial em ritual de autocuidado, com rotina de passos e dicas para chegar ao bronzeado perfeito, e querem conversa o ano todo. Oportunidade estratégica: Prontas pro Glow, mais próximas da Gen Z, que querem se sentir poderosas e glamorosas, com foco em autocuidado e feminilidade (testar em pequeno, via TikTok); não é campanha para Gen Z. Tensões que o consumidor verbaliza: pele grudenta e melada de areia, protetor que derrete e mancha o biquíni, pouco tempo de sol e pressa por tom dourado, medo de dano e queimadura, cheiro de produto de sol que parece químico de farmácia. Bronze é troféu e prova visual de dias bem vividos ao sol; o cheiro de baunilha é gatilho nostálgico de férias e praia. Social: 60% Instagram e 40% TikTok.",
  "universos_culturais": [
    "Bronzeado como ritual de beleza e autocuidado: rotina em passos, marquinha de biquíni, glow, pele dourada",
    "Skincare e protetor facial: a proteção solar entrando na rotina de beleza, facial como principal alavanca de crescimento do mercado",
    "Verão brasileiro e verão europeu: praia, orla carioca, Balneário Camboriú, Florianópolis, Nordeste turístico (AL, PB, RN), e o desejo do verão lá fora",
    "Clima e escassez de sol: verão instável, chuva, El Niño, previsão do tempo virando parte do plano de praia",
    "Beach luxury e moda praia: estética de praia com luxo, biquíni e roupa de banho, collabs com marcas de moda",
    "Festivais diurnos, corridas e a arena Sol e Suor: Rock in Rio, Lollapalooza, circuito de corridas, surf e movimento ao ar livre",
    "Calendário de feriados e viagem: Natal, Réveillon, Carnaval, feriados prolongados",
    "Creators de beleza, trends e big names femininos no Instagram e no TikTok (incluindo TikTok Shop)",
    "Sustentabilidade oceânica: corais e filtros reef safe, como papel ESG da marca"
  ],
  "ambicao_de_marca": "Evoluir de marca que mais entende de sol para a marca que mais entende de beleza ao sol: retomar o core do bronzeado (perdeu 4 p.p. em atributos de bronzeamento), manter a assinatura Feeling Gold como guarda-chuva e ser desejada o ano todo, dentro e fora da temporada. O bronze mais bonito: dourado, duradouro e que não é pegajoso. Conceito da season 26/27: a marca nº 1 em bronzeado dá o tom do verão.",
  "o_que_evitar": [
    "tratar a marca como só protetor solar: o território é bronzeado protegido e beleza ao sol",
    "medo, dano e queimadura como gancho principal; proteção entra como base, não como discurso",
    "moda como centro da leitura: o cliente pediu menos moda e mais bronze perfeito e atributos de produto",
    "apologia a se expor ao sol sem proteção ou a bronzear sem cuidado",
    "pele melada, areia grudada e protetor escorrendo como estética positiva: essa é a dor que a marca resolve",
    "tom de campanha para Gen Z: o núcleo é 28 a 40 anos, a Gen Z entra só na conversa",
    "associar a marca a esporte puro e lifestyle solar sem apelo de beleza, que era o squad antigo",
    "corais e sustentabilidade como foco: é claim de apoio, não prioridade",
    "citar ou comparar com concorrentes de protetor solar",
    "vulgaridade ou objetificação: sexy appeal é feminino, de autoestima, glamour e poder"
  ],
  "termos_busca": ["Australian Gold", "Instant Bronzer", "Bronzing Accelerator", "bronzeador Australian Gold", "protetor solar Australian Gold", "protetor facial FPS 70"],
  "termos_culturais": ["bronzeado perfeito", "marquinha de biquíni", "bronze dourado", "autobronzeador", "verão europeu", "rotina de skincare", "protetor solar facial", "verão chuvoso", "previsão do tempo praia", "areia grudando na pele", "bronze de verão", "glow na pele"],
  "termos_culturais_en": ["tan lines", "glowy tan", "self tanner", "European summer aesthetic", "sunscreen skincare routine", "beach luxury", "golden hour skin", "tanning season"],
  "dominios_culturais": ["clima", "comportamento", "massa", "moda", "musica"],
  "peso_cultural": 0.8333333333333334,
  "youtube_ativo": false,
  "linkedin_ativo": false,
  "perfil_cultural_manual": true,
  "justificativa_cultural": "Escolha MANUAL (15/12/2026), a partir do Briefing 27 AG e das notas de kick-off (19/11 e 10/12/2026). Clima: o sol é a matéria-prima da marca e o caminho forte do kick-off é o verão instável (El Niño, previsão do tempo virando plano de praia). Comportamento: bronzeado como ritual de autocuidado das Vaidosas Premium e skincare. Moda: o shift de beleza e a estética de praia com luxo, bronzeado + beauty + moda. Massa: feriados, Natal, Réveillon, Carnaval e verão como pauta nacional. Musica: festivais diurnos (Rock in Rio, Lollapalooza) dentro da arena Sol e Suor. Esporte/acao ficaram de fora: o cliente quer sair do squad de lifestyle solar e esporte. Entretenimento ficou de fora por enquanto (big names e trends entram por comportamento e massa). 5 de 6 vagas."
}$json$::jsonb)
returning id, nome, intervalo_horas;
