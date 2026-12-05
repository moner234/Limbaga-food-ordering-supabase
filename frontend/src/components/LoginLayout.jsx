export default function LoginLayout({ children }) {
  return (
    <div className="login-page">
      <section className="login-panel">
        <div className="badge"><b>H</b> Food ordering system</div>
        <h1>Limbaga&apos;s Hitoan</h1>
        <p>Order, bill, and report: all in one place, made for a busy kitchen.</p>
      </section>
      <main className="login-side">{children}</main>
    </div>
  );
}
