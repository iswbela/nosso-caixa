import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";

export const metadata = { title: "Entrar · Nosso Caixa" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; convite?: string }> }) {
  const sp = await searchParams;
  if (await getUser()) redirect(sp.next ?? "/");
  return (
    <AuthShell
      eyebrow="Que bom te ver de novo"
      title="O dinheiro da casa, em um só lugar."
      text="Faturas, contas fixas e a renda de todo mundo, divididas do jeito que vocês combinaram."
    >
      <h1>Entrar</h1>
      <p className="au-lead">Acesse as finanças da sua casa.</p>
      <AuthForm mode="login" next={sp.next} invite={sp.convite} />
    </AuthShell>
  );
}
