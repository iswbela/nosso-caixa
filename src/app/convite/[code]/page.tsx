import Link from "next/link";
import { getUser } from "@/lib/auth";
import { findValidInvite } from "@/lib/invites";
import { AuthShell } from "@/components/AuthShell";
import { AcceptInvite } from "./AcceptInvite";

export const metadata = { title: "Convite · Nosso Caixa" };

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [invite, user] = await Promise.all([findValidInvite(code), getUser()]);
  return (
    <AuthShell solo>
      {!invite ? (
        <>
          <h1>Convite inválido</h1>
          <p className="au-lead">Este convite expirou ou já foi usado. Peça um novo link.</p>
          <div className="au-actions">
            <Link className="au-btn" href="/">
              Ir para o início
            </Link>
          </div>
        </>
      ) : (
        <>
          <h1>Entrar em {invite.group.name}</h1>
          <p className="au-lead">Você foi convidado(a) para dividir as finanças deste grupo.</p>
          {user ? (
            <AcceptInvite code={code} />
          ) : (
            <div className="au-actions">
              <Link className="au-btn" href={`/cadastro?convite=${code}`}>
                Criar conta e entrar
              </Link>
              <Link className="au-btn ghost" href={`/login?convite=${code}`}>
                Já tenho conta
              </Link>
            </div>
          )}
        </>
      )}
    </AuthShell>
  );
}
