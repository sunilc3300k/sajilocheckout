import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import BrandMark from "@/components/BrandMark";
import ChangePasswordForm from "./ChangePasswordForm";

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  return (
    <main className="signin-page">
      <section className="signin-card">
        <Link className="brand" href="/"><BrandMark /> HamroCheckout</Link>
        <p className="dashboard-kicker">Account security</p>
        <h1>Update password</h1>
        <p className="dashboard-subtitle">Use a unique password with at least 8 characters.</p>
        <ChangePasswordForm />
        <p className="signin-footer"><Link href="/dashboard">Back to dashboard</Link></p>
      </section>
    </main>
  );
}
