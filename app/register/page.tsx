import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import RegisterForm from "./RegisterForm";

export default function RegisterPage() {
  return (
    <main className="signin-page">
      <section className="signin-card register-card">
        <Link className="brand" href="/"><BrandMark /> HamroCheckout</Link>
        <p className="dashboard-kicker">Seller workspace</p>
        <h1>Create your store</h1>
        <p className="dashboard-subtitle">Register once to get your checkout link and order dashboard.</p>
        <RegisterForm />
        <p className="signin-footer">Already registered? <Link href="/sign-in">Sign in</Link></p>
      </section>
    </main>
  );
}
