import CheckoutComponent from "@/app/components/CheckoutComponent/CheckoutComponent";

// Allow Purchasing (Settings > Miscellaneous) is checked in middleware.ts:
// when it's off, /checkout gets a 307 to /cart before this page renders.
const page = () => {
  return (
    <div>
      <CheckoutComponent />
    </div>
  );
};

export default page;
