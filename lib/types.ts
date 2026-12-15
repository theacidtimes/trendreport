export type TendenciaStatus =
  | "em_alta"
  | "subindo"
  | "estabilizando"
  | "esfriando";

export interface ProximoGatilho {
  evento: string;
  data: string;
  destaque: string;
}

export interface ReportMeta {
  cliente: string;
  produto: string;
  edicao: string;
  indice_hype: number;
  hype_motivo: string;
  proximo_gatilho: ProximoGatilho;
  cor_marca?: string;
  titulo_social?: string;
  // 2 = gancho_produto é "por que importa" (leitura), não "e se" criativo.
  // Reports antigos não têm o campo e mantêm o rótulo "Para a marca".
  versao_formato?: number;
  // "montado" = report criado à mão a partir do acervo (/dashboard/new/montar),
  // sem coleta nem modelo. Ausente = gerado pelo pipeline.
  origem?: "gerado" | "montado";
}

export interface MetricaTendencia {
  valor: string;
  rotulo: string;
}

export interface Tendencia {
  titulo: string;
  status: TendenciaStatus;
  descricao: string;
  gancho_produto: string;
  // Trecho literal de um post coletado; o que não bate com a coleta é descartado.
  citacao?: string | null;
  metrica?: MetricaTendencia | null;
  imagem_url?: string;
  post_url?: string;
  autor?: string | null;
  plataforma?: "instagram" | "twitter" | "tiktok" | "news" | "reddit";
  // Palavrão encontrado no post de origem (ver sinalizarLinguagem). Só aparece
  // no editor, pro revisor decidir; não vai pra visão do cliente.
  linguagem_explicita?: string | null;
}

export interface Meme {
  titulo: string;
  status: TendenciaStatus;
  descricao: string;
  linguagem: string;
  imagem_url?: string;
  post_url?: string;
  autor?: string | null;
  plataforma?: "instagram" | "twitter" | "tiktok" | "news" | "reddit";
  // Palavrão encontrado no post de origem (ver sinalizarLinguagem). Só aparece
  // no editor, pro revisor decidir; não vai pra visão do cliente.
  linguagem_explicita?: string | null;
}

export interface RadarSinal {
  tema: string;
  url?: string | null;
  autor?: string | null;
}

export interface RadarItem {
  plataforma: "instagram" | "twitter" | "tiktok" | "reddit" | "news";
  sinais: RadarSinal[];
}

export interface Oportunidade {
  label: string;
  titulo: string;
  descricao: string;
}

export interface CopyItem {
  tipo: "feed" | "stories";
  texto: string;
  hashtags: string[];
}

export interface InsightCriativo {
  titulo: string;
  texto: string;
}

export interface GlossarioTermo {
  termo: string;
  categoria: "sentimento" | "adjetivo" | "vocabulario" | "tema";
  // Recorrência do termo nos dados coletados, de 1 (apareceu pouco) a 5
  // (dominou). Só serve para dimensionar a pastilha na nuvem — quanto maior o
  // peso, maior o termo na tela. Opcional porque reports gerados antes deste
  // campo não o têm; o painel trata a ausência como peso médio.
  peso?: number;
}

export interface FontesDados {
  instagram: number;
  twitter: number;
  tiktok: number;
  news: number;
  reddit: number;
}

export interface TrendReport {
  meta: ReportMeta;
  tendencias: Tendencia[];
  memes?: Meme[];
  oportunidades: Oportunidade[];
  copy: CopyItem[];
  radar: RadarItem[];
  insights?: InsightCriativo[];
  glossario?: GlossarioTermo[];
  fontes?: FontesDados;
}

export interface ReportRow {
  id: string;
  slug: string;
  user_id: string;
  cliente: string;
  marca_id: string | null;
  tenant_id: string | null;
  briefing: Record<string, unknown> | null;
  report: TrendReport;
  created_at: string;
}

export interface InstagramItem {
  caption?: string;
  likesCount?: number;
  url?: string;
  displayUrl?: string;
  hashtags?: string[];
  ownerUsername?: string;
  type?: string;
  fonte?: "meme" | "geral";
}

