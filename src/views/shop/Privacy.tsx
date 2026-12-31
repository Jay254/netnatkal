import { COMPANY } from "@shared/brand";
import { Heading, ShopCard, Title } from "./ui";

/** Plain-language notice. The owner should have it checked against Kenya's Data Protection Act before going live. */
export default function Privacy() {
  return (
    <ShopCard className="leading-relaxed">
      <Title>Privacy notice</Title>
      <p>{COMPANY} sells eggs from a farm in Chematich, near Kitale. This is what we keep about you when you make an account, and why.</p>
      <Heading>What we keep</Heading>
      <ul className="grid list-disc gap-2 pl-5">
        <li>Your name and phone number, so we know whose account it is and can reach you.</li>
        <li>Your PIN, scrambled so that nobody can read it, not even us.</li>
        <li>What you order, what you pay and the M-Pesa code you give us, so we can keep your eggs for you and keep our books.</li>
        <li>When you sign in and change your details, and the internet address used, to keep accounts safe.</li>
      </ul>
      <Heading>What we don&apos;t do</Heading>
      <p>We don&apos;t sell your details or use them for other companies&apos; adverts. We will never ask for your M-Pesa PIN.</p>
      <Heading>Your choices</Heading>
      <p>You can change your name and PIN in your account. You can ask us for a copy of what we keep, ask us to correct it, or ask us to delete your account. Call the farm to ask. You can also complain to the Office of the Data Protection Commissioner of Kenya.</p>
    </ShopCard>
  );
}
