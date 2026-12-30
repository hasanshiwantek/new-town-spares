"use client";

import { Button } from "@/components/ui/button";
import useContactInfo from "@/hooks/useContactInfo";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { formatAmount } from "@/lib/money";
import { orderDetailById } from "@/redux/slices/OrderMessage";
import { RootState } from "@/redux/store";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  isMultiAddressOrder,
  orderConsignments,
  orderCurrency,
  orderDisplayAmounts,
  orderLine,
  orderRemainingStoreCredit,
  orderStoreCredit,
  orderSubtotal,
  orderTotal,
  paymentInstructionsOf,
} from "../myaccount/helpers/OrderDetails";
import OrderConfirmationSkeleton from "./OrderConfirmationSkeleton";
import OrderConsignments from "./OrderConsignments";
import OrderInformationSummary from "./OrderInformationSummary";
// Inner component that uses Stripe hooks
// Payment method codes paid outside checkout (nothing charged on order)
const OFFLINE_PAYMENT_CODES = new Set([
  "cash_on_delivery",
  "bank_deposit",
  "check",
  "cheque",
  "money_order",
  "manual_payment",
]);

const CheckoutForm = () => {
  const dispatch = useAppDispatch();
  const contactInfo = useContactInfo();
  const params = useParams();
  const orderId = params?.orderId;
  const router = useRouter();
  const fetchedOrder = useAppSelector(
    (state: RootState) => state?.customerMessage?.orderDetail,
  );
  // Only this page's order (not one left in the store from another page)
  const customerOrderDetail =
    String(fetchedOrder?.orderNumber ?? "") === String(orderId)
      ? fetchedOrder
      : null;
  // Bank details or other instructions for offline methods; each method
  // keeps them under its own field
  const paymentInstructions = paymentInstructionsOf(
    customerOrderDetail?.paymentMethod,
  );
  const orderCustomer = customerOrderDetail?.customer
    ? customerOrderDetail
    : null;
  // The order checkout just placed (place-order's response, kept through the
  // page load), so it's confirmed before its details have loaded
  const lastOrder = useAppSelector((state: RootState) => state.order.lastOrder);
  const lastPlaced = (
    Array.isArray(lastOrder) ? lastOrder : [lastOrder]
  ).find((o: any) => o && String(o.orderNumber ?? "") === String(orderId));
  const placedOrder = lastPlaced
    ? {
        orderNumber: lastPlaced.orderNumber,
        name: lastPlaced.billingAddress?.name,
      }
    : null;
  const discountTotal =
    (Number(orderCustomer?.discountAmount) || 0) +
    (Number(orderCustomer?.manualDiscount) || 0);
  // Each line at the price it was ordered at: the destination's price when
  // the order has `shippingDestinations`, else `products[].price`
  const cart: any = customerOrderDetail?.products
    ? customerOrderDetail.products.map((product: any) => ({
        ...product,
        ...orderLine(customerOrderDetail, product),
      }))
    : [];
  const loading = useAppSelector(
    (state: RootState) => state.customerMessage.loading,
  );
  // ADD COUPON STATE FROM REDUX
  const [promoCode, setPromoCode] = useState("");

  // Memoized calculations
  const subtotal = useMemo(
    () =>
      orderSubtotal(
        orderCustomer,
        cart.reduce(
          (acc: any, item: any) =>
            acc + Number(item.price) * (item.quantity || 1),
          0,
        ),
      ),
    [cart, orderCustomer],
  );

  const shipping = useMemo(() => {
    // ✅ Cart page se localStorage mein saved cost
    if (typeof window !== "undefined") {
      const savedCost = customerOrderDetail?.showHandlingFeeSeparately
        ? Number(customerOrderDetail.shippingCharge)
        : customerOrderDetail?.shippingCost;
      if (savedCost) return Number(savedCost);
    }
    // Shipping is priced by the backend; no frontend fallback
    return 0;
  }, [customerOrderDetail]);

  const tax = 0;

  // Total before discount
  const totalBeforeDiscount = useMemo(
    () => subtotal + shipping + tax,
    [subtotal, shipping],
  );

  // Final total after discount, not rounded to the penny: the backend's
  // `amountDecimal` (`totalAmount` is the charged total, rounded); older
  // orders without it add up the stored amounts
  const amountDecimal = Number(orderCustomer?.amountDecimal);
  const storeCredit = orderStoreCredit(orderCustomer);
  const finalTotal = useMemo(
    () =>
      storeCredit > 0
        ? orderTotal(orderCustomer)
        : orderCustomer?.amountDecimal != null && Number.isFinite(amountDecimal)
          ? amountDecimal
          : Math.max(totalBeforeDiscount - discountTotal, 0),
    [
      totalBeforeDiscount,
      discountTotal,
      storeCredit,
      orderCustomer,
      amountDecimal,
    ],
  );

  // Display-only order: the summary shows the backend's amounts in the
  // currency the shopper saw, and a note says what was actually charged.
  // Otherwise the order's own (charged) amounts.
  const charged = orderCurrency(customerOrderDetail);
  const shownOrder = orderDisplayAmounts(orderCustomer);
  const remainingStoreCredit = orderRemainingStoreCredit(orderCustomer);

  const summary = shownOrder
    ? {
        cart: cart.map((item: any) => ({
          ...item,
          price: shownOrder.linePrice(item),
        })),
        subtotal: shownOrder.subtotal,
        shipping: shownOrder.shipping,
        total: shownOrder.subtotal + shownOrder.shipping + tax,
        finalTotal: shownOrder.total,
        discountAmount: shownOrder.discountAmount,
        manualDiscount: shownOrder.manualDiscount,
        discountTotal: shownOrder.discountAmount + shownOrder.manualDiscount,
        storeCredit: shownOrder.storeCredit,
        currency: shownOrder.currency,
        symbol: shownOrder.symbol,
      }
    : {
        cart,
        subtotal,
        shipping,
        total: totalBeforeDiscount,
        finalTotal,
        discountAmount: Number(orderCustomer?.discountAmount),
        manualDiscount: Number(orderCustomer?.manualDiscount),
        discountTotal,
        storeCredit,
        ...charged,
      };
  // Offline methods (cash on delivery, bank deposit, check…) charge nothing
  // at checkout: the note must not say the shopper was charged
  const paidOffline =
    !!paymentInstructions ||
    OFFLINE_PAYMENT_CODES.has(
      String(customerOrderDetail?.paymentMethod?.code ?? "").toLowerCase(),
    );
  const chargedAmount = `${formatAmount(finalTotal, charged.currency, charged.symbol)} (${charged.currency})`;
  const chargedNote = shownOrder
    ? paidOffline
      ? `*You will be invoiced ${chargedAmount} for this order.`
      : `*You were charged and invoiced ${chargedAmount} for this order.`
    : null;

  // Multi-address order: one order, one block per shipping address
  const consignments = isMultiAddressOrder(customerOrderDetail)
    ? orderConsignments(customerOrderDetail)
    : [];

  // Set once this page's fetch has answered (found or not)
  const [orderLoadSettled, setOrderLoadSettled] = useState(false);
  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    setOrderLoadSettled(false);
    dispatch(orderDetailById({ orderId })).finally(() => {
      if (!cancelled) setOrderLoadSettled(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  // "Order not found": the order isn't this visitor's (another browser or
  // session, or not signed in as its customer), so send them home.
  useEffect(() => {
    if (orderLoadSettled && !loading && !orderCustomer) router.replace("/");
  }, [orderLoadSettled, loading, orderCustomer, router]);

  return (
    <div className="min-h-screen py-10 md:px-[6%] xl:px-0 2xl:px-0 w-full max-w-[1170px] mx-auto px-4 lg:px-0">
      {!orderCustomer ? (
        // Loading, or on the way to the home page
        <OrderConfirmationSkeleton placedOrder={placedOrder} />
      ) : (
        <form>
          {/* <div className="flex justify-center mb-8">
          <LoadTrustpilotScript />
        </div> */}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
            {/* LEFT SIDE */}
            <div className="lg:col-span-2 mt-[18px] roboto-font">
              <div className="mt-[1px]">
                <h2 className="text-4xl font-normal text-text-primary mb-8">
                  Thank You {orderCustomer?.billingAddress?.name}!
                </h2>

                <h6 className="text-lg font-medium mb-6 text-text-primary">
                  Your order number is{" "}
                  <span className="font-bold text-text-primary">
                    #{orderCustomer?.orderNumber}
                  </span>
                </h6>

                {paymentInstructions ? (
                  <p className="text-gray-600 leading-7 mb-8">
                    Your order was sent to us but is currently awaiting payment.
                    Once we receive the payment for your order, it will be
                    completed. If you've already provided payment details then
                    we will process your order manually and send you an email
                    when it's completed.
                  </p>
                ) : (
                  <p className="text-gray-600 leading-7 mb-8">
                    An email will be sent containing information about your
                    purchase. If you have any questions about your purchase,
                    email us at{" "}
                    <a
                      href="mailto:orders@newtownspares.com"
                      className="font-semibold text-brand-primary hover:underline"
                    >
                      orders@newtownspares.com
                    </a>{" "}
                    or call us at{" "}
                    <span className="font-semibold text-brand-primary">
                      <a href={contactInfo.phone.href}>
                        {contactInfo.phone.display}
                      </a>
                    </span>
                    .
                  </p>
                )}

                {customerOrderDetail?.paymentMethodDisplay && (
                  <p className="text-text-primary leading-7 mb-8">
                    Payment method: {customerOrderDetail.paymentMethodDisplay}
                  </p>
                )}

                {paymentInstructions && (
                  <div className="mb-8 rounded-[10px] border border-border-muted bg-surface-lightest p-5">
                    <h3 className="text-lg font-semibold text-text-secondary mb-1">
                      How to pay
                      {customerOrderDetail?.paymentMethod?.name
                        ? `: ${customerOrderDetail.paymentMethod.name}`
                        : ""}
                    </h3>
                    {customerOrderDetail?.paymentMethod?.code !==
                      "cash_on_delivery" && (
                      <p className="text-sm text-text-subtle mb-3">
                        Please include your order number #
                        {orderCustomer?.orderNumber} with your payment.
                      </p>
                    )}
                    <p className="whitespace-pre-line leading-7 text-text-primary">
                      {paymentInstructions}
                    </p>
                  </div>
                )}

                {consignments?.length > 0 && (
                  <div className="mb-8">
                    <h3 className="text-lg font-semibold text-text-secondary mb-4">
                      Shipping to {consignments.length} addresses
                    </h3>
                    <OrderConsignments
                      consignments={consignments}
                      money={(amount) =>
                        formatAmount(amount, summary.currency, summary.symbol)
                      }
                      useDisplayAmounts={!!shownOrder}
                      linePrice={
                        shownOrder
                          ? (item) =>
                              shownOrder.linePrice({
                                displayPrice: item.product?.displayPrice,
                                price: item.price,
                              })
                          : undefined
                      }
                    />
                  </div>
                )}

                <hr className="my-8 border-0 h-[0.5px] bg-text-primary" />

                <Button
                  type="button"
                  onClick={() => router.push("/")}
                  className="btn-primary px-6! py-3! h-[44px] text-lg!"
                >
                  Continue Shopping
                </Button>
              </div>
            </div>

            {/* RIGHT SIDE */}
            <div className="lg:col-span-1 lg:sticky lg:top-6">
              <OrderInformationSummary
                cart={summary.cart}
                subtotal={summary.subtotal}
                shipping={summary.shipping}
                tax={tax}
                total={summary.total}
                finalTotal={summary.finalTotal}
                discountAmount={summary.discountAmount}
                appliedCoupon={orderCustomer?.couponCode}
                couponType={
                  orderCustomer?.couponType ??
                  orderCustomer?.discountType ??
                  orderCustomer?.coupon?.discountType
                }
                handlingFee={{
                  showHandlingFee:
                    customerOrderDetail?.showHandlingFeeSeparately,
                  value: Number(customerOrderDetail?.handlingFee),
                }}
                backorderShippingMessage={
                  customerOrderDetail?.backorderShippingExpectationMessage
                }
                manualDiscount={summary.manualDiscount}
                discountTotal={summary.discountTotal}
                storeCredit={summary.storeCredit}
                promoCode={promoCode}
                setPromoCode={setPromoCode}
                currency={summary.currency}
                symbol={summary.symbol}
              />
              {remainingStoreCredit && (
                <p className="mt-2 text-[12px] text-text-subtle text-right">
                  Remaining store credit: {remainingStoreCredit}
                </p>
              )}
              {chargedNote && (
                <p className="mt-2 text-[12px] text-text-subtle text-right">
                  {chargedNote}
                </p>
              )}
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

// Main component with Stripe Elements provider
const OrderInformation = () => {
  return <CheckoutForm />;
};

export default OrderInformation;
