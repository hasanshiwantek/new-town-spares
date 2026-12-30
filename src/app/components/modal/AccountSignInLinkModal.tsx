"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { errorMessage } from "@/utils/message";
import { X } from "lucide-react";
import React, { useEffect, useState } from "react";
import { AccountSignInLinkModalProps } from "./types";
import { REGEX } from "@/const/regex";

const AccountSignInLinkModal: React.FC<AccountSignInLinkModalProps> = ({
  isOpen,
  onClose,
  onSend,
}) => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setEmail("");
      setSent(false);
      setLoading(false);
    }
  }, [isOpen]);

  const handleSend = async () => {
    if (!REGEX.EMAIL_REGEX.test(email.trim())) {
      errorMessage(
        "Please use a valid email address, such as user@example.com.",
      );
      return;
    }

    setLoading(true);
    try {
      await onSend?.(email.trim());
      setSent(true);
    } catch {
      errorMessage("Could not send the sign-in link.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) return;
    setLoading(true);
    try {
      await onSend?.(email.trim());
    } catch {
      errorMessage("Could not send the sign-in link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        showCloseButton={false}
        className="!max-w-[520px] w-[92vw] p-0 gap-0 rounded-[2px] border border-surface-gray bg-white shadow-sm"
      >
        <div className="flex items-start justify-between px-[24px] pt-[18px] pb-[8px]">
          <DialogTitle className="text-[18px] leading-[24px] font-normal text-brand">
            {sent ? "Check your inbox" : "Account sign-in link"}
          </DialogTitle>
          <button
            type="button"
            onClick={onClose}
            className="relative tap-area text-text-gray-soft hover:text-text-secondary transition-colors -mt-[2px]"
            aria-label="Close"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        {sent ? (
          <div className="px-[24px] pb-[22px]">
            <p className="text-[14px] leading-[22px] font-light text-text-gray-soft max-w-[440px]">
              If the entered email address is associated with this store, you
              will receive a sign-in link shortly. This link expires in 15
              minutes. If you don&apos;t see it, check your junk folder.
            </p>
            <p className="mt-[18px] text-[14px] leading-[22px] text-text-gray-soft">
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="underline underline-offset-2 hover:text-text-secondary disabled:opacity-60"
              >
                {loading ? "Resending..." : "Resend link"}
              </button>{" "}
              or{" "}
              <button
                type="button"
                onClick={onClose}
                className="underline underline-offset-2 hover:text-text-secondary"
              >
                sign in using your password
              </button>{" "}
              instead.
            </p>
          </div>
        ) : (
          <div className="px-[24px] pb-[20px]">
            <p className="text-[14px] leading-[22px] font-light text-text-gray-soft mb-[22px] max-w-[420px]">
              Enter the email address associated to your account. We will send
              you a sign-in link.
            </p>

            <label
              htmlFor="sign-in-email"
              className="block text-[14px] leading-[20px] text-text-body mb-[8px]"
            >
              Email Address
            </label>
            <Input
              id="sign-in-email"
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSend();
                }
              }}
              autoComplete="email"
              className="!h-[40px] !max-w-full px-[12px] border border-border-muted bg-white rounded-[2px] text-[14px]! text-text-secondary focus:outline-none focus:ring-1 focus:ring-confirmation focus:border-confirmation"
            />

            <div className="flex items-center justify-end gap-[10px] mt-[22px]">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="h-[36px] min-w-[96px] px-[18px] rounded-[2px] border border-border-mid bg-white text-breadcrumb text-[13px]! font-medium tracking-[0.04em] hover:bg-surface-soft"
              >
                CANCEL
              </Button>
              <Button
                type="button"
                onClick={handleSend}
                disabled={loading}
                className="font-button h-[36px] min-w-[88px] px-[18px] rounded-[2px] bg-brand-primary hover:bg-confirmation-hover-light text-text-on-brand text-[13px]! font-medium tracking-[0.04em]"
              >
                {loading ? "SENDING..." : "SEND"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AccountSignInLinkModal;