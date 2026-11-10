import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm, Brand } from "@/components/AuthForm";
import { findValidInvite } from "@/lib/invites";

export const metadata = { title: "Criar conta · Nosso Caixa" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  const sp = await searchParams;
  if (await getUser()) redirect("/");
  const invite = sp.convite ? await findValidInvite(sp.convite) : null;
  return (
    <div className="auth">
      <div className="panel auth-card">
        <Brand />
        <h1>Criar conta</h1>
        <p className="lead">
          {invite ? (
            <>
              Você foi convidado(a) para <b>{invite.group.name}</b>.
            </>
          ) : (
            "Organize as contas da casa com quem mora com você."
          )}
        </p>
        <AuthForm mode="register" invite={invite?.code} />
      </div>
    </div>
  );
}
