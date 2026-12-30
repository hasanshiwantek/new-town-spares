"use client";

import { StatusMessage } from "@/components/common/statusMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { transferCart } from "@/lib/api/transferCart";
import { loginUser } from "@/redux/slices/authSlice";
import { fetchCartList } from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { errorMessage } from "@/utils/message";
import { Eye, EyeOff, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
interface SigninFormValues {
  email: string;
  password: string;
}

// The page to go back to after signing in. Only a path on this store: the link
// must not be able to send a customer to another site.
const localPathOf = (path: string | null) => {
  if (!path?.startsWith("/")) return null;
  try {
    const base = window.location.origin;
    const url = new URL(path, base);
    return url.origin === base ? url.pathname + url.search : null;
  } catch {
    return null;
  }
};

const SigninPage = () => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SigninFormValues>();
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const action = searchParams.get("action");
  const quoteToken = searchParams.get("quoteToken");
  const redirect = localPathOf(searchParams.get("redirect"));
  const shouldLoadQuote = action === "loadSavedQuote" && !!quoteToken;
  const togglePassword = () => setShowPassword((prev) => !prev);
  const { loginloading } = useAppSelector((state: RootState) => state?.auth);

  const onSubmit = async (data: SigninFormValues) => {
    try {
      const result = await dispatch(loginUser(data));
      if (loginUser.fulfilled.match(result)) {
        const token = result?.payload?.token;
        const fetchCartListInner = async () => {
          // A failed cart transfer must not stop the rest of the flow.
          await transferCart({ token }).catch(() => {});

          reset();
          if (shouldLoadQuote || quoteToken) {
            window.location.href = `/cart?action=loadSavedQuote&quoteToken=${encodeURIComponent(quoteToken)}`;
          } else if (redirect) {
            dispatch(fetchCartList());
            router.push(redirect);
          } else {
            await dispatch(fetchCartList())
              .unwrap()
              .then((res) => {
                if (res?.data?.length > 0) {
                  router.push("/cart");
                } else {
                  router.push("/my-account/orders");
                }
              })
              .catch(() => router.push("/my-account/orders"));
          }
        };
        fetchCartListInner();
      } else {
        const errorMsg =
          typeof result?.payload === "string"
            ? result.payload
            : "Login failed. Please try again.";
        errorMessage(errorMsg);
        console.error("❌ Login rejected with message:", errorMsg);
      }
    } catch (err: unknown) {
      console.error("🚨 Unexpected error during onSubmit:", err);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(fetchCartList());
    }, 1000);

    return () => clearTimeout(timer); // cleanup
  }, []);

  return (
    <section className="w-full mt-[9px] mb-20">
      {/* Breadcrumb (live hides it below 551px) */}
      <div className="hidden min-[551px]:block mb-0 text-sm">
        <Link
          href="/"
          className="hover:text-brand-orange transition-colors text-text-secondary text-[13px] underline"
        >
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-text-secondary text-[13px]">Login</span>
      </div>

      <div className="max-w-[800px] mx-auto">
        {/* Main Title */}
        <h1 className="text-[28px] leading-[34px] text-text-secondary text-center mt-[26.25px] mb-[26.25px]">
          Sign in
        </h1>
        {shouldLoadQuote && (
          <StatusMessage
            message="To purchase items in the cart, you'll need to sign in to your account prior to proceeding."
            variant="error"
          />
        )}
        {/* Two Cards */}
        <div className="flex flex-col min-[801px]:flex-row gap-[22px] min-[801px]:max-h-[333px] mb-5">
          {/* Left Card - New Customer */}
          <div className="w-full min-[801px]:w-[254px] shadow-[0_0_1px_0_rgba(0,0,0,0.5)] p-[21px] flex flex-col order-2 min-[801px]:order-1">
            <h2 className="text-[20px] text-text-secondary mb-[11px]">
              New Customer?
            </h2>
            <p className="text-text-secondary text-[14px]">
              Create an account with us and you&apos;ll be able to:
            </p>
            <ul className="list-disc pl-[16px] py-[21px] text-text-secondary text-[14px] leading-[21px] flex-1">
              <li className="pl-[12px]">Check out faster</li>
              <li className="pl-[12px]">Save multiple shipping addresses</li>
              <li className="pl-[12px]">Access your order history</li>
              <li className="pl-[12px]">Track new orders</li>
              <li className="pl-[12px]">Save items to your lists</li>
            </ul>
            <Button
              asChild
              className="font-button w-[174px] bg-confirmation hover:bg-brand-orange-dark text-text-on-brand font-light h-[40px] rounded-[4px] text-[14px]"
            >
              <Link href="/auth/signup">Create Account</Link>
            </Button>
          </div>

          {/* Right Card - Sign in */}
          <div className="bg-line w-full min-[801px]:w-[524px] p-[21px] order-1 min-[801px]:order-2">
            <h2 className="text-[20px] text-text-secondary text-center mb-[11px]">
              Sign in
            </h2>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-[28px]">
              <div>
                <Label
                  htmlFor="email"
                  className="text-text-secondary text-[14px] font-light block my-0! mb-[7px]!"
                >
                  Email Address:
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder=""
                  className="w-full h-[42px] max-w-full! text-[14px]! bg-white border border-line rounded-[4px] px-[14px] focus:ring-2 focus:ring-confirmation focus:border-confirmation"
                  {...register("email", { required: "Email is required" })}
                />
                {errors.email && (
                  <p className="text-[14px] text-red-500 mt-1">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="relative">
                <Label
                  htmlFor="password"
                  className="text-text-secondary text-[14px] font-light block my-0! mb-[7px]!"
                >
                  Password:
                </Label>
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder=""
                  className="w-full h-[42px] max-w-full! text-[14px]! bg-white border border-line rounded-[4px] px-[14px] pr-12 focus:ring-2 focus:ring-confirmation focus:border-confirmation"
                  {...register("password", {
                    required: "Password is required",
                  })}
                />
                <button
                  type="button"
                  onClick={togglePassword}
                  className="absolute tap-area right-3 top-[40px] text-text-secondary hover:text-text-secondary"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
                {errors.password && (
                  <span className="text-[14px] text-red-500 mt-1.6 flex items-center gap-2">
                    <X size={14} />
                    <p>{errors.password.message}</p>
                  </span>
                )}
              </div>

              <div className="flex flex-col xs:flex-row xs:items-start items-center justify-between gap-3">
                <Link
                  href="/auth/forgot-password"
                  className="text-text-secondary text-[14px] underline hover:text-confirmation"
                >
                  Forgot your password?
                </Link>
                {loginloading ? (
                  <div className="w-8 h-8 border-4 border-t-transparent border-confirmation rounded-full animate-spin" />
                ) : (
                  <Button
                    type="submit"
                    className="font-button w-full xs:w-[186px] min-[551px]:w-[114px] bg-confirmation hover:bg-brand-orange-dark text-text-on-brand font-light h-[40px] rounded-[4px] text-[14px]"
                  >
                    Sign in
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};

export default SigninPage;