export interface TikTokItem {
  text?: string;
  webVideoUrl?: string;
  coverUrl?: string;
  authorNickName?: string;
  diggCount?: number;
  playCount?: number;
  hashtags?: string[];
  musicId?: string;
  musicName?: string;
  musicAuthor?: string;
  musicOriginal?: boolean;
  // Data de publicação. Existe porque o filtro de data do scraper está
  // desativado na origem (ver fetchTikTok) e a recência precisa ser cortada do
  // nosso lado, como já é feito no Instagram.
  createTimeISO?: string;
  // Duração em segundos. É o separador mais barato entre áudio-molde e áudio-
  // papel-de-parede: quando o som dita o formato, os vídeos convergem na duração
  // do trecho; quando é só música de fundo, a duração varia à vontade.
  duration?: number;
  // URL do arquivo de legenda no CDN do TikTok. Campo de TRABALHO, não de
  // saída: vive entre a coleta e o trimForModel, e é apagado por
  // enriquecerComLegendas assim que vira `transcricao` (ver lib/legendas.ts).
  // Não deve chegar ao modelo — é token gasto num link que ele não abre.
  subtitleUrl?: string;
  // O que foi DITO no vídeo. Em TikTok a caption é "kkkk #fyp" e o conteúdo
  // mora na fala: julgar relevância só pela legenda escrita é a causa
  // estrutural do "tema certo, conteúdo irrelevante" apontado no feedback.
  // Ausente quando o vídeo não tem legenda no TikTok — o que NÃO é erro
  // (vídeo sem voz, só música).
  transcricao?: string;
}

// CANDIDATO a trend, não veredito. Repetição de som/hashtag entre criadores
// diferentes é evidência de replicabilidade, mas sozinha ela não distingue duas
// coisas opostas: som que é MOLDE (dita o formato, quem refaz obedece) de som que
// é PAPEL DE PAREDE (hit tocando atrás de conteúdo sem relação entre si). No
// Brasil o segundo caso é o mais comum, então os campos abaixo existem pra
// qualificar o candidato em vez de promovê-lo por contagem de criadores.
export interface ClusterTrend {
  tipo: "audio" | "hashtag";
  chave: string;
  videos: number;
  criadores: number;
  exemplos: string[];
  // Mediana em segundos + se as durações se concentram em volta dela. Duração
  // consistente é o indício de que o áudio está ditando o formato.
  duracao_mediana: number;
  duracao_consistente: boolean;
  // Mediana (não soma) do engajamento: separa cluster com tração distribuída de
  // cluster com um hit e vários vídeos mortos.
  engajamento_mediano: number;
  // Hashtags que reaparecem em 2+ vídeos do cluster, fora as genéricas. Trend de
  // formato compartilha vocabulário; papel de parede compartilha só a música.
  hashtags_comuns: string[];
  // Fontes FORA do TikTok (news, reddit, twitter, instagram) que mencionam a
  // chave. É o "transbordo" do scoreHype: corroboração factual com peso baixo.
  transbordo: string[];
  // Composto 0-100 das dimensões acima. Ordena os candidatos; não é veredito.
  forca: number;
}

export interface TwitterItem {
  text?: string;
  url?: string;
  author?: string;
  likeCount?: number;
  replyCount?: number;
}

export interface NewsItem {
  title?: string;
  link?: string;
  source?: string;
  snippet?: string;
  date?: string;
  // og:image lida da página do artigo (o actor de news não devolve thumbnail).
  // Ausente quando a matéria não expõe a meta tag.
  imagem?: string;
}

export interface RedditItem {
  title?: string;
  communityName?: string;
  url?: string;
  upVotes?: number;
  numberOfComments?: number;
  // Imagem do post quando hospedada no Reddit. Em sub de meme ela costuma SER o
  // meme (imagem-modelo), então sem ela o item chega ao report como texto solto.
  imageUrl?: string;
  // Mesma semântica do fonte do Instagram: separa a comunidade que produz meme
  // da que discute assunto. Muda como o modelo lê o item, não só de onde veio.
  // "tema" é a busca pelo assunto do briefing + DNA da marca (fetchRedditTema).
  // createdAt vai junto pro modelo pesar o quão fresco é cada post.
  fonte?: "meme" | "geral" | "tema";
  createdAt?: string;
}

