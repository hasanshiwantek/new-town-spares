"use client";

import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { transferCart } from "@/lib/api/transferCart";
import { loginUser } from "@/redux/slices/authSlice";
import { fetchCartList } from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { errorMessage } from "@/utils/message";
import Image from "next/image";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
interface SigninFormValues {
  email: string;
  password: string;
}

const Banner = () => {
  const auth = useAppSelector((state: RootState) => state?.auth);
  const isLoggedIn = Boolean(auth?.isAuthenticated);
  const router = useRouter();
  
  const dispatch = useAppDispatch();
  const { loginloading } = useAppSelector((state: RootState) => state?.auth);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SigninFormValues>();

  const onSubmit = async (data: SigninFormValues) => {
    try {
      const result = await dispatch(loginUser(data));
      if (loginUser.fulfilled.match(result)) {
         const token = result?.payload?.token
         const fetchCartListInner = async () => {
          // A failed cart transfer must not stop the rest of the flow.
          await transferCart({ token }).catch(() => {});
          reset();
          dispatch(fetchCartList());
        };
        fetchCartListInner()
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
  return (
    <div className="w-full flex justify-center items-centenr">
      <div
        className={`flex flex-col min-[801px]:flex-row w-full justify-between gap-6 min-[801px]:gap-0 ${isLoggedIn ? "" : "min-[801px]:h-[417px] min-[1640px]:h-[400px]"}`}
      >
        {/* Left Image Section */}
        <div
          className={`relative w-full aspect-[2/1] ${
            isLoggedIn
              ? "min-[801px]:aspect-[1133/400] min-[801px]:w-full"
              : "min-[801px]:aspect-auto min-[801px]:h-[417px] min-[1640px]:h-[400px] min-[801px]:w-[63.7%] min-[1025px]:w-[74.6%]"
          }`}
        >
          <Image
            src="/server-banner.webp"
            alt="Server Image"
            fill
            className="object-cover"
            priority
          />
        </div>

        {/* Right Sign In Section */}
        {!isLoggedIn && (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="w-full min-[801px]:w-[34.1%] min-[1025px]:w-[23.7%] h-auto py-[30px] min-[801px]:py-0 min-[801px]:h-[417px] min-[1640px]:h-[400px] bg-line flex flex-col justify-center px-[21px]"
          >
            <h2 className="text-[20px] font-normal leading-[24px] text-text-secondary mb-[11px] text-center">
              Sign in
            </h2>

            <label htmlFor="home-signin-email" className="text-[14px] font-light leading-[21px] text-text-secondary mb-[7px]">
              Email Address:
            </label>
            <input
              id="home-signin-email"
              type="email"
              className="bg-white border border-gray-300 rounded h-[42px] px-[14px] mb-[21px] focus:outline-none focus:ring-2 focus:ring-brand-primary"
              {...register("email", { required: "Email is required" })}
            />

            <label htmlFor="home-signin-password" className="text-[14px] font-light leading-[21px] text-text-secondary mb-[7px]">
              Password:
            </label>
            <input
              id="home-signin-password"
              type="password"
              className="bg-white border border-gray-300 rounded h-[42px] px-[14px] mb-[21px] focus:outline-none focus:ring-2 focus:ring-brand-primary"
              {...register("password", { required: "Password is required" })}
            />

            <div className="flex flex-col min-[551px]:flex-row-reverse min-[551px]:items-center min-[551px]:justify-between min-[801px]:flex-col gap-[21px] min-[801px]:gap-0">
              <button
                disabled={loginloading}
                type="submit"
                className="font-button bg-confirmation text-text-on-brand text-[14px] font-light h-[44px] rounded-[4px] min-[551px]:w-[230px] min-[801px]:w-full min-[801px]:mb-[21px] hover:bg-confirmation-hover-light transition"
              >
                {loginloading ? "Loading..." : "Sign in"}
              </button>

              <div className="flex flex-row gap-5 min-[801px]:flex-col min-[801px]:items-center min-[801px]:gap-0 min-[801px]:justify-center">
                <Link
                  href="/auth/forgot-password"
                  className="cursor-pointer text-[14px] leading-[21px] text-text-secondary underline pointer-coarse:flex pointer-coarse:min-h-[44px] pointer-coarse:items-center"
                >
                  Forgot your password?
                </Link>
                <Link
                  href="/auth/signup"
                  className="cursor-pointer text-[14px] leading-[21px] text-text-secondary underline pointer-coarse:flex pointer-coarse:min-h-[44px] pointer-coarse:items-center"
                >
                  Create Account
                </Link>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default Banner;
