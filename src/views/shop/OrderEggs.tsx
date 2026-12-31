import { Phone } from "lucide-react";
import { HOLD_MINUTES } from "@shared/sales";
import { Loaded } from "@/components/form/States";
import { useLoad } from "@/lib/useLoad";
import { shopApi } from "@/services/api";
import { BAND, BigFooter, BigHeading, Eyebrow, FactRow, NumberedStep, Photo, PhotoCard, PillLink } from "./landing";
import OrderForm, { sells, type Offer } from "./OrderForm";
import Questions from "./Questions";

const ORDER_TITLE = { yes: "How many trays would you like?", sold_out: "Our eggs are sold out for now", no_price: "Call us to order your eggs" };

/** The customer's first page: who we are, how ordering works, and the order itself. The layout is the owner's design (docs/decisions.md). */
export default function OrderEggs() {
  const offer = useLoad<Offer>(shopApi, "/offer");
  const { pricePerCrate, payBy = [], business } = offer.data ?? {};
  const mpesa = payBy.includes("mpesa");
  return (
    <>
      <div className="bg-snow px-3 pb-12 sm:px-5 lg:pb-[72px]">
        <section aria-label="Welcome" className="relative mx-auto flex min-h-[calc(100svh-150px)] max-w-[1720px] items-end overflow-hidden rounded-[28px] bg-coal text-white [--focus:#fff] lg:h-[max(600px,min(849px,calc(100svh-116px)))] lg:min-h-0">
          <Photo first name="hen-barn" sizes="100vw" className="max-lg:object-[88%_50%]" />
          <div aria-hidden="true" className="absolute inset-0 bg-black/35" />
          <div className="relative w-full px-5 pb-8 sm:px-10 lg:px-[53px] lg:pb-[min(147px,14svh)]">
            <h1 className="max-w-[11em] text-balance font-display text-[clamp(38px,11vw,64px)] font-medium leading-[1.1] tracking-[-.025em] lg:leading-[77px]">Farm eggs by the tray, from Chematich</h1>
            <p className="mt-4 max-w-[660px] text-[17px] leading-[27px] text-white/90">{pricePerCrate ? `Today a full tray is KES ${pricePerCrate.toLocaleString("en-KE")}. ` : ""}Order on your phone and we keep your eggs at the farm, near Kitale. You pay when you collect them.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
              <PillLink href="#order" look="white">Order eggs</PillLink>
              {business?.phone && <PillLink href={`tel:${business.phone}`} look="clear" icon={<Phone size={17} />}>Call the farm</PillLink>}
            </div>
          </div>
        </section>
      </div>

      <section aria-labelledby="why" className="bg-white py-16 lg:pb-20 lg:pt-[86px]">
        <div className={BAND}>
          <div className="mx-auto grid max-w-[700px] justify-items-center text-center">
            <Eyebrow>Why buy from us</Eyebrow>
            <BigHeading id="why" className="mt-5 max-w-[12em]">Straight from the farm, with no surprises</BigHeading>
            <p className="mt-5 text-[17px] leading-[27px] text-coal/70">You buy from the people who keep the hens. You see the price first, and your eggs are waiting when you arrive.</p>
          </div>
          <ul className="mt-11 grid gap-6 md:max-lg:mx-auto md:max-lg:max-w-[560px] lg:mt-[92px] lg:grid-cols-3 lg:gap-[33px]">
            <PhotoCard photo="tray" title="A clear price">See today&apos;s price for a tray before you order. Your total is worked out as you choose how many trays you want.</PhotoCard>
            <PhotoCard raised photo="gathering" title="From our own hens">Our eggs come from our own farm in Chematich, near Kitale. You collect them where they were laid.</PhotoCard>
            <PhotoCard photo="basket" title="Kept for you">Order first and we set your eggs aside, so you don&apos;t travel to the farm and find them sold out.</PhotoCard>
          </ul>
        </div>
      </section>

      <section id="how" aria-labelledby="how-title" className="grid bg-coal-panel text-white [--focus:#fff] lg:min-h-[900px] lg:grid-cols-2">
        <div className="relative min-h-[380px]"><Photo name="hens-shed" sizes="(min-width: 1024px) 50vw, 100vw" /></div>
        <div className="grid max-w-[720px] content-center px-5 py-16 sm:px-8 lg:px-[79px]">
          <Eyebrow light>How it works</Eyebrow>
          <BigHeading id="how-title" className="mt-6">Order today. Collect at the farm.</BigHeading>
          <p className="mt-5 max-w-[540px] text-[16px] leading-[25px] text-white/65">Ordering takes a minute on your phone. We set your eggs aside, and you come for them by the end of the next day.</p>
          <ol className="mt-12 grid gap-7 lg:mt-[68px]">
            <NumberedStep n={1} title="Order your trays">Say how many you want and sign in with your phone number.</NumberedStep>
            <NumberedStep n={2} title="We keep them for you">Your eggs wait at the farm until the end of the next day.</NumberedStep>
            <NumberedStep n={3} title="Collect and pay">Pay in cash or by M-Pesa when you pick them up.</NumberedStep>
          </ol>
        </div>
      </section>

      <section id="know" aria-labelledby="know-title" className="bg-coal py-16 text-white lg:pb-[81px] lg:pt-[85px]">
        <div className={BAND}>
          <Eyebrow light>Good to know</Eyebrow>
          <BigHeading id="know-title" className="mt-6 max-w-[12em]">Before you order your first tray</BigHeading>
          <div className="relative mt-10 lg:mt-[43px]">
            <div className="relative mb-4 h-[320px] lg:absolute lg:inset-y-0 lg:left-[35.2%] lg:mb-0 lg:h-auto lg:w-[27.5%]"><Photo name="eggs" sizes="(min-width: 1024px) 369px, 100vw" /></div>
            <ul>
              <FactRow first n={1} about="The tray" title="30 eggs in every tray">We sell full trays, so you always know how many eggs you are getting.</FactRow>
              <FactRow n={2} about="Your order" title="Kept until the next day">Eggs you will pay for at the farm wait until the end of the next day. Then they go back on sale.</FactRow>
              <FactRow n={3} about="Paying" title="Cash or M-Pesa">Pay when you collect.{mpesa && ` You can also pay by M-Pesa when you order, within ${HOLD_MINUTES} minutes.`} We hand over the eggs once they are paid for.</FactRow>
              <FactRow n={4} about="Collecting" title="At the farm">{business?.location ? `Come to ${business.location}.` : "Come to our farm in Chematich, near Kitale."} Call us if you need directions.</FactRow>
            </ul>
          </div>
        </div>
      </section>

      <Questions mpesa={mpesa} minutes={HOLD_MINUTES} />

      <section id="order" aria-labelledby="order-title" className="relative flex items-center justify-center overflow-hidden px-4 py-16 lg:min-h-[834px]">
        <Photo name="field" sizes="100vw" />
        <div className="relative w-full max-w-[755px] rounded-3xl bg-white px-5 py-12 text-center sm:px-10 lg:min-h-[566px] lg:pb-16 lg:pt-[84px]">
          <span aria-hidden="true" className="absolute -left-[77px] -top-[57px] hidden size-[210px] overflow-hidden rounded-3xl border-4 border-white lg:block"><Photo name="basket-close" sizes="210px" /></span>
          <span aria-hidden="true" className="absolute -right-11 bottom-2.5 hidden size-[154px] overflow-hidden rounded-3xl border-4 border-white lg:block"><Photo name="trays" sizes="154px" /></span>
          <div className="mx-auto grid max-w-[430px] gap-5">
            <Eyebrow>Order eggs</Eyebrow>
            <BigHeading id="order-title" className="mb-3">{ORDER_TITLE[offer.data ? sells(offer.data) : "yes"]}</BigHeading>
            <Loaded state={offer}>{(data) => <OrderForm offer={data} />}</Loaded>
          </div>
        </div>
      </section>

      <BigFooter business={business} />
    </>
  );
}
