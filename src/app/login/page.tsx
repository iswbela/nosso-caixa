import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm, Brand } from "@/components/AuthForm";

export const metadata = { title: "Entrar · Nosso Caixa" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; convite?: string }> }) {
  const sp = await searchParams;
  if (await getUser()) redirect(sp.next ?? "/");
  return (
    <div className="auth">
      <div className="panel auth-card">
        <Brand />
        <h1>Entrar</h1>
        <p className="lead">Acesse as finanças da sua casa.</p>
        <AuthForm mode="login" next={sp.next} invite={sp.convite} />
      </div>
    </div>
  );
}
