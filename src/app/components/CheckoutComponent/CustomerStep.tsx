"use client";
import React, { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { UseFormRegister, FieldErrors } from "react-hook-form";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { RootState } from "@/redux/store";
import { customerLogout, logout } from "@/redux/slices/authSlice";
import { errorMessage } from "@/utils/message";
import LoginForm from "./LoginForm";
import { cn } from "@/lib/utils";
interface CustomerStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors;
  onContinue: () => void;
  isActive: boolean;
  isCompleted: boolean;
  onEdit?: () => void;
  emailValue?: string;
}

const CustomerStep: React.FC<CustomerStepProps> = ({
  register,
  errors,
  onContinue,
  isActive,
  isCompleted,
  onEdit,
  emailValue,
}) => {
  const auth = useAppSelector((state: RootState) => state?.auth);
  const [showLogin, setShowLogin] = useState(false);
  const dispatch = useAppDispatch();
  const isLoggedIn = Boolean(auth?.isAuthenticated);
  const handleSignOut = async () => {
    dispatch(customerLogout())
      .unwrap()
      .then(() => {
        dispatch(logout());
        window.location.href = "/auth/login";
      });
  };
  const handleClick = isLoggedIn ? handleSignOut : onEdit;
  const title = isLoggedIn ? "Sign Out" : "Edit";
  const classNames = cn(
    "text-text-secondary hover:text-confirmation shrink-0",
    isLoggedIn
      ? "text-[12px] h-12 w-[80px] border border-border-muted"
      : "text-[13px]",
  );
  useEffect(() => {
    if (auth?.isAuthenticated) {
      onContinue();
    }
  }, [auth?.isAuthenticated]);
  return (
    <>
      {isCompleted && !isActive ? (
        // Show completed state with email and edit button
        <div className="flex items-center justify-between  w-full">
          <span className="text-[13px] leading-[19.5px] text-text-secondary">
            {emailValue}
          </span>
          <div></div>
          <button type="button" onClick={handleClick} className={classNames}>
            {title}
          </button>
        </div>
      ) : isActive ? (
        // Show active form
        <div className="space-y-4">
          {!showLogin ? (
            <>
              <div className="flex flex-col">
                <label
                  htmlFor="email"
                  className="text-[13px] font-medium mb-2 text-text-secondary"
                >
                  Email Address
                </label>
                <div className="flex gap-6">
                  <Input
                    id="email"
                    autoComplete="email"
                    type="email"
                    className={`flex-1 h-[45px] !max-w-full !text-[13px] bg-white rounded-[4px] border-line ${
                      errors.email ? "border-red-500" : ""
                    }`}
                    {...register("email", {
                      required: "Email address is required",
                      pattern: {
                        value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                        message: "Invalid email address",
                      },
                    })}
                  />
                  <button
                    type="button"
                    onClick={onContinue}
                    className="font-button h-[45px] w-1/3 bg-brand-primary text-[13px] text-text-on-brand rounded-sm px-[6.5px]"
                  >
                    CONTINUE
                  </button>
                </div>
                {errors.email && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.email.message as string}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="newsletter"
                  {...register("newsletter")}
                  className="w-4 h-4 accent-confirmation"
                />
                <label
                  htmlFor="newsletter"
                  className="text-[13px] text-text-secondary"
                >
                  Subscribe to our newsletter.
                </label>
              </div>

              {!isLoggedIn && (
                <div className="text-[13px] text-text-secondary">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => setShowLogin(true)}
                    className="text-brand-primary  "
                  >
                    Sign in now
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="w-full">
              <LoginForm onCancel={() => setShowLogin(false)} />
            </div>
          )}

          {/* Apple Pay, Google Pay and Link: in the payment step's Stripe
              form, and the Link button at the top of checkout */}
        </div>
      ) : null}
    </>
  );
};

export default CustomerStep;
