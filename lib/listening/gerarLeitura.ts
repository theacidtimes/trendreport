// Execução da leitura no worker (service role): lê os itens, chama a IA,
// confere e grava. O app só escreve a linha 'na_fila'.
import { conferir, gerarComIA, montarCorpus, montarMetodo, MODELO_LEITURA_ESTUDO, type ItemBanco } from "./leitura";

import { custoAnthropic, registrarCustos } from "../custos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseLike = any;

const PAGINA = 1000;

export async function executarLeitura(supabase: SupabaseLike, id: string): Promise<boolean> {
  const { data: pedido } = await supabase
    .from("listening_leitura")
    .update({ status: "gerando", iniciada_em: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "na_fila")
    .select("id, projeto_id")
    .maybeSingle();
  if (!pedido) return true;

  const falhar = async (erro: string) => {
    await supabase
      .from("listening_leitura")
      .update({ status: "falhou", erro: erro.slice(0, 500), concluida_em: new Date().toISOString() })
      .eq("id", id);
    return false;
  };

  try {
    const { data: projeto, error } = await supabase
      .from("listening_projeto")
      .select("titulo, tenant_id, marca_id, escopo_dentro, escopo_fora, cliente_nao_quer, marca:marcas(nome)")
      .eq("id", pedido.projeto_id)
      .single();
    if (error || !projeto) return falhar("Estudo não encontrado.");

    const { data: hipoteses } = await supabase
      .from("listening_hipotese")
      .select("id, texto, a_favor, contra")
      .eq("projeto_id", pedido.projeto_id)
      .eq("status", "ativa")
      .order("ordem")
      .order("created_at");

    const itens: ItemBanco[] = [];
    for (let de = 0; ; de += PAGINA) {
      const { data, error: e } = await supabase
        .from("listening_item")
        .select("fonte, texto, url, publicado_em, metricas")
        .eq("projeto_id", pedido.projeto_id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(de, de + PAGINA - 1);
      if (e) return falhar(`Falha ao ler os itens: ${e.message}`);
      itens.push(...(data ?? []));
      if (!data || data.length < PAGINA) break;
    }

    const corpus = montarCorpus(itens);
    if (!corpus.length) return falhar("Não há itens coletados para ler. Rode a coleta primeiro.");

    const { data: rodadas } = await supabase
      .from("listening_rodada")
      .select("log")
      .eq("projeto_id", pedido.projeto_id)
      .order("pedida_em", { ascending: false })
      .limit(1);
    // limites e falhas descrevem a última rodada; as antigas já foram superadas
    const metodo = montarMetodo(corpus, rodadas?.[0]?.log ?? []);

    const contexto = [
      projeto.escopo_dentro && `O que entra: ${projeto.escopo_dentro}`,
      projeto.escopo_fora && `O que fica de fora: ${projeto.escopo_fora}`,
      projeto.cliente_nao_quer && `O cliente não quer: ${projeto.cliente_nao_quer}`,
    ]
      .filter(Boolean)
      .join("\n");

    const hips = hipoteses ?? [];
    const res = await gerarComIA({ marca: projeto.marca?.nome ?? projeto.titulo, contexto, hipoteses: hips, corpus });
    // registrado antes da conferência: a chamada é paga mesmo se a leitura for descartada
    const custo = custoAnthropic(MODELO_LEITURA_ESTUDO, { input_tokens: res.tokensIn, output_tokens: res.tokensOut });
    if (custo !== null) {
      await registrarCustos(supabase, [
        {
          tenantId: projeto.tenant_id,
          marcaId: projeto.marca_id,
          origem: "listening",
          provedor: "anthropic",
          detalhe: MODELO_LEITURA_ESTUDO,
          ref: `listening_leitura:${id}`,
          custoUsd: custo,
          tokensIn: res.tokensIn,
          tokensOut: res.tokensOut,
        },
      ]);
    }
    const conteudo = conferir(res.raw, corpus, hips, metodo);
    if (!conteudo.resumo.length) return falhar("A leitura veio sem nenhum achado com evidência válida.");

    const { error: e2 } = await supabase
      .from("listening_leitura")
      .update({
        status: "pronta",
        conteudo,
        modelo: MODELO_LEITURA_ESTUDO,
        tokens_in: res.tokensIn,
        tokens_out: res.tokensOut,
        concluida_em: new Date().toISOString(),
      })
      .eq("id", id);
    if (e2) return falhar(`Falha ao gravar a leitura: ${e2.message}`);

    for (const [k, h] of hips.entries()) {
      await supabase.from("listening_hipotese").update({ veredito: conteudo.hipoteses[k].veredito }).eq("id", h.id);
    }
    console.log(`[LISTENING] leitura ${id}: ${corpus.length} itens lidos, ${res.tokensIn}/${res.tokensOut} tokens.`);
    return true;
  } catch (e) {
    console.error(e);
    return falhar(e instanceof Error ? e.message : String(e));
  }
}
