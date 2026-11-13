import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { findValidInvite } from "@/lib/invites";

export const metadata = { title: "Criar conta · Nosso Caixa" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  const sp = await searchParams;
  if (await getUser()) redirect("/");
  const invite = sp.convite ? await findValidInvite(sp.convite) : null;
  return (
    <AuthShell
      eyebrow="Boas-vindas"
      title="Comece a dividir as contas sem planilha."
      text="Crie sua conta, convide quem mora com você e vejam juntos quanto cada um paga no mês."
    >
      <h1>Criar conta</h1>
      <p className="au-lead">
        {invite ? (
          <>
            Você foi convidado(a) para <b>{invite.group.name}</b>.
          </>
        ) : (
          "Organize as contas da casa com quem mora com você."
        )}
      </p>
      <AuthForm mode="register" invite={invite?.code} />
    </AuthShell>
  );
}
