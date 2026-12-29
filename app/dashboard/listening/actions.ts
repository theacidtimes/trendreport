"use server";

import { lerFotos } from "@/lib/listening/midia";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { moduloAtivo } from "@/lib/modulos";
import {
  DECLARACOES,
  avaliarProntidao,
  marcaTemDNA,
  normalizarLista,
  type Fontes,
} from "@/lib/listening/prontidao";
import { lerMaterialComIA, type ArquivoLeitura } from "@/lib/listening/sugestao";
import { montarPlano, termosDoDNA } from "@/lib/listening/coleta";

const OBJETIVOS = ["pitch", "cliente_ativo", "estudo_interno"] as const;
// A leitura manda os arquivos em base64 numa chamada só. O limite da API é 32 MB
// de requisição, e base64 incha ~33%: 20 MB de arquivo cabe com folga.
const LIMITE_LEITURA_BYTES = 20 * 1024 * 1024;
const FALHA_LEITURA = "Não consegui ler este arquivo agora. Tente de novo.";

async function sessao() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão expirada. Entre de novo.");
  if (!(await moduloAtivo(supabase, "listening"))) {
    throw new Error("O módulo Listening não está no plano desta conta.");
  }
  return { supabase, user };
}

const texto = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

export async function criarProjeto(fd: FormData): Promise<void> {
  const { supabase, user } = await sessao();
  const marca_id = texto(fd, "marca_id");
  const titulo = texto(fd, "titulo");
  if (!marca_id || !titulo) throw new Error("Escolha a marca e dê um título ao estudo.");

  const { data, error } = await supabase
    .from("listening_projeto")
    .insert({ marca_id, titulo, created_by: user.id })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Não foi possível criar o estudo.");
  redirect(`/dashboard/listening/${data.id}`);
}

// Salva SÓ o que veio no formulário. A tela é em passos e cada passo manda os
// seus campos: se o passo 3 apagasse o briefing do passo 2 por não tê-lo no
// FormData, a planner perderia texto sem aviso.
const CAMPOS_TEXTO = ["prazo", "escopo_dentro", "escopo_fora", "cliente_nao_quer", "onde_publicar"] as const;
const CAMPOS_FONTE = ["perfis_proprios", "concorrentes", "creators", "hashtags", "termos_busca", "pracas"] as const;

