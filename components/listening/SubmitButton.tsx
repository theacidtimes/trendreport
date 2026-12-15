"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

// Botão de submit que se desabilita enquanto o formulário envia. Sem isso o
// "Criar" não dava sinal nenhum e um clique repetido criou 3 estudos iguais.
export default function SubmitButton({
  children,
  pendente = "Salvando…",
  className,
  disabled,
}: {
  children: React.ReactNode;
  pendente?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} className={className}>
      {pending && <Loader2 className="w-4 h-4 animate-spin" />}
      {pending ? pendente : children}
    </button>
  );
}
