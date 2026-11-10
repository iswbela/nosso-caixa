import Link from "next/link";
import { getUser } from "@/lib/auth";
import { findValidInvite } from "@/lib/invites";
import { Brand } from "@/components/AuthForm";
import { AcceptInvite } from "./AcceptInvite";

export const metadata = { title: "Convite · Nosso Caixa" };

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [invite, user] = await Promise.all([findValidInvite(code), getUser()]);
  return (
    <div className="auth">
      <div className="panel auth-card">
        <Brand />
        {!invite ? (
          <>
            <h1>Convite inválido</h1>
            <p className="lead">Este convite expirou ou já foi usado. Peça um novo link.</p>
            <Link className="btn primary" href="/" style={{ width: "100%" }}>
              Ir para o início
            </Link>
          </>
        ) : (
          <>
            <h1>Entrar em {invite.group.name}</h1>
            <p className="lead">Você foi convidado(a) para dividir as finanças deste grupo.</p>
            {user ? (
              <AcceptInvite code={code} />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <Link className="btn primary" href={`/cadastro?convite=${code}`}>
                  Criar conta e entrar
                </Link>
                <Link className="btn" href={`/login?convite=${code}`}>
                  Já tenho conta
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
