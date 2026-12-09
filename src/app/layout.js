import "./globals.css";
import { Nunito } from "next/font/google";
import AppShell from "@/components/AppShell";
import ClickSpark from "@/components/ClickSpark";
import { getCurrentUser } from "@/lib/session";
import { getUserState } from "@/lib/user-state-store";

const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito" });

export const metadata = {
  title: "Manual Digital - Robô NAO",
  description:
    "Manual interativo e gamificado do robô humanoide NAO. Acesse capítulos, módulos, guias e informações sobre robótica educacional.",
};

export default async function RootLayout({ children }) {
  const user = await getCurrentUser();
  const userState = user ? await getUserState(user.id) : null;

  return (
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className={`${nunito.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-nao-bg text-nao-body">
        <ClickSpark sparkColor="#f97316" sparkCount={15} />
        <AppShell
          key={user?.id ?? "guest"}
          viewerId={user?.id ?? null}
          viewerName={user?.name}
          isAdmin={user?.role === "admin"}
          initialProgress={userState?.progressByModule ?? null}
          initialAvatarRaw={userState?.avatarRaw ?? null}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