// Item do acervo (tabela coleta_item, ou radar_raw_data quando origem="radar").
// É o formato que o "Trocar pela coleta" do editor consome.
export interface ColetaItem {
  id: string;
  origem: "report" | "radar";
  plataforma: "instagram" | "tiktok" | "twitter" | "news" | "reddit";
  url: string;
  autor: string | null;
  texto: string | null;
  imagem_url: string | null;
  imagem_estavel: boolean;
  linguagem_explicita: string | null;
  metricas: Record<string, number | null>;
  engajamento: number;
  publicado_em: string | null;
  coletado_em: string;
  // Ligado à marca segundo o classificador (lib/relevancia.ts). null = não
  // classificado. Item do radar não tem.
  relevante?: boolean | null;
}

export interface RawData {
  instagram: InstagramItem[];
  tiktok: TikTokItem[];
  twitter: TwitterItem[];
  news: NewsItem[];
  reddit: RedditItem[];
}

// ─── RADAR MODULE ──────────────────────────────────────────

export interface MarcaKnowledge {
  marca: string
  produto: string
  tom: string
  perfil_comportamental: string
  universos_culturais: string[]
  o_que_evitar: string[]
  ambicao_de_marca: string
  // Termos limpos que alimentam a busca nas fontes (Reddit/News). Separados do
  // DNA editorial porque este vai cru no search — precisa ser palavra-chave, não
  // descrição. Ex.: ["Vivo fibra", "Wi-Fi 7", "internet residencial"].
  termos_busca: string[]
  // Lane CULTURAL (interesse/contexto), a via principal: termos comportamentais do
  // público que NÃO citam a marca. Captura o sinal onde a audiência já vive, estilo
  // interest targeting. Ex. p/ Vivo: ["jogar online", "maratonar série", "home office"].
  // Vazio = só roda a lane de marca (compat com registros antigos).
  termos_culturais?: string[]
  // Mesma lane cultural, mas em inglês: alimenta a varredura GLOBAL de early signals
  // (Wired, The Information, TrendWatching, Variety etc.). O sinal que ainda não chegou
  // ao BR aparece primeiro na imprensa global de tecnologia/cultura. Vazio = não roda.
  termos_culturais_en?: string[]
  // LinkedIn é a ÚNICA fonte ligável por marca (as outras são default). Liga só pra
  // cliente B2B/B2BC onde o discurso profissional é sinal. Ausente/false = não raspa.
  linkedin_ativo?: boolean
  // Termos DEDICADOS da lane LinkedIn. O LinkedIn é o canal do decisor B2B (travel
  // manager, controladoria, CFO), não do consumidor — os termos_culturais, pensados
  // pro coração TikTok/Reddit, puxam conversa pessoa física e afinam o ângulo pro
  // discurso profissional que é o valor do LinkedIn. Este campo deixa apontar a lane
  // pro léxico B2B certo (ex. VOLL: "gestão de viagens corporativas"). Vazio/ausente
  // = fallback pros termos_culturais (compat com marcas que já rodavam sem isto).
  termos_linkedin?: string[]
  // YouTube é ligável por marca, como o LinkedIn. Liga pra quem o público vive de vídeo
  // técnico e dia de campo (agro, indústria, B2B de produto): ali a prova está no vídeo
  // e na conversa em volta dele. Ausente/false = não raspa.
  youtube_ativo?: boolean
  // Termos DEDICADOS da lane YouTube: frase de busca de vídeo (como o público digitaria
  // na barra do YouTube), não termo de marca. Vazio/ausente = fallback pros termos_culturais.
  termos_youtube?: string[]
  // Idioma editorial da marca (ISO curto: 'pt', 'en', 'es'). Governa a peneira de
  // idioma da lane LinkedIn — o actor busca global e não filtra geo/idioma, então post
  // fora do idioma da marca é ruído (ex.: GRC global em inglês pra marca BR). Ausente =
  // 'pt' (todos os tenants atuais são BR). Só o LinkedIn usa isto hoje; as outras fontes
  // já vêm ancoradas em BR pelos parâmetros de busca.
  idioma?: string
  // País do CALENDÁRIO da marca (ISO-2: 'BR', 'AU', 'US'). Distinto de `idioma`:
  // idioma governa a peneira de texto do LinkedIn, país governa QUAL agenda faz
  // sentido. Uma granola australiana fala português nenhum, mas o problema não é
  // esse — é que o Dia dos Pais dela é em setembro, o Brasileirão não existe e
  // "volta às aulas" cai em janeiro. Sem este campo, assinar um domínio jogava a
  // marca dentro do calendário brasileiro sem que nada avisasse. Ausente = 'BR'.
  pais?: string
  // Domínios da agenda cultural compartilhada (pulso_cultural) que esta marca ASSINA.
  // Ex.: ['esporte','entretenimento','musica','massa']. É o eixo que separa marca
  // cultural-led (assina muitos) de category-led (assina 0-1 ou nenhum). Ausente/vazio =
  // NÃO puxa agenda, roda só as lanes evergreen+marca (fallback = comportamento atual).
  dominios_culturais?: string[]
  // Dial 0..1: quanto a agenda viva domina o mix vs. lanes evergreen/marca. Escala o
  // número de clusters de agenda por varredura (N = round(peso × CAP)). Ausente = 0.5.
  // 0 = ignora agenda mesmo com domínios assinados; 1 = puxa o teto de clusters.
  peso_cultural?: number
  // Por que os dois campos acima estão como estão. Gravado junto quando a derivação
  // (perfilCultural.ts) os calcula. Não é enfeite: sem a frase, `peso_cultural: 0`
  // numa marca B2B é indistinguível de campo esquecido, e ninguém ousa mexer num
  // número que não sabe de onde veio. É o que torna o derivado auditável e editável.
  justificativa_cultural?: string
  // Alguém olhou a marca, discordou da derivação e decidiu na mão. Só a
  // reavaliação em lote lê este campo, e o que ela faz é PULAR a marca.
  //
  // Existe porque a alternativa era inferir: "tem justificativa_cultural logo é
  // derivado". Inferência funciona hoje e passa a mentir no dia em que a
  // justificativa for escrita por outro caminho — e a mentira custa a escolha
  // manual de alguém, sobrescrita em lote, sem aviso. Flag explícita não tem
  // esse futuro.
  perfil_cultural_manual?: boolean
}

