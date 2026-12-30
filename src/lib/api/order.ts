import axiosInstance from "@/lib/axiosInstance";

export interface OrderShipping {
  address: Record<string, string | null> | null;
  shippingMethod: { method: string | null } | null;
}

// Where an order ships. web/orders/order-detail has only the billing address;
// order-details has both: `billingInformation` is the SHIPPING address there
// and `billingAddress` the billing one.
export const fetchOrderShipping = async (
  orderNumber: string,
): Promise<OrderShipping> => {
  const res = await axiosInstance.post("web/orders/order-details", {
    orderId: orderNumber,
  });
  const order = res.data?.order?.[0];
  return {
    address: order?.billingInformation ?? null,
    shippingMethod: order?.shippingMethod ?? null,
  };
};
