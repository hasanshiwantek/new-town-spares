"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ENV_CONFIG } from "@/config/envConfig";
import {
  countriesWithoutPostalCode,
  countriesWithoutState,
} from "@/const/country-level";
import { REGEX } from "@/const/regex";
import { useAlert } from "@/hooks/useAlert";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { transferCart } from "@/lib/api/transferCart";
import { fieldErrorId, fieldErrorProps } from "@/lib/fieldError";
import { registerUser } from "@/redux/slices/authSlice";
import { fetchCartList } from "@/redux/slices/cartsSlice";
import { addCustomerAddress } from "@/redux/slices/myaccountSlice";
import { RootState } from "@/redux/store";
import { errorMessage, successMessage } from "@/utils/message";
import { Country, State } from "country-state-city";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import ReCAPTCHA from "react-google-recaptcha";
import { useForm } from "react-hook-form";
import { getDetectedCountry } from "@/lib/detectCountry";
interface SignupFormValues {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  password: string;
  password_confirmation: string;
  companyName: string;
  addressLine1: string;
  addressLine2?: string;
  suburb: string;
  country: string;
  state: string;
  zip: string;
  useRole: 2;
}

function FieldLabel({
  htmlFor,
  children,
  required,
}: {
  htmlFor: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 mb-[7px]">
      <Label
        htmlFor={htmlFor}
        className="text-[14px] text-text-secondary font-light leading-none"
      >
        {children}
      </Label>
      {required && (
        <span className="text-[10px] text-text-secondary uppercase shrink-0">
          REQUIRED
        </span>
      )}
    </div>
  );
}
const inputClass =
  "w-full h-[42px] !max-w-full !text-[14px] bg-white border border-line rounded-[4px] px-[14px] text-text-secondary focus:ring-2 focus:ring-confirmation focus:border-confirmation";
const rowClass =
  "grid grid-cols-1 min-[551px]:grid-cols-2 gap-7 min-[551px]:gap-5";

