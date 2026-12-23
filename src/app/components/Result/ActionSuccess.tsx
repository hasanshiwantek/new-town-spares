"use client";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { RootState } from "@/redux/store";
import { useRouter } from "next/navigation";

const ActionSuccess = () => {
  const router = useRouter();
  const auth = useAppSelector((state: RootState) => state?.auth);
  const handleShopping = () => {
    router.push("/");
  };
  return (
    
<main className="flex min-h-[300px] w-full flex-col">
  <div className="mx-auto flex w-full max-w-[1170px] flex-1 flex-col px-4 pt-8 lg:px-0">
    {/* Heading */}
    <h1 className="mt-1 text-[32px] text-center font-light leading-tight text-text-secondary">
      Your account has been created
    </h1>

    {/* Account Confirmation */}
    <div className="mt-8 ml-16 flex w-full flex-col items-start gap-7 text-text-primary">
      <p className="text-[16px] font-light leading-relaxed">
        Thank you for creating your account at New Town Spares Inc. Your
        account details have been emailed to
          <br />
        <span className="font-semibold">
          {auth?.user?.email}
        </span>
      </p>

      <button
        onClick={handleShopping}
        className="btn-primary rounded-md px-[45px]! h-[44px]! text-[18px] font-normal"
      >
        Continue Shopping
      </button>
    </div>
  </div>
</main>

  );
};

export default ActionSuccess;
