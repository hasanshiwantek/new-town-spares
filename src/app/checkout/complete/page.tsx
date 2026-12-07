import { Suspense } from "react";
import CheckoutComplete from "@/app/components/CheckoutComponent/CheckoutComplete";

// Stripe's return_url for Checkout Sessions: /checkout/complete?session_id=cs_...
const page = () => (
  <Suspense fallback={null}>
    <CheckoutComplete />
  </Suspense>
);

export default page;
