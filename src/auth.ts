import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import bcrypt from "bcryptjs";
import { findMemberByEmail, matchAdminLogin, verifyMemberPassword } from "@/lib/members";
import { publisherCredential } from "@/lib/royalty-report-sheet";
import type { MemberRole } from "@/lib/royalty-types";

declare module "next-auth" {
  interface User {
    role?: MemberRole;
    org?: string;
  }
  interface Session {
    user: {
      email?: string | null;
      name?: string | null;
      role?: MemberRole;
      org?: string;
    };
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const login = String(credentials?.email ?? "").trim();
        const password = String(credentials?.password ?? "");
        if (!login || !password) return null;

        const admin = matchAdminLogin(login, password);
        if (admin.matchedEmail) {
          if (!admin.member) return null;
          return {
            id: admin.member.email,
            email: admin.member.email,
            name: admin.member.name,
            role: admin.member.role,
            org: admin.member.org,
          };
        }

        if (login.includes("@")) {
          const member = await findMemberByEmail(login.toLowerCase());
          if (member && (await verifyMemberPassword(member, password))) {
            return {
              id: member.email,
              email: member.email,
              name: member.name,
              role: member.role,
              org: member.org,
            };
          }
        }

        try {
          const publisher = await publisherCredential(login);
          if (!publisher) return null;
          if (publisher.active.trim().toUpperCase() === "N") return null;
          const matches = await bcrypt.compare(password, publisher.passwordHash);
          if (!matches) return null;
          return {
            id: publisher.loginId,
            email: publisher.loginId,
            name: publisher.name,
            role: "publisher" as MemberRole,
            org: publisher.publisherId,
          };
        } catch {
          return null;
        }
      },
    }),
  ],
  secret: process.env.AUTH_SECRET,
});