// Entrada da AGENDA CULTURAL compartilhada (tabela pulso_cultural). Brand-agnóstica:
// computada uma vez por ciclo no nível do tenant e reusada por todas as marcas que
// assinam o domínio. tenant_id null = agenda global curada pela ACID. Âncoras datadas
// (Oscar em março, junino em junho) usam janela; perenes (Brasileirão) deixam null.
export interface PulsoCultural {
  id: string
  tenant_id: string | null
  dominio: string
  titulo: string
  termos: string[]
  janela_inicio: string | null
  janela_fim: string | null
  peso: number
  ativo: boolean
  origem: string
  created_at: string
  // País (ISO-2) a que esta linha pertence. null = UNIVERSAL, vale em qualquer
  // calendário ("lançamentos de streaming", "comportamento nas redes"). Quase toda
  // linha é datada de um país específico — mesmo as que não parecem: "Dia dos Pais"
  // é agosto no BR e setembro na AU. Sem esta coluna, uma marca estrangeira que
  // assina `massa` recebe o calendário brasileiro inteiro, calada.
  pais?: string | null
  // Linha PRÓPRIA de uma marca: a data ou o pulso que só aquele cliente vive
  // (Dia do Corretor para a Bradesco, lançamento da Vivo). null = linha de
  // domínio, que vale para quem assina. Não é `tenant_id`: o tenant é a AGÊNCIA
  // — as marcas da Caramelo moram todas no mesmo — e escopo por tenant daria o
  // Dia do Corretor à Vivo.
  marca_id?: string | null
}

