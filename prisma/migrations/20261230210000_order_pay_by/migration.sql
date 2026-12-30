-- How an online order will be paid: M-Pesa to the Till, or cash when it is collected. Earlier orders were all M-Pesa.
ALTER TABLE "sales" ADD COLUMN "pay_by" "PaymentMethod" NOT NULL DEFAULT 'mpesa';