export async function salvarProjeto(id: string, fd: FormData): Promise<void> {
  const { supabase } = await sessao();

  const { data: atual, error: e0 } = await supabase
    .from("listening_projeto")
    .select("teto_usd, status, fontes")
    .eq("id", id)
    .single();
  if (e0 || !atual) throw new Error("Estudo não encontrado.");
  if (atual.status === "rodando") throw new Error("O estudo está rodando e não pode ser editado.");

  const upd: Record<string, unknown> = {};

  const titulo = texto(fd, "titulo");
  if (fd.has("titulo") && titulo) upd.titulo = titulo;

  for (const k of CAMPOS_TEXTO) if (fd.has(k)) upd[k] = texto(fd, k);

  if (fd.has("objetivo")) {
    const o = texto(fd, "objetivo");
    if (o && !(OBJETIVOS as readonly string[]).includes(o)) throw new Error("Objetivo inválido.");
    upd.objetivo = o;
  }

  if (CAMPOS_FONTE.some((k) => fd.has(k))) {
    const fontes: Fontes = { ...((atual.fontes ?? {}) as Fontes) };
    for (const k of CAMPOS_FONTE) {
      if (!fd.has(k)) continue;
      const bruto = String(fd.get(k) ?? "");
      fontes[k] =
        k === "hashtags"
          ? normalizarLista(bruto).map((h) => h.replace(/^#+/, ""))
          : normalizarLista(bruto, k === "perfis_proprios" || k === "concorrentes" || k === "creators");
    }
    upd.fontes = fontes;
  }

  // O marcador _decl diz que o formulário trouxe as declarações (checkbox
  // desmarcado não vem no FormData; sem o marcador não dá para saber se foi
  // desmarcado ou se o formulário nem tem o campo).
  if (fd.has("_decl")) upd.declaracoes = DECLARACOES.filter((d) => fd.get(`decl_${d}`) === "on");

  // Mudar o teto desfaz a aprovação: aprovar um valor e depois subir o número
  // sem reaprovar abriria caminho para gastar mais do que alguém aceitou.
  if (fd.has("teto_usd")) {
    const { data: admin } = await supabase.rpc("sou_admin_do_meu_tenant");
    if (admin !== true) throw new Error("Só o admin muda o limite de gasto.");
    const tetoNovo = Number(String(fd.get("teto_usd") ?? "").replace(",", "."));
    if (!Number.isFinite(tetoNovo) || tetoNovo <= 0 || tetoNovo > 500) {
      throw new Error("O teto de custo precisa estar entre US$ 0,01 e US$ 500.");
    }
    upd.teto_usd = tetoNovo;
    if (Number(atual.teto_usd) !== tetoNovo) {
      upd.teto_aprovado_em = null;
      upd.teto_aprovado_por = null;
    }
  }

  if (!Object.keys(upd).length) return;
  // Mexeu no estudo depois de liberado: volta a rascunho e passa pelo portão de novo.
  if (atual.status === "pronto") upd.status = "rascunho";

  const { error } = await supabase.from("listening_projeto").update(upd).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

// O passo de destino vai no bind, não num campo: o botão "continuar" do passo 2
// fica fora do formulário, e o name/value dele não chega no FormData.
export async function salvarEContinuar(id: string, passo: 3 | 4, fd: FormData): Promise<void> {
  await salvarProjeto(id, fd);
  redirect(`/dashboard/listening/${id}?passo=${passo}`);
}

export async function adicionarHipotese(id: string, fd: FormData): Promise<void> {
  const { supabase } = await sessao();
  const t = texto(fd, "texto");
  if (!t) throw new Error("Escreva a hipótese em uma frase.");

  const { count } = await supabase
    .from("listening_hipotese")
    .select("id", { count: "exact", head: true })
    .eq("projeto_id", id);

  const { error } = await supabase.from("listening_hipotese").insert({
    projeto_id: id,
    ordem: count ?? 0,
    texto: t,
    a_favor: texto(fd, "a_favor"),
    contra: texto(fd, "contra"),
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

// Aceitar é o ato que transforma a sugestão da IA em palpite do planejamento.
export async function aceitarHipotese(id: string, hipoteseId: string): Promise<void> {
  const { supabase } = await sessao();
  const { error } = await supabase
    .from("listening_hipotese")
    .update({ status: "ativa" })
    .eq("id", hipoteseId)
    .eq("projeto_id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

export async function removerHipotese(id: string, hipoteseId: string): Promise<void> {
  const { supabase } = await sessao();
  const { error } = await supabase.from("listening_hipotese").delete().eq("id", hipoteseId).eq("projeto_id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

// O arquivo sobe direto do navegador para o bucket (a policy confere o tenant no
// caminho); aqui só se registra a linha. O caminho é conferido de novo: a
// action não confia no que o cliente diz sobre onde o arquivo está.
export async function registrarMaterial(
  id: string,
  m: { nome: string; mime: string; bytes: number; storage_path: string }
): Promise<void> {
  const { supabase, user } = await sessao();
  const { data: p } = await supabase.from("listening_projeto").select("tenant_id").eq("id", id).single();
  if (!p?.tenant_id || !m.storage_path.startsWith(`${p.tenant_id}/${id}/`)) {
    throw new Error("Caminho de arquivo inválido para este estudo.");
  }
  const { error } = await supabase.from("listening_material").insert({
    projeto_id: id,
    nome: m.nome,
    mime: m.mime,
    bytes: m.bytes,
    storage_path: m.storage_path,
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

export async function removerMaterial(id: string, materialId: string): Promise<void> {
  const { supabase } = await sessao();
  const { data: m } = await supabase
    .from("listening_material")
    .select("storage_path")
    .eq("id", materialId)
    .eq("projeto_id", id)
    .single();
  if (m?.storage_path) await supabase.storage.from("listening-material").remove([m.storage_path]);
  const { error } = await supabase.from("listening_material").delete().eq("id", materialId).eq("projeto_id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

const ehPdf = (nome: string, mime: string | null) => mime === "application/pdf" || /\.pdf$/i.test(nome);
const ehTexto = (nome: string, mime: string | null) => (mime ?? "").startsWith("text/") || /\.(txt|md)$/i.test(nome);

// Lê o material subido e propõe os campos do estudo. Custa uma chamada ao
// modelo por clique, então roda só quando a planner pede. Re-ler troca as
// sugestões anteriores; hipótese já aceita não é tocada.
export async function lerMaterial(id: string): Promise<void> {
  const { supabase } = await sessao();

  const { data: p, error } = await supabase
    .from("listening_projeto")
    .select("objetivo, status, marca:marcas(nome, yaml_conhecimento)")
    .eq("id", id)
    .single();
  if (error || !p) throw new Error("Estudo não encontrado.");
  if (p.status === "rodando") throw new Error("O estudo está rodando e não pode ser editado.");

  const { data: materiais } = await supabase
    .from("listening_material")
    .select("id, nome, mime, bytes, storage_path")
    .eq("projeto_id", id)
    .order("created_at");
  if (!materiais?.length) throw new Error("Suba ao menos um documento antes de pedir a leitura.");

  const arquivos: ArquivoLeitura[] = [];
  const lidos: { id: string; nome: string }[] = [];
  let total = 0;

  for (const m of materiais) {
    const falhou = async (motivo: string) => {
      await supabase.from("listening_material").update({ extracao: "falhou", extracao_erro: motivo }).eq("id", m.id);
    };
    if (!ehPdf(m.nome, m.mime) && !ehTexto(m.nome, m.mime)) {
      await falhou("Formato sem leitura. Exporte como PDF.");
      continue;
    }
    if (total + (m.bytes ?? 0) > LIMITE_LEITURA_BYTES) {
      await falhou("O conjunto passa de 20 MB. Leia em partes ou reduza o arquivo.");
      continue;
    }
    const { data: blob, error: eDown } = await supabase.storage.from("listening-material").download(m.storage_path);
    if (eDown || !blob) {
      await falhou("Não foi possível baixar o arquivo.");
      continue;
    }
    const buf = Buffer.from(await blob.arrayBuffer());
    total += buf.length;
    arquivos.push(
      ehPdf(m.nome, m.mime)
        ? { nome: m.nome, tipo: "pdf", base64: buf.toString("base64") }
        : { nome: m.nome, tipo: "texto", texto: buf.toString("utf8") }
    );
    lidos.push({ id: m.id, nome: m.nome });
  }
  if (!arquivos.length) {
    // O motivo de cada arquivo já está gravado e aparece no cartão dele.
    revalidatePath(`/dashboard/listening/${id}`);
    return;
  }

  const marca = p.marca as unknown as { nome: string; yaml_conhecimento: Record<string, unknown> | null } | null;
  const dna = marca?.yaml_conhecimento ?? {};
  let leitura;
  try {
    leitura = await lerMaterialComIA(arquivos, {
      marca: marca?.nome ?? "",
      objetivo: p.objetivo,
      produto: typeof dna.produto === "string" ? dna.produto : undefined,
      tom: typeof dna.tom === "string" ? dna.tom : undefined,
    });
  } catch (e) {
    // O erro técnico vai pro log; na tela fica o que a planner consegue fazer.
    // Sem throw: em produção ele vira a tela genérica de erro do servidor.
    console.error(`[LISTENING] leitura ${id} falhou:`, e);
    for (const l of lidos) {
      await supabase.from("listening_material").update({ extracao: "falhou", extracao_erro: FALHA_LEITURA }).eq("id", l.id);
    }
    revalidatePath(`/dashboard/listening/${id}`);
    return;
  }
  console.log(
    `[LISTENING] leitura ${id}: ${arquivos.length} arquivo(s), ${leitura.tokensIn} tokens in, ${leitura.tokensOut} out`
  );

  const { sugestao } = leitura;
  for (const l of lidos) {
    const r = sugestao.resumos.find((x) => x.arquivo === l.nome);
    await supabase
      .from("listening_material")
      .update({ extracao: "ok", extracao_erro: null, resumo: r?.resumo ?? null })
      .eq("id", l.id);
  }

  await supabase
    .from("listening_projeto")
    .update({ sugestao, sugerido_em: new Date().toISOString() })
    .eq("id", id);

  // Sugestões antigas e ainda não aceitas saem; as novas entram como sugeridas.
  await supabase.from("listening_hipotese").delete().eq("projeto_id", id).eq("status", "sugerida");
  if (sugestao.hipoteses.length) {
    const { count } = await supabase
      .from("listening_hipotese")
      .select("id", { count: "exact", head: true })
      .eq("projeto_id", id);
    const { error: eH } = await supabase.from("listening_hipotese").insert(
      sugestao.hipoteses.map((h, n) => ({
        projeto_id: id,
        ordem: (count ?? 0) + n,
        texto: h.texto,
        a_favor: h.a_favor || null,
        contra: h.contra || null,
        status: "sugerida",
        sugerida_por_ia: true,
      }))
    );
    if (eH) throw new Error(eH.message);
  }
  revalidatePath(`/dashboard/listening/${id}`);
}

// Libera o estudo para rodar. O portão é conferido AQUI, no servidor, com o que
// está no banco: o botão desabilitado na tela é só conveniência.
// Um clique para quem roda: confere o que é obrigatório, registra o teto que o
// admin deixou definido, libera e põe a coleta na fila.
export async function rodarColeta(id: string): Promise<void> {
  const { supabase, user } = await sessao();
  const { data: p, error } = await supabase
    .from("listening_projeto")
    .select("*, marca:marcas(yaml_conhecimento)")
    .eq("id", id)
    .single();
  if (error || !p) throw new Error("Estudo não encontrado.");
  if (p.status === "rodando") return;

  const [{ count: materiais }, { count: hipoteses }] = await Promise.all([
    supabase.from("listening_material").select("id", { count: "exact", head: true }).eq("projeto_id", id),
    supabase
      .from("listening_hipotese")
      .select("id", { count: "exact", head: true })
      .eq("projeto_id", id)
      .eq("status", "ativa"),
  ]);
  const aprovado = p.teto_aprovado_em ?? new Date().toISOString();
  const r = avaliarProntidao({
    projeto: { ...p, teto_aprovado_em: aprovado },
    materiais: materiais ?? 0,
    hipoteses: hipoteses ?? 0,
    marcaTemDNA: marcaTemDNA((p.marca as { yaml_conhecimento: unknown } | null)?.yaml_conhecimento),
  });
  if (!r.pronto) {
    const falta = r.itens.filter((i) => i.nivel === "bloqueante" && !i.ok).map((i) => i.titulo);
    throw new Error(`Falta preencher: ${falta.join("; ")}.`);
  }

  const { error: e2 } = await supabase
    .from("listening_projeto")
    .update({
      status: p.status === "rascunho" ? "pronto" : p.status,
      ...(p.teto_aprovado_em ? {} : { teto_aprovado_em: aprovado, teto_aprovado_por: user.id }),
    })
    .eq("id", id);
  if (e2) throw new Error(e2.message);
  await pedirRodada(id);
  revalidatePath("/dashboard/listening");
}

// O plano e o teto ficam congelados na rodada. Quem coleta é o
// worker da fila (GitHub Actions), que puxa as rodadas em 'na_fila'.
async function pedirRodada(id: string): Promise<void> {
  const { supabase, user } = await sessao();
  const { data: p, error } = await supabase
    .from("listening_projeto")
    .select("status, fontes, teto_usd, teto_aprovado_em, marca:marcas(yaml_conhecimento)")
    .eq("id", id)
    .single();
  if (error || !p) throw new Error("Estudo não encontrado.");
  if (!["pronto", "concluido", "falhou"].includes(p.status)) {
    throw new Error(
      p.status === "rodando"
        ? "Já há uma coleta em andamento neste estudo."
        : "Libere o estudo (passo 4) antes de rodar a coleta."
    );
  }
  if (!p.teto_aprovado_em) throw new Error("Aprove o teto de custo antes de rodar a coleta.");

  const teto = Number(p.teto_usd);
  const plano = montarPlano({
    fontes: (p.fontes ?? {}) as Fontes,
    termosDNA: termosDoDNA((p.marca as unknown as { yaml_conhecimento: unknown } | null)?.yaml_conhecimento),
    tetoUsd: teto,
  });
  if (!plano.tarefas.length) {
    throw new Error("Não há o que coletar: cadastre perfis, termos ou hashtags no passo 3, ou complete os termos do DNA da marca.");
  }

  const { error: e2 } = await supabase.from("listening_rodada").insert({
    projeto_id: id,
    teto_usd: teto,
    estimativa_usd: plano.estimativaUsd,
    plano,
    pedida_por: user.id,
  });
  if (e2) {
    // índice único: uma rodada ativa por estudo (o duplo clique não cobra duas vezes)
    if (e2.code === "23505") throw new Error("Já existe uma coleta na fila ou em andamento neste estudo.");
    throw new Error(e2.message);
  }
  revalidatePath(`/dashboard/listening/${id}`);
}

export async function cancelarRodada(id: string, rodadaId: string): Promise<void> {
  const { supabase } = await sessao();
  // Só cancela o que ainda não começou: coleta em andamento já está gastando.
  const { error } = await supabase
    .from("listening_rodada")
    .update({ status: "cancelada", concluida_em: new Date().toISOString() })
    .eq("id", rodadaId)
    .eq("projeto_id", id)
    .eq("status", "na_fila");
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

// ── Leitura (fase 4) ────────────────────────────────────────────────────────

export async function pedirLeitura(id: string): Promise<void> {
  const { supabase, user } = await sessao();
  const { count } = await supabase
    .from("listening_item")
    .select("id", { count: "exact", head: true })
    .eq("projeto_id", id);
  if (!count) throw new Error("Rode a coleta antes de gerar a leitura.");
  const { error } = await supabase.from("listening_leitura").insert({ projeto_id: id, pedida_por: user.id });
  // índice único: um pedido ativo por estudo (duplo clique não gera duas vezes)
  if (error && error.code !== "23505") throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
  revalidatePath(`/dashboard/listening/${id}/leitura`);
}

export async function publicarLeitura(id: string, leituraId: string, publicar: boolean): Promise<void> {
  const { supabase } = await sessao();
  const { error } = await supabase
    .from("listening_leitura")
    .update({ publicada_em: publicar ? new Date().toISOString() : null })
    .eq("id", leituraId)
    .eq("projeto_id", id)
    .eq("status", "pronta");
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}/leitura`);
}

// ── Fotos da entrega ────────────────────────────────────────────────────────

export async function registrarFoto(id: string, foto: { caminho: string; credito: string }): Promise<void> {
  const { supabase } = await sessao();
  const { data: p } = await supabase.from("listening_projeto").select("tenant_id, fotos").eq("id", id).single();
  const credito = foto.credito.trim().slice(0, 200);
  if (!p?.tenant_id || !foto.caminho.startsWith(`${p.tenant_id}/${id}/`)) {
    throw new Error("Caminho de arquivo inválido para este estudo.");
  }
  if (!credito) throw new Error("Informe o crédito da foto.");
  const { error } = await supabase
    .from("listening_projeto")
    .update({ fotos: [...lerFotos(p.fotos), { caminho: foto.caminho, credito }] })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}/leitura`);
}

export async function removerFoto(id: string, caminho: string): Promise<void> {
  const { supabase } = await sessao();
  const { data: p } = await supabase.from("listening_projeto").select("fotos").eq("id", id).single();
  const fotos = lerFotos(p?.fotos);
  if (!fotos.some((f) => f.caminho === caminho)) return;
  const { error } = await supabase
    .from("listening_projeto")
    .update({ fotos: fotos.filter((f) => f.caminho !== caminho) })
    .eq("id", id);
  if (error) throw new Error(error.message);
  await supabase.storage.from("listening-fotos").remove([caminho]);
  revalidatePath(`/dashboard/listening/${id}/leitura`);
}
