import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import SignInForm from "./SignInForm";

export default function SignInPage() {
  return (
    <main className="signin-page">
      <section className="signin-card">
        <Link className="brand" href="/"><BrandMark /> HamroCheckout</Link>
        <p className="dashboard-kicker">Seller workspace</p>
        <h1>Sign in</h1>
        <p className="dashboard-subtitle">Sign in to manage your store and orders.</p>
        <SignInForm />
        <p className="signin-footer">New to HamroCheckout? <Link href="/register">Create a seller account</Link></p>
      </section>
    </main>
  );
}
