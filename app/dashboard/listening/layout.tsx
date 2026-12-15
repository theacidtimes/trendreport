import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkIsAdmin } from "@/lib/admin";
import { moduloAtivo } from "@/lib/modulos";
import Sidebar from "@/components/Sidebar";
import ModuloBloqueado from "@/components/ModuloBloqueado";

export default async function ListeningLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  if (!(await moduloAtivo(supabase, "listening"))) {
    return <ModuloBloqueado modulo="listening" />;
  }

  const isAdmin = await checkIsAdmin(supabase);

  return (
    <div className="h-screen w-screen overflow-hidden bg-bg">
      <Sidebar userEmail={user.email} isAdmin={isAdmin} />
      <main className="h-full md:pl-20 overflow-y-auto">{children}</main>
    </div>
  );
}
