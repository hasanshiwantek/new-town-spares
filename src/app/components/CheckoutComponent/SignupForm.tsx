"use client";

import { Input } from "@/components/ui/input";
import { REGEX } from "@/const/regex";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import { transferCart } from "@/lib/api/transferCart";
import { registerUser } from "@/redux/slices/authSlice";
import { getFromStorage } from "@/utils/storage";
import { useState } from "react";

interface SignupFormProps {
  onCancel?: () => void;
}

const SignupForm = ({ onCancel }: SignupFormProps) => {
  const dispatch = useAppDispatch();
  const [errors, setErrors] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
  });
  const [state, setState] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
  });

  const onSubmit = async () => {
    const newErrors = {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
    };

    if (!state.firstName) {
      newErrors.firstName = "First name is required";
    }

    if (!state.lastName) {
      newErrors.lastName = "Last name is required";
    }

    if (!state.email) {
      newErrors.email = "Email is required";
    }

    if (!state.password) {
      newErrors.password = "You must enter a password.";
    } else if (state.password.length < 7) {
      newErrors.password = "Password must be at least 7 characters.";
    } else if (!REGEX.HAS_LETTER_AND_NUMBER.test(state.password)) {
      newErrors.password =
        "Password must contain both alphabetic and numeric characters.";
    }

    setErrors(newErrors);

    if (
      newErrors.firstName ||
      newErrors.lastName ||
      newErrors.email ||
      newErrors.password
    ) {
      return;
    }

    try {
      const payload = {
        userRole: 2,
        ...state,
      };

      const result = await dispatch(registerUser(payload));

      if (registerUser.fulfilled.match(result)) {
        const token = result?.payload?.token;
        const fetchCartListInner = async () => {
          // A failed cart transfer must not stop the rest of the flow.
          await transferCart({ token }).catch(() => {});
          window.location.reload();
        };
        fetchCartListInner();
        setState({
          firstName: "",
          lastName: "",
          email: "",
          password: "",
        });
      } else {
        const errorMessage =
          result.payload || "Registration failed. Please try again.";
      }
    } catch (err) {}
  };
  return (
    <div className="w-[600px]">
      <div className="w-full space-y-5">
        {/* First + Last Name Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="w-full">
            <label htmlFor="signup-first-name" className="block text-[14px] text-text-primary mb-2">
              First Name
            </label>

            <Input
              id="signup-first-name"
              autoComplete="given-name"
              className="w-full h-15 max-w-full py-[15px]"
              placeholder="First Name"
              required
              value={state.firstName}
              onChange={(e) =>
                setState({ ...state, firstName: e.target.value })
              }
            />
            {errors.firstName && (
              <p className="text-red-500 text-sm mt-1">{errors.firstName}</p>
            )}
          </div>

          <div className="w-full">
            <label htmlFor="signup-last-name" className="block text-[14px] text-text-primary mb-2">
              Last Name
            </label>

            <Input
              id="signup-last-name"
              autoComplete="family-name"
              className="w-full h-15 max-w-full py-[15px]"
              placeholder="Last Name"
              required
              value={state.lastName}
              onChange={(e) => setState({ ...state, lastName: e.target.value })}
            />
            {errors.lastName && (
              <p className="text-red-500 text-sm mt-1">{errors.lastName}</p>
            )}
          </div>
        </div>

        {/* Email Full Width */}
        <div className="w-full block">
          <label htmlFor="signup-email" className="block text-[14px] text-text-primary mb-2">
            Email Address
          </label>

          <Input
            id="signup-email"
            autoComplete="email"
            type="email"
            className="w-full h-15 max-w-full py-[15px] !foucs:outline-none"
            placeholder="Email Address"
            required
            value={state.email}
            onChange={(e) => setState({ ...state, email: e.target.value })}
          />
          {errors.email && (
            <p className="text-red-500 text-sm mt-1">{errors.email}</p>
          )}
        </div>

        {/* Password Full Width */}
        <div className="!w-full block">
          <label htmlFor="signup-password" className="block text-[14px] text-text-primary mb-2">
            Password
          </label>

          <Input
            id="signup-password"
            autoComplete="new-password"
            type="password"
            className="w-full h-15 max-w-full py-[15px] mb-3 rounded-none"
            placeholder="Password"
            required
            value={state.password}
            onChange={(e) => setState({ ...state, password: e.target.value })}
          />
          {errors.password && (
            <p className="text-red-500 text-sm mt-1">{errors.password}</p>
          )}
        </div>

        {/* Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
          <button
            type="button"
            onClick={onSubmit}
            className="btn-primary w-full !h-16 !rounded-none sm:w-auto !mt-[9px] !mb-[15px] sm:!mb-0 sm:!mt-0"
          >
            CREATE ACCOUNT
          </button>

          <button
            type="button"
            onClick={() => onCancel?.()}
            className="btn-primary  !h-16 !rounded-none !bg-white !h-12 !text-black !text-[15px] !w-[100px] !border !border-gray-300 sm:w-auto"
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
};

export default SignupForm;
