import { COMPANY } from "@shared/brand";

/** Plain-language notice. The owner should have it checked against Kenya's Data Protection Act before going live. */
export default function Privacy() {
  return (
    <section className="sh-card sh-text">
      <h1>Privacy notice</h1>
      <p>{COMPANY} sells eggs from a farm in Chematich, near Kitale. This is what we keep about you when you make an account, and why.</p>
      <h2>What we keep</h2>
      <ul>
        <li>Your name and phone number, so we know whose account it is and can reach you.</li>
        <li>Your PIN, scrambled so that nobody can read it, not even us.</li>
        <li>What you order, what you pay and the M-Pesa code you give us, so we can keep your eggs for you and keep our books.</li>
        <li>When you sign in and change your details, and the internet address used, to keep accounts safe.</li>
      </ul>
      <h2>What we don&apos;t do</h2>
      <p>We don&apos;t sell your details or use them for other companies&apos; adverts. We will never ask for your M-Pesa PIN.</p>
      <h2>Your choices</h2>
      <p>You can change your name and PIN in your account. You can ask us for a copy of what we keep, ask us to correct it, or ask us to delete your account. Call the farm to ask. You can also complain to the Office of the Data Protection Commissioner of Kenya.</p>
    </section>
  );
}