const SignupPage = () => {
  const countryList = Country.getAllCountries().map((c) => ({
    name: c.name,
    code: c.isoCode,
  }));
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<SignupFormValues>({
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const password = watch("password");
  const watchedCountry = watch("country");
  const watchedState = watch("state");
  const dispatch = useAppDispatch();
  const { registerLoading } = useAppSelector((state: RootState) => state?.auth);
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const { showAlert, Alert } = useAlert();
  const stateList = useMemo(() => {
    if (!watchedCountry || countriesWithoutState.includes(watchedCountry))
      return [];
    return State.getStatesOfCountry(watchedCountry).map((s) => ({
      name: s.name,
      code: s.isoCode,
    }));
  }, [watchedCountry]);
  const hasPostalCode = !countriesWithoutPostalCode.includes(watchedCountry);
  const onSubmit = async (data: SignupFormValues) => {
    if (!captchaToken) {
      showAlert({
        title: "Captcha Required",
        message: "Please verify the captcha.",
      });
      return;
    }
    try {
      const payload = {
        userRole: 2,
        ...data,
      };
      const result = await dispatch(registerUser(payload));
      if (registerUser.fulfilled.match(result)) {
        const token = result.payload.token;
        // A failed cart transfer must not stop the rest of the flow.
        await transferCart({ token }).catch(() => {});
        const {
          email,
          userRole,
          password,
          password_confirmation,
          suburb,
          ...body
        } = payload;

        const addressPayload = {
          ...body,
          city: suburb,
        };
        dispatch(
          addCustomerAddress({
            id: result?.payload?.user?.id,
            data: addressPayload,
          }),
        );

        await dispatch(fetchCartList());

        reset();
        successMessage("Account created successfully!");
        router.push("/action");
      } else {
        const errorMsg =
          (result.payload as string) ||
          "Registration failed. Please try again.";
        errorMessage(errorMsg);
      }
    } catch {
      errorMessage("Registration failed. Please try again.");
    }
  };

  useEffect(() => {
    const detectCountry = async () => {
      try {
        const data = await getDetectedCountry();

        if (data.country_code) {
          setValue("country", data.country_code);
          // setValue("state", data.state);
        }
      } catch {
        setValue("country", "US");
      }
    };

    detectCountry();
  }, [setValue]);

  return (
    <section className="w-full mt-[9px] mb-20">
      {/* Breadcrumb (live hides it below 551px) */}
      <div className="hidden min-[551px]:block mb-0 text-sm">
        <Link href="/" className="text-text-secondary text-[13px] underline">
          Home
        </Link>
        <span className="mx-2">/</span>
        <span className="text-text-secondary text-[13px]">Create Account</span>
      </div>
      <div className="max-w-full mx-auto w-full">
        <h1 className="text-[28px] leading-[34px] tracking-[0.25px] text-text-secondary mt-[26.25px] mb-[26.25px]">
          New Account
        </h1>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-7">
          {/* Row 1: Email | Password */}
          <div className={rowClass}>
            <div>
              <FieldLabel htmlFor="email" required>
                Email Address
              </FieldLabel>
              <Input
                id="email"
                {...fieldErrorProps("email", errors.email)}
                type="email"
                className={inputClass}
                {...register("email", { required: true })}
              />
              {errors.email && (
                <p
                  id={fieldErrorId("email")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
            <div className="relative">
              <FieldLabel htmlFor="password" required>
                Password
              </FieldLabel>
              <Input
                id="password"
                {...fieldErrorProps("password", errors.password)}
                type={showPassword ? "text" : "password"}
                className={`${inputClass} pr-10`}
                {...register("password", {
                  required: "Password is required",
                  minLength: {
                    value: 7,
                    message: "Passwords must be at least 7 characters",
                  },
                  validate: (value) => {
                    const hasLetter = REGEX.HAS_LETTER.test(value);
                    const hasNumber = REGEX.HAS_NUMBER.test(value);

                    if (!hasLetter || !hasNumber) {
                      return "Passwords must be at least 7 characters and contain both alphabetic and numeric characters.";
                    }

                    return true;
                  },
                })}
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute tap-area right-3 top-[45px] text-gray-500 hover:text-gray-700"
                aria-label="Toggle password"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
              {errors.password && (
                <p
                  id={fieldErrorId("password")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  {errors.password.message || "Required"}
                </p>
              )}
            </div>
          </div>

          {/* Row 2: Confirm Password | First Name */}
          <div className={rowClass}>
            <div className="relative">
              <FieldLabel htmlFor="confirmPassword" required>
                Confirm Password
              </FieldLabel>
              <Input
                id="confirmPassword"
                {...fieldErrorProps(
                  "confirmPassword",
                  errors.password_confirmation,
                )}
                type={showConfirmPassword ? "text" : "password"}
                className={`${inputClass} pr-10`}
                {...register("password_confirmation", {
                  required: true,
                  validate: (v) => v === password || "Passwords do not match",
                })}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((p) => !p)}
                className="absolute tap-area right-3 top-[45px] text-gray-500 hover:text-gray-700"
                aria-label="Toggle password"
              >
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
              {errors.password_confirmation && (
                <p
                  id={fieldErrorId("confirmPassword")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  {errors.password_confirmation.message || "Required"}
                </p>
              )}
            </div>
            <div>
              <FieldLabel htmlFor="firstName" required>
                First Name
              </FieldLabel>
              <Input
                id="firstName"
                {...fieldErrorProps("firstName", errors.firstName)}
                className={inputClass}
                {...register("firstName", { required: true })}
              />
              {errors.firstName && (
                <p
                  id={fieldErrorId("firstName")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
          </div>

          {/* Row 3: Last Name | Company Name */}
          <div className={rowClass}>
            <div>
              <FieldLabel htmlFor="lastName" required>
                Last Name
              </FieldLabel>
              <Input
                id="lastName"
                {...fieldErrorProps("lastName", errors.lastName)}
                className={inputClass}
                {...register("lastName", { required: true })}
              />
              {errors.lastName && (
                <p
                  id={fieldErrorId("lastName")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
            <div>
              <FieldLabel htmlFor="company">Company Name</FieldLabel>
              <Input
                id="company"
                className={inputClass}
                {...register("companyName")}
              />
            </div>
          </div>

          {/* Row 4: Phone Number | Address Line 1 */}
          <div className={rowClass}>
            <div>
              <FieldLabel htmlFor="phone">Phone Number</FieldLabel>
              <Input
                id="phone"
                type="tel"
                className={inputClass}
                {...register("phoneNumber")}
              />
            </div>
            <div>
              <FieldLabel htmlFor="address1" required>
                Address Line 1
              </FieldLabel>
              <Input
                id="address1"
                {...fieldErrorProps("address1", errors.addressLine1)}
                className={inputClass}
                {...register("addressLine1", { required: true })}
              />
              {errors.addressLine1 && (
                <p
                  id={fieldErrorId("address1")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
          </div>

          {/* Row 5: Address Line 2 | Suburb/City */}
          <div className={rowClass}>
            <div>
              <FieldLabel htmlFor="address2">Address Line 2</FieldLabel>
              <Input
                id="address2"
                className={inputClass}
                {...register("addressLine2")}
              />
            </div>
            <div>
              <FieldLabel htmlFor="city" required>
                Suburb/City
              </FieldLabel>
              <Input
                id="city"
                {...fieldErrorProps("city", errors.suburb)}
                className={inputClass}
                {...register("suburb", { required: true })}
              />
              {errors.suburb && (
                <p
                  id={fieldErrorId("city")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
          </div>

          {/* Row 6: Country | State */}
          <div className={rowClass}>
            <div>
              <FieldLabel htmlFor="country" required>
                Country
              </FieldLabel>
              <select
                id="country"
                {...fieldErrorProps("country", errors.country)}
                className={`${inputClass} cursor-pointer`}
                {...register("country", {
                  required: true,
                  onChange: (e) => {
                    const country = e.target.value;
                    // The old state belongs to the previous country
                    // (e.g. "CA" must not carry over to United Kingdom)
                    setValue("state", "");

                    if (countriesWithoutPostalCode.includes(country)) {
                      clearErrors("zip");
                    }
                  },
                })}
              >
                <option value="">Choose a Country</option>
                {countryList.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.country && (
                <p
                  id={fieldErrorId("country")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
            <div>
              <FieldLabel htmlFor="state" required={stateList.length > 0}>
                State/Province
              </FieldLabel>
              {/* State is required only when the country has states to pick;
                  otherwise (e.g. United Kingdom) it's an optional text field */}
              {stateList.length > 0 ? (
                <select
                  key="state-select"
                  id="state"
                  {...fieldErrorProps("state", errors.state)}
                  className={`${inputClass} cursor-pointer`}
                  {...register("state", { required: true })}
                >
                  <option value="">Choose a State</option>
                  {stateList.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  key="state-input"
                  id="state"
                  {...fieldErrorProps("state", errors.state)}
                  className={inputClass}
                  {...register("state", { required: false })}
                />
              )}
              {errors.state && (
                <p
                  id={fieldErrorId("state")}
                  className="text-[10px] text-red-500 mt-0.5"
                >
                  Required
                </p>
              )}
            </div>
          </div>

          {/* Row 7: Zip (single field row) */}
          <div className="w-full min-[551px]:w-[49.3%]">
            <FieldLabel htmlFor="zip" required={hasPostalCode}>
              Zip/Postcode
            </FieldLabel>

            <Input
              id="zip"
              {...fieldErrorProps("zip", errors.zip)}
              className={inputClass}
              {...register("zip", {
                validate: (value) => {
                  if (hasPostalCode && !value) {
                    return "Zip/Postcode is required";
                  }

                  return true;
                },
              })}
            />

            {errors.zip && (
              <p
                id={fieldErrorId("zip")}
                className="text-[10px] text-red-500 mt-0.5"
              >
                {errors.zip.message}
              </p>
            )}
          </div>
          <div className="mt-6">
            <ReCAPTCHA
              sitekey={ENV_CONFIG.sitekey}
              onChange={(token: any) => {
                setCaptchaToken(token);
              }}
            />
          </div>

          {/* Submit */}
          <div className="flex flex-col min-[551px]:flex-row justify-between items-center pt-4 gap-4">
            <p className="text-[14px] text-gray-600 mb-0">
              {/* Already have an account?{" "}
              <Link href="/auth/login" className="text-brand-primary hover:underline">
                Sign in
              </Link> */}
            </p>
            {registerLoading ? (
              <div className="flex justify-center min-[551px]:justify-end w-full min-[551px]:w-[174px]">
                <div className="w-8 h-8 border-4 border-t-transparent border-confirmation rounded-full animate-spin" />
              </div>
            ) : (
              <Button
                type="submit"
                className="font-button w-full min-[551px]:w-[174px] bg-confirmation hover:bg-brand-orange-dark text-text-on-brand font-light h-[40px] rounded-[4px] text-[14px]"
              >
                Create Account
              </Button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
};

export default SignupPage;