export interface Marca {
  id: string
  nome: string
  yaml_conhecimento: MarcaKnowledge
  status_varredura: boolean
  intervalo_horas: number
  ultima_varredura: string | null
  tenant_id: string | null
  created_at: string
}

// ─── TENANCY (Acid Fabric) ─────────────────────────────────

// Marca white-label do tenant (subset tipado de tenants.branding jsonb).
// Editável pelo admin do tenant via RPC atualizar_branding (Fase 4D); aplicado
// ao chrome na Fase 4E. Todos os campos opcionais; ausência = fallback ACID.
export interface TenantBranding {
  display_name?: string
  logo_url?: string
  cor_primaria?: string
  cor_destaque?: string
}

export interface Tenant {
  id: string
  nome: string
  tipo: 'studio' | 'agency' | 'holding' | 'company'
  status: 'ativo' | 'suspenso' | 'cancelado'
  cnpj: string | null
  endereco: Record<string, unknown>
  cobranca: Record<string, unknown>
  branding: Record<string, unknown>
  // Camada 2 do prompt: a lente criativa do tenant (bounded, não sobrescreve o
  // motor ACID nem a trava anti-fabricação). Preenchida na Fase 4.
  perfil_criativo: Record<string, unknown>
  seats: number
  parent_tenant_id: string | null
  // Cache do saldo de créditos (fonte de verdade é o creditos_ledger; esta
  // coluna é o snapshot mantido atômico pela função credito_lancar). Fase 3A.
  saldo_creditos: number
  created_at: string
}

// Extrato de créditos (Fase 3A). Um lançamento por evento de custo:
// +recarga / -consumo (report, radar_run). saldo_after = snapshot do saldo
// do tenant logo depois deste lançamento.
export interface CreditoLedger {
  id: string
  tenant_id: string
  delta: number
  motivo: 'report' | 'radar_run' | 'recarga' | 'ajuste'
  ref_id: string | null
  saldo_after: number
  created_at: string
}

export interface TenantUser {
  tenant_id: string
  user_id: string
  role: 'admin' | 'editor' | 'viewer'
  created_at: string
}

// Módulos = os "apps" do Acid Fabric que o tenant assinou (analogia Adobe).
// Fase 4A. Enforcement (esconder feature não assinada) vem nas fatias de UI.
export type ModuloNome = 'radar' | 'reports' | 'dados_semanticos' | 'listening'

export interface TenantModulo {
  tenant_id: string
  modulo: ModuloNome
  ativo: boolean
  created_at: string
  updated_at: string
}

// Contrato vigente do tenant. data_fim é derivada do plano_tipo por trigger.
// Uma linha por ciclo (histórico de renovações). Fase 4A.
export interface Assinatura {
  id: string
  tenant_id: string
  plano_tipo: 'mensal' | 'trimestral' | 'semestral' | 'anual'
  data_inicio: string
  data_fim: string
  auto_renovacao: boolean
  status: 'ativa' | 'expirada' | 'cancelada'
  created_at: string
}

export interface TrendDrop {
  id: string
  marca_id: string
  insight_titulo: string
  categoria_funil: 'growth' | 'base'
  status_hype: 'em_alta' | 'subindo' | 'estabilizando' | 'esfriando'
  indice_hype: number
  descricao_fato: string
  gancho_produto: string
  links_fontes: string[]
  score_densidade: number
  score_transbordo: number
  score_velocidade: number
  created_at: string
  marca?: Marca
}

export interface RawDataPoint {
  fonte: 'reddit' | 'news' | 'twitter' | 'tiktok' | 'linkedin' | 'youtube'
  titulo: string
  url: string
  snippet: string
  comentarios?: number
  upvotes?: number
  coletado_em: string
}

export interface HypeScore {
  total: number
  densidade: number
  transbordo: number
  velocidade: number
  status: TrendDrop['status_hype']
}
