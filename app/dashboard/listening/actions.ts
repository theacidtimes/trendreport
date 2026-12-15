"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { moduloAtivo } from "@/lib/modulos";
import {
  DECLARACOES,
  avaliarProntidao,
  marcaTemDNA,
  normalizarLista,
  type Declaracao,
  type Fontes,
} from "@/lib/listening/prontidao";

const OBJETIVOS = ["pitch", "cliente_ativo", "estudo_interno"] as const;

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

// Salva briefing, fontes, declarações e teto num passo só. Mudar o teto desfaz
// a aprovação: aprovar um valor e depois subir o número sem reaprovar abriria
// caminho para gastar mais do que alguém aceitou.
export async function salvarProjeto(id: string, fd: FormData): Promise<void> {
  const { supabase } = await sessao();

  const { data: atual, error: e0 } = await supabase
    .from("listening_projeto")
    .select("teto_usd, teto_aprovado_em, status")
    .eq("id", id)
    .single();
  if (e0 || !atual) throw new Error("Estudo não encontrado.");
  if (atual.status === "rodando") throw new Error("O estudo está rodando e não pode ser editado.");

  const objetivo = texto(fd, "objetivo");
  if (objetivo && !(OBJETIVOS as readonly string[]).includes(objetivo)) {
    throw new Error("Objetivo inválido.");
  }

  const fontes: Fontes = {
    perfis_proprios: normalizarLista(String(fd.get("perfis_proprios") ?? ""), true),
    concorrentes: normalizarLista(String(fd.get("concorrentes") ?? ""), true),
    creators: normalizarLista(String(fd.get("creators") ?? ""), true),
    hashtags: normalizarLista(String(fd.get("hashtags") ?? "")).map((h) => h.replace(/^#+/, "")),
    termos_busca: normalizarLista(String(fd.get("termos_busca") ?? "")),
    pracas: normalizarLista(String(fd.get("pracas") ?? "")),
  };

  const declaracoes = DECLARACOES.filter((d) => fd.get(`decl_${d}`) === "on");

  const tetoNovo = Number(String(fd.get("teto_usd") ?? "").replace(",", "."));
  if (!Number.isFinite(tetoNovo) || tetoNovo <= 0 || tetoNovo > 500) {
    throw new Error("O teto de custo precisa estar entre US$ 0,01 e US$ 500.");
  }
  const tetoMudou = Number(atual.teto_usd) !== tetoNovo;

  const { error } = await supabase
    .from("listening_projeto")
    .update({
      titulo: texto(fd, "titulo") ?? undefined,
      objetivo,
      prazo: texto(fd, "prazo"),
      escopo_dentro: texto(fd, "escopo_dentro"),
      escopo_fora: texto(fd, "escopo_fora"),
      cliente_nao_quer: texto(fd, "cliente_nao_quer"),
      onde_publicar: texto(fd, "onde_publicar"),
      fontes,
      declaracoes,
      teto_usd: tetoNovo,
      ...(tetoMudou ? { teto_aprovado_em: null, teto_aprovado_por: null } : {}),
      // Mexeu no estudo depois de liberado: volta a rascunho e passa pelo portão de novo.
      status: atual.status === "pronto" ? "rascunho" : atual.status,
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
}

export async function aprovarTeto(id: string): Promise<void> {
  const { supabase, user } = await sessao();
  const { error } = await supabase
    .from("listening_projeto")
    .update({ teto_aprovado_em: new Date().toISOString(), teto_aprovado_por: user.id })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/listening/${id}`);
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

// Libera o estudo para rodar. O portão é conferido AQUI, no servidor, com o que
// está no banco: o botão desabilitado na tela é só conveniência.
export async function liberarParaRodar(id: string): Promise<void> {
  const { supabase } = await sessao();
  const { data: p, error } = await supabase
    .from("listening_projeto")
    .select("*, marca:marcas(yaml_conhecimento)")
    .eq("id", id)
    .single();
  if (error || !p) throw new Error("Estudo não encontrado.");

  const [{ count: materiais }, { count: hipoteses }] = await Promise.all([
    supabase.from("listening_material").select("id", { count: "exact", head: true }).eq("projeto_id", id),
    supabase.from("listening_hipotese").select("id", { count: "exact", head: true }).eq("projeto_id", id),
  ]);

  const r = avaliarProntidao({
    projeto: p,
    materiais: materiais ?? 0,
    hipoteses: hipoteses ?? 0,
    marcaTemDNA: marcaTemDNA((p.marca as { yaml_conhecimento: unknown } | null)?.yaml_conhecimento),
  });
  if (!r.pronto) {
    throw new Error(`Faltam ${r.pendentes} item(ns) no portão: ${r.itens.filter((i) => !i.ok).map((i) => i.titulo).join("; ")}.`);
  }

  const { error: e2 } = await supabase.from("listening_projeto").update({ status: "pronto" }).eq("id", id);
  if (e2) throw new Error(e2.message);
  revalidatePath(`/dashboard/listening/${id}`);
  revalidatePath("/dashboard/listening");
}

export type { Declaracao };
