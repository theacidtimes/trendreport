"use client";

import { useCallback, useEffect, useRef } from "react";

// Campo de texto que cresce com o conteúdo: nada fica cortado nem escondido
// atrás de rolagem. `umaLinha` mantém o comportamento de um input (Enter envia).
export default function AutoTextarea({
  umaLinha,
  className = "",
  onInput,
  onKeyDown,
  ...props
}: React.ComponentProps<"textarea"> & { umaLinha?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const ajustar = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, []);

  // Valor mudou por fora (assistente, importação de arquivo).
  useEffect(ajustar, [ajustar, props.value, props.defaultValue]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Largura mudou, ou o campo estava num bloco fechado e apareceu.
    let largura = -1;
    const obs = new ResizeObserver(() => {
      if (el.clientWidth === largura) return;
      largura = el.clientWidth;
      ajustar();
    });
    obs.observe(el);
    // O React limpa o formulário depois de uma action; a altura acompanha.
    const aoLimpar = () => setTimeout(ajustar);
    const form = el.form;
    form?.addEventListener("reset", aoLimpar);
    return () => {
      obs.disconnect();
      form?.removeEventListener("reset", aoLimpar);
    };
  }, [ajustar]);

  return (
    <textarea
      {...props}
      ref={ref}
      rows={props.rows ?? (umaLinha ? 1 : 3)}
      className={`${className} resize-none overflow-hidden`}
      onInput={(e) => {
        ajustar();
        onInput?.(e);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (umaLinha && e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }
      }}
    />
  );
}
