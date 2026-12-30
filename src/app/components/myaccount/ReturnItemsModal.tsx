"use client";
import { cn } from "@/lib/utils";
import {
  apiErrorMessage,
  apiFieldErrors,
  fetchReturnForm,
  formatOrderAmount,
  ReturnForm,
  ReturnRequest,
  submitReturn,
} from "@/lib/api/returns";
import { successMessage } from "@/utils/message";
import { X } from "lucide-react";
import React, { useEffect, useState } from "react";

interface ReturnItemsModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Order number of a placed order (GET/POST web/returns/order/{orderNumber})
  orderNumber: string | number | null;
  onSuccess?: (created: ReturnRequest) => void;
}

const COMMENTS_MAX = 255;

// Clears one field error once the shopper changes that field
const withoutKey = (errors: Record<string, string>, key: string) =>
  Object.fromEntries(Object.entries(errors).filter(([k]) => k !== key));

/**
 * "Return Items" form (BigCommerce's account return form). Everything comes
 * from GET web/returns/order/{orderNumber}: returnable quantities, the store's
 * reasons and actions, its instructions, and why an order can't be returned.
 */
const ReturnItemsModal: React.FC<ReturnItemsModalProps> = ({
  isOpen,
  onClose,
  orderNumber,
  onSuccess,
}) => {
  const [form, setForm] = useState<ReturnForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [returnReason, setReturnReason] = useState("");
  const [returnAction, setReturnAction] = useState("");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // 422 errors by field: "items", "items.0.quantity", "reason", "returnAction"…
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // orderItemId of each line sent, so "items.<n>.quantity" finds its row
  const [sentItemIds, setSentItemIds] = useState<number[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    if (!orderNumber) {
      setLoadError("Order not found.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setForm(null);
    fetchReturnForm(orderNumber)
      .then((data) => {
        if (cancelled) return;
        setForm(data);
        // Like BigCommerce: every quantity starts at 0, the shopper picks
        setQuantities(
          Object.fromEntries(
            (data.items ?? []).map((item) => [item.orderItemId, 0]),
          ),
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(apiErrorMessage(err, "Failed to load order details."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderNumber, isOpen]);

  // Reset the form when the modal closes
  useEffect(() => {
    if (!isOpen) {
      setReturnReason("");
      setReturnAction("");
      setComments("");
      setSubmitError(null);
      setFieldErrors({});
      setSentItemIds([]);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const items = form?.items ?? [];
  const reasons = form?.returnReasons ?? [];
  const actions = form?.returnActions ?? [];
  const formatPrice = (amount: number) =>
    formatOrderAmount(amount, form?.currencyCode, form?.currencySymbol);
  const chosen = items
    .map((item) => ({
      orderItemId: item.orderItemId,
      quantity: quantities[item.orderItemId] || 0,
    }))
    .filter((line) => line.quantity > 0);

  const itemError = (orderItemId: number) => {
    const index = sentItemIds.indexOf(orderItemId);
    return index >= 0 ? fieldErrors[`items.${index}.quantity`] : undefined;
  };

  const handleQuantityChange = (orderItemId: number, quantity: number) => {
    setQuantities((prev) => ({ ...prev, [orderItemId]: quantity }));
    setFieldErrors((prev) => withoutKey(prev, "items"));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !orderNumber) return;

    // Same checks as the backend, so the shopper isn't sent a round trip
    const local: Record<string, string> = {};
    if (chosen.length === 0) {
      local.items = "Choose at least one item and quantity to return.";
    }
    if (reasons.length > 0 && !returnReason) {
      local.reason = "Choose a return reason.";
    }
    if (Object.keys(local).length) {
      setFieldErrors(local);
      setSubmitError(null);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setFieldErrors({});
    setSentItemIds(chosen.map((line) => line.orderItemId));
    try {
      const created = await submitReturn(orderNumber, {
        items: chosen,
        ...(returnReason ? { reason: returnReason } : {}),
        ...(returnAction ? { returnAction } : {}),
        ...(comments.trim() ? { comments: comments.trim() } : {}),
      });
      successMessage("Return request submitted successfully.");
      onSuccess?.(created);
      onClose();
    } catch (err) {
      const fields = apiFieldErrors(err);
      setFieldErrors(fields);
      // Field errors show next to their field; anything else goes on top
      const shownByField = Object.keys(fields).some(
        (key) =>
          key === "items" ||
          key === "reason" ||
          key === "returnAction" ||
          key === "comments" ||
          /^items\.\d+\.quantity$/.test(key),
      );
      setSubmitError(
        shownByField
          ? null
          : apiErrorMessage(
              err,
              "Failed to submit return request. Please try again.",
            ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Matches the account form styling (AccountForm.tsx)
  const inputClass =
    "w-full h-[42px] text-[14px] border border-line rounded-[4px] bg-card-bg text-text-secondary px-[14px] outline-none focus:border-input-focus disabled:bg-surface-muted disabled:cursor-not-allowed";
  const labelClass =
    "flex items-center justify-between text-[14px] font-light text-text-secondary mb-[7px]";
  const primaryBtnClass =
    "h-[39px] px-[32px] rounded-[4px] bg-confirmation text-text-on-brand text-[14px] font-light hover:bg-confirmation-hover-light transition disabled:opacity-50 disabled:cursor-not-allowed";
  const errorText = "mt-[5px] text-[12px] leading-[16px] text-confirmation";
  const RequiredTag = () => (
    <span className="text-[10px] font-light uppercase tracking-[0.5px] text-text-secondary">
      Required
    </span>
  );

  const notice = (title: string, message: string, isError = false) => (
    <div className="border border-line p-[28px] text-center">
      <p
        className={cn(
          "text-[16px] leading-[24px] mb-[7px]",
          isError && "text-confirmation",
        )}
      >
        {title}
      </p>
      <p className="text-[14px] font-light mb-[21px]">{message}</p>
      <button onClick={onClose} className={primaryBtnClass}>
        Close
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="return-items-title"
        className="bg-card-bg w-full max-w-[800px] rounded-[4px] shadow-lg max-h-[90vh] overflow-y-auto text-text-secondary"
      >
        {/* Header */}
        <div className="flex justify-between items-center px-[21px] py-[14px] border-b border-line sticky top-0 bg-card-bg z-10">
          <h2
            id="return-items-title"
            className="text-[20px] leading-[28px] font-normal"
          >
            Return Items
            {(form?.orderNumber || orderNumber) &&
              ` – Order #${form?.orderNumber || orderNumber}`}
          </h2>
          <button
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
            className="relative tap-area text-text-subtle hover:text-confirmation transition disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-[21px]">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-2 border-line border-t-confirmation mb-4"></div>
              <p className="text-[14px] font-light">Loading order details...</p>
            </div>
          )}

          {!loading &&
            loadError &&
            notice("Error Loading Order", loadError, true)}

          {/* Returns off, not shipped yet, or everything already returned */}
          {!loading &&
            !loadError &&
            form &&
            !form.isReturnable &&
            notice(
              "Items Can't Be Returned",
              form.notReturnableReason ||
                "This order has no items that can be returned.",
            )}

          {!loading && !loadError && form?.isReturnable && (
            <>
              {form.returnInstructions && (
                <div className="mb-[21px] border border-line bg-surface-muted p-[14px] text-[14px] leading-[21px] whitespace-pre-line">
                  {form.returnInstructions}
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="mb-[21px] border border-confirmation bg-confirmation-tint p-[14px] text-[14px] leading-[21px] text-confirmation"
                >
                  {submitError}
                </div>
              )}

              {/* Items — table at >=801, label/value rows below */}
              <div className="border border-line">
                <div className="hidden min-[801px]:grid grid-cols-12 border-b border-line bg-surface-muted text-[13px] leading-[15.6px]">
                  <div className="col-span-7 p-[11px]">Item</div>
                  <div className="col-span-2 p-[11px] text-center">Price</div>
                  <div className="col-span-3 p-[11px] text-right">
                    Qty To Return
                  </div>
                </div>

                {items.map((item, index) => {
                  const selected = quantities[item.orderItemId] || 0;
                  const rowError = itemError(item.orderItemId);
                  const nothingLeft = item.quantityReturnable <= 0;
                  return (
                    <div
                      key={item.orderItemId}
                      className={cn(
                        "grid grid-cols-1 min-[801px]:grid-cols-12 items-center text-[14px] leading-[21px]",
                        index !== items.length - 1 && "border-b border-line",
                      )}
                    >
                      <div className="min-[801px]:col-span-7 p-[11px] flex justify-between gap-4 min-[801px]:block min-w-0">
                        <span className="min-[801px]:hidden text-[13px] shrink-0">
                          Item
                        </span>
                        <span className="text-right min-[801px]:text-left break-words">
                          {item.sku && (
                            <>
                              <span className="font-medium">{item.sku}</span>{" "}
                              |{" "}
                            </>
                          )}
                          {item.name}
                          {item.quantityReturned > 0 && (
                            <span className="block text-[12px] text-text-subtle">
                              {item.quantityReturned} of{" "}
                              {item.quantityOrdered} already returned
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="min-[801px]:col-span-2 p-[11px] pt-0 min-[801px]:pt-[11px] flex justify-between min-[801px]:block min-[801px]:text-center">
                        <span className="min-[801px]:hidden text-[13px]">
                          Price
                        </span>
                        <span className="text-right min-[801px]:text-center">
                          {formatPrice(item.unitPrice * (selected || 1))}
                          {selected > 1 && (
                            <span className="block text-[12px] text-text-subtle">
                              {formatPrice(item.unitPrice)} each
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="min-[801px]:col-span-3 p-[11px] pt-0 min-[801px]:pt-[11px] flex flex-col items-end">
                        <div className="w-full flex justify-between items-center min-[801px]:justify-end">
                          <span className="min-[801px]:hidden text-[13px]">
                            Qty To Return
                          </span>
                          {nothingLeft ? (
                            <span className="text-[13px] text-text-subtle">
                              Returned
                            </span>
                          ) : (
                            <select
                              aria-label={`Quantity of ${item.name} to return`}
                              value={selected}
                              onChange={(e) =>
                                handleQuantityChange(
                                  item.orderItemId,
                                  Number(e.target.value),
                                )
                              }
                              disabled={submitting}
                              className={cn(
                                inputClass,
                                "!w-[80px] !h-[36px] !px-[10px]",
                                rowError && "!border-confirmation",
                              )}
                            >
                              {Array.from(
                                { length: item.quantityReturnable + 1 },
                                (_, i) => i,
                              ).map((num) => (
                                <option key={num} value={num}>
                                  {num}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        {rowError && (
                          <p className={cn(errorText, "text-right")}>
                            {rowError}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {fieldErrors.items && (
                <p className={errorText}>{fieldErrors.items}</p>
              )}

              {/* Return Form */}
              <form onSubmit={handleSubmit} className="mt-[28px]" noValidate>
                <div className="grid grid-cols-1 min-[551px]:grid-cols-2 gap-x-[21px] gap-y-[28px]">
                  <div className="space-y-[28px]">
                    {reasons.length > 0 && (
                      <div>
                        <label htmlFor="returnReason" className={labelClass}>
                          <span>
                            Return Reason{" "}
                            <span className="text-confirmation">*</span>
                          </span>
                          <RequiredTag />
                        </label>
                        <select
                          id="returnReason"
                          value={returnReason}
                          onChange={(e) => {
                            setReturnReason(e.target.value);
                            setFieldErrors((prev) => withoutKey(prev, "reason"));
                          }}
                          disabled={submitting}
                          className={cn(
                            inputClass,
                            fieldErrors.reason && "!border-confirmation",
                          )}
                        >
                          <option value="">Select reason</option>
                          {reasons.map((reason) => (
                            <option key={reason} value={reason}>
                              {reason}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.reason && (
                          <p className={errorText}>{fieldErrors.reason}</p>
                        )}
                      </div>
                    )}

                    {actions.length > 0 && (
                      <div>
                        <label htmlFor="returnAction" className={labelClass}>
                          Return Action
                        </label>
                        <select
                          id="returnAction"
                          value={returnAction}
                          onChange={(e) => {
                            setReturnAction(e.target.value);
                            setFieldErrors((prev) =>
                              withoutKey(prev, "returnAction"),
                            );
                          }}
                          disabled={submitting}
                          className={cn(
                            inputClass,
                            fieldErrors.returnAction && "!border-confirmation",
                          )}
                        >
                          <option value="">Select action</option>
                          {actions.map((action) => (
                            <option key={action} value={action}>
                              {action}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.returnAction && (
                          <p className={errorText}>
                            {fieldErrors.returnAction}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="returnComments" className={labelClass}>
                      <span>Comments</span>
                      <span className="text-[11px] text-text-subtle">
                        {comments.length}/{COMMENTS_MAX}
                      </span>
                    </label>
                    <textarea
                      id="returnComments"
                      value={comments}
                      maxLength={COMMENTS_MAX}
                      onChange={(e) => setComments(e.target.value)}
                      disabled={submitting}
                      className={cn(inputClass, "!h-[154px] py-[10px] resize-none")}
                      placeholder="Write your comments..."
                    />
                    {fieldErrors.comments && (
                      <p className={errorText}>{fieldErrors.comments}</p>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="mt-[28px] flex flex-col-reverse min-[551px]:flex-row justify-end gap-[11px]">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="h-[39px] px-[32px] rounded-[4px] border border-text-secondary text-text-secondary text-[14px] font-light hover:border-confirmation hover:text-confirmation transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className={cn(
                      primaryBtnClass,
                      "flex items-center justify-center gap-2",
                    )}
                  >
                    {submitting ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-text-on-brand/40 border-t-text-on-brand"></div>
                        <span>Submitting...</span>
                      </>
                    ) : (
                      "Submit Return Request"
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReturnItemsModal;
